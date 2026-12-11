import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer, type Mailer } from '@omniops/notify';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import type { UploadRecord } from '../src/store.ts';
import { testDb } from './helpers.ts';

/** Weekly executive digest (DIG-001 to DIG-008). 2026-12-07 is a Monday in ISO week 2026-W50. */
let now = Date.parse('2026-12-07T10:00:00Z');
const sim = new SimConnector({ clockNow: () => now });
const box = new OutboxMailer();
let failing = false;
const mailer: Mailer = { send: (m) => (failing ? Promise.reject(new Error('smtp down')) : box.send(m)) };
const { router, db } = testDb();
const directory = devDirectory();
directory.set('nomail', { id: 'nomail', tenantId: 'acme', role: 'L2' });
directory.set('yael', { id: 'yael', tenantId: 'globex', role: 'L4', roles: ['tenant-admin'], email: 'yael@globex.example' });
const app = createApp({ router, directory, clock: { now: () => now }, sleep: async () => {}, connectorFor: () => sim, mailer, appUrl: 'https://omniops.test' });
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  sim.put({ id: 'x1', updatedAt: now - 60_000, data: { a: 1 } });
});
after(async () => { await app.idle(); app.server.close(); await db.close(); });

async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}
const digests = () => box.sent.filter((m) => m.subject.startsWith('OmniOps weekly executive digest'));
const preview = (who: string) => call(who, 'POST', '/v1/digests/executive/preview', {});
const send = (who: string, body: unknown = {}) => call(who, 'POST', '/v1/digests/executive/send', body);
const on = (who: string, day = 'mon', extra: object = {}) => call(who, 'PUT', '/v1/notifications/preferences', { executiveDigest: { enabled: true, day }, ...extra });

test('DIG-003: the weekly digest is off for everyone until they turn it on, and the choice is validated', async () => {
  assert.deepEqual((await call('elena', 'GET', '/v1/notifications/preferences')).body, {});
  const r = await call('elena', 'PUT', '/v1/notifications/preferences', { executiveDigest: { enabled: true, day: 'someday' } });
  assert.equal(r.status, 422); assert.equal(r.body.error.code, 'INVALID_PREFERENCES');
  assert.equal((await send('dara')).body.sent, 0, 'nobody subscribed, nobody is mailed');
  assert.equal(digests().length, 0);
});

test('DIG-001: preview works at any level, says what is missing, and writes nothing', async () => {
  for (const who of ['aisha', 'omar', 'chen', 'elena']) {
    const r = await preview(who);
    assert.equal(r.status, 200, who);
    assert.equal(r.body.subject, 'OmniOps weekly executive digest, 2026-W50');
    assert.match(r.body.body, /No spend figure has been reported yet/);
    assert.match(r.body.body, /Tier 0: not measured/);
    assert.deepEqual(r.body.sections.map((s: { id: string }) => s.id), ['spend', 'saving', 'tiers', 'overdue', 'decisions', 'changes']);
  }
  assert.equal(box.sent.length, 0); assert.deepEqual((await call('aisha', 'GET', '/v1/notifications')).body, []);
  assert.equal((await call('nobody', 'POST', '/v1/digests/executive/preview', {})).status, 401);
  assert.equal((await call('aisha', 'GET', '/v1/digests/executive/preview')).status, 404, 'only POST');
});

test('DIG-002: figures come from this tenant only, with links built on the app address', async () => {
  await db.putScorecard('acme', { spend: { total: 1_240_000, budget: 1_300_000 }, saving: { verified: 41_500, target: 120_000 }, tiers: [{ tier: 0, systems: 6, meeting: 3 }, { tier: 1, systems: 6, meeting: 4 }], overdue: [{ id: 'i1', title: 'Rightsize search', dueDate: '2026-11-30' }] });
  await db.putScorecard('globex', { spend: { total: 10, budget: 20 }, saving: null, tiers: [], overdue: [] });
  const a = (await preview('aisha')).body;
  assert.match(a.body, /4\.6% under budget/); assert.match(a.body, /Tier 0: 3 of 6/); assert.match(a.body, /Rightsize search/);
  assert.ok(a.sections.every((s: { link: string }) => s.link.startsWith('https://omniops.test/#/')));
  const z = (await preview('zoe')).body;
  assert.match(z.body, /\$10 spent against a budget of \$20/); assert.ok(!z.body.includes('Rightsize'), 'another tenant never sees acme figures');
});

test('DIG-003: decisions are only what this person may decide; changes only what L3 and above may see', async () => {
  const ty = await call('elena', 'POST', '/v1/types', { name: 'Cache', source: 'AWS', fieldLines: 'a: Text' });
  await call('gita', 'POST', `/v1/types/${ty.body.id}/runs`, {});
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/initiate', { reason: 'idle' })).status, 200);
  await db.putUpload('acme', { id: 'up-d1', tenantId: 'acme', fileName: 'costs.csv', submittedBy: 'dara', submittedAt: '2026-12-07T09:00:00Z', status: 'pending' } as UploadRecord);
  await db.putUpload('acme', { id: 'up-d2', tenantId: 'acme', fileName: 'old.csv', submittedBy: 'dara', submittedAt: '2026-12-01T09:00:00Z', status: 'approved' } as UploadRecord);
  await db.putUpload('globex', { id: 'up-g1', tenantId: 'globex', fileName: 'globex.csv', submittedBy: 'yael', submittedAt: '2026-12-07T09:00:00Z', status: 'pending' } as UploadRecord);
  const text = async (who: string) => (await preview(who)).body.body as string;
  assert.match(await text('farid'), /2 items: Stale request for x1; Bulk upload costs\.csv/, 'an L5 who did not start either');
  assert.match(await text('elena'), /2 items/);
  assert.match(await text('dara'), /Nothing is waiting for you/, 'a tenant administrator decides only an L5\'s stale request, and dara submitted the upload');
  assert.match(await text('chen'), /Nothing is waiting for you/, 'the initiator never decides their own request');
  assert.match(await text('aisha'), /Nothing is waiting for you/);
  assert.match(await text('zoe'), /Bulk upload globex\.csv/); assert.ok(!(await text('zoe')).includes('costs.csv'));

  assert.match(await text('aisha'), /No changes you can see/);
  assert.equal((await call('farid', 'POST', '/v1/stale/x1/approve', {})).status, 200);
  await app.idle();
  assert.match(await text('chen'), /2026-12-07 x1: stale approve/);
  assert.match(await text('aisha'), /No changes you can see/, 'L1 does not get asset changes');
  assert.match(await text('zoe'), /No changes you can see/, 'another tenant never does');
  now += 8 * 86_400_000; // eight days later the change is no longer "this week"
  assert.match(await text('chen'), /No changes you can see/);
  now -= 8 * 86_400_000;
  box.sent.length = 0;
});

test('DIG-004: only a tenant administrator can send; everyone else gets 403 and nothing is sent', async () => {
  await on('elena'); await on('chen'); await on('aisha');
  for (const who of ['aisha', 'ben', 'chen', 'omar', 'gita']) {
    const r = await send(who);
    assert.equal(r.status, 403, who); assert.equal(r.body.error.code, 'NEEDS_TENANT_ADMIN');
  }
  assert.equal((await call('nobody', 'POST', '/v1/digests/executive/send', {})).status, 401);
  assert.equal(digests().length, 0);
});

test('DIG-004, DIG-005: send mails each subscriber once, ignores quiet hours, and a repeat in the same week sends nothing', async () => {
  await on('elena', 'mon', { quietHours: { start: '00:00', end: '23:59', utcOffsetMinutes: 0 }, digest: 'daily' });
  await on('nomail', 'mon');
  await on('zoe'); // another tenant, subscribed
  const r = await send('dara');
  assert.equal(r.status, 200);
  assert.deepEqual({ week: r.body.week, sent: r.body.sent, failed: r.body.failed }, { week: '2026-W50', sent: 3, failed: 0 });
  assert.deepEqual(r.body.skipped, [{ userId: 'nomail', reason: 'no-email' }]);
  assert.deepEqual(digests().map((m) => m.to).sort(), ['aisha@acme.example', 'chen@acme.example', 'elena@acme.example'], 'zoe is in another tenant');
  assert.match(digests().find((m) => m.to === 'chen@acme.example')!.body, /Nothing is waiting for you/, 'built for the recipient, not for the sender');
  assert.match(digests().find((m) => m.to === 'elena@acme.example')!.body, /Rightsize search/);
  const mine = (await call('chen', 'GET', '/v1/notifications')).body.filter((n: { topic: string }) => n.topic === 'executive-digest');
  assert.equal(mine.length, 1); assert.equal(mine[0].status, 'sent');

  const again = await send('farid');
  assert.equal(again.status, 200); assert.equal(again.body.sent, 0);
  assert.deepEqual(again.body.skipped.filter((s: { reason: string }) => s.reason === 'already-sent').map((s: { userId: string }) => s.userId).sort(), ['aisha', 'chen', 'elena']);
  assert.equal(digests().length, 3, 'idempotent per recipient per ISO week');

  now += 7 * 86_400_000; // next Monday, W51
  const next = await send('dara');
  assert.equal(next.body.week, '2026-W51'); assert.equal(next.body.sent, 3);
  assert.equal(digests().length, 6);
  now -= 7 * 86_400_000;
});

test('DIG-003: a person is mailed on their chosen day; an administrator can send now to everyone', async () => {
  box.sent.length = 0;
  now += 86_400_000 * 14; // W52, a Monday
  await on('aisha', 'fri');
  const r = await send('dara');
  assert.deepEqual(r.body.skipped.filter((s: { reason: string }) => s.reason === 'not-their-day'), [{ userId: 'aisha', reason: 'not-their-day' }]);
  assert.equal(r.body.sent, 2);
  const all = await send('dara', { anyDay: true });
  assert.equal(all.body.sent, 1, 'aisha only; the others were already mailed this week');
  assert.deepEqual(digests().map((m) => m.to).sort(), ['aisha@acme.example', 'chen@acme.example', 'elena@acme.example']);
});

test('DIG-006, NTF-008: a failing provider never fails the action; it is recorded and the next send retries only that', async () => {
  box.sent.length = 0;
  now += 86_400_000 * 7; // 28 December, ISO week 53 of 2026
  failing = true;
  const r = await send('dara', { anyDay: true });
  assert.equal(r.status, 200, 'the action does not fail'); assert.equal(r.body.week, '2026-W53');
  assert.deepEqual({ sent: r.body.sent, failed: r.body.failed }, { sent: 0, failed: 3 });
  const bad = (await call('chen', 'GET', '/v1/notifications')).body.find((n: { topic: string; subject: string }) => n.topic === 'executive-digest' && n.subject.endsWith('2026-W53'));
  assert.equal(bad.status, 'failed'); assert.equal(bad.error, 'smtp down');
  failing = false;
  const retry = await send('dara', { anyDay: true });
  assert.deepEqual({ sent: retry.body.sent, failed: retry.body.failed }, { sent: 3, failed: 0 });
  assert.equal(digests().length, 3, 'one email each, not duplicated');
  assert.equal((await send('dara', { anyDay: true })).body.sent, 0);
  const audit = (await call('omar', 'GET', '/v1/audit')).body.filter((e: { action: string }) => e.action === 'digest.executive-send');
  assert.ok(audit.length >= 4, 'each send is audited');
});

test('DIG-007, ARC-007: another tenant\'s administrator sends only to their own tenant and cannot reach acme', async () => {
  box.sent.length = 0;
  await on('yael');
  const r = await send('yael', { anyDay: true });
  assert.equal(r.status, 200);
  assert.deepEqual(digests().map((m) => m.to).sort(), ['yael@globex.example', 'zoe@globex.example']);
  assert.ok(digests().every((m) => !m.body.includes('Rightsize')), 'no acme figures leave acme');
  assert.deepEqual((await call('zoe', 'GET', '/v1/notifications')).body.map((n: { tenantId: string }) => n.tenantId), ['globex']);
  assert.equal((await send('zoe')).status, 200, 'zoe is a super administrator of globex');
  assert.equal((await send('yael')).body.sent, 0, 'idempotent inside globex too');
});
