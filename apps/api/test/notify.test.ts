import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer, type Mailer } from '@omniops/notify';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

const t0 = Date.parse('2026-12-07T10:00:00Z');
const sim = new SimConnector({ clockNow: () => t0 });
const box = new OutboxMailer();
let failing = false;
const mailer: Mailer = { send: (m) => (failing ? Promise.reject(new Error('smtp down')) : box.send(m)) };
const { router, db } = testDb();
const app = createApp({ router, directory: devDirectory(), clock: { now: () => t0 }, sleep: async () => {}, connectorFor: () => sim, mailer });
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  sim.put({ id: 'x1', updatedAt: t0 - 60_000, data: { a: 1 } });
});
after(async () => { await app.idle(); app.server.close(); await db.close(); });

async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}
const to = () => box.sent.map((m) => m.to).sort();

test('NTF-004 to 006: a stale request and its approval send email to the right people, once each', async () => {
  const ty = await call('elena', 'POST', '/v1/types', { name: 'Cache', source: 'AWS', fieldLines: 'a: Text' });
  await call('gita', 'POST', `/v1/types/${ty.body.id}/runs`, {});
  box.sent.length = 0;

  assert.equal((await call('chen', 'POST', '/v1/stale/x1/initiate', { reason: 'idle' })).status, 200);
  await app.idle();
  assert.deepEqual(to(), ['chen@acme.example', 'elena@acme.example', 'farid@acme.example'], 'initiator and both L5 approvers');
  assert.match(box.sent[0]!.subject, /Approval needed/);

  box.sent.length = 0;
  assert.equal((await call('farid', 'POST', '/v1/stale/x1/approve', {})).status, 200);
  await app.idle();
  assert.deepEqual(to(), ['chen@acme.example', 'dara@acme.example', 'elena@acme.example', 'farid@acme.example'],
    'the initiator and approver get the decision; every L3+ gets the asset change');
  const mine = (await call('chen', 'GET', '/v1/notifications')).body;
  assert.equal(mine.length, 2); assert.ok(mine.every((n: { status: string }) => n.status === 'sent'));
  assert.deepEqual((await call('aisha', 'GET', '/v1/notifications')).body, [], 'L1 gets nothing and sees only their own');
  assert.deepEqual((await call('zoe', 'GET', '/v1/notifications')).body, [], 'another tenant sees nothing');
});

test('NTF-008: a failing email provider never fails the request; the failure is recorded', async () => {
  failing = true;
  const r = await call('chen', 'POST', '/v1/stale/x1/revoke', { reason: 'x' });
  assert.notEqual(r.status, 500);
  const p = await call('elena', 'POST', '/v1/stale/x1/revoke', { reason: 'owner objected' });
  assert.equal(p.status, 200);
  await app.idle();
  failing = false;
  const mine = (await call('chen', 'GET', '/v1/notifications')).body;
  const failed = mine.find((n: { status: string }) => n.status === 'failed');
  assert.equal(failed.error, 'smtp down');
});

test('a replayed event does not email twice', async () => {
  const before = (await call('chen', 'GET', '/v1/notifications')).body.length;
  const a = (await db.listAudit('acme'))[0]!;
  assert.equal(await db.addNotification('acme', { id: 'dup', tenantId: 'acme', to: 'chen', email: 'c@x', topic: 'asset-change', subject: 's', body: 'b', createdAt: a.at, status: 'queued' }), true);
  assert.equal(await db.addNotification('acme', { id: 'dup', tenantId: 'acme', to: 'chen', email: 'c@x', topic: 'asset-change', subject: 's', body: 'b', createdAt: a.at, status: 'queued' }), false);
  assert.equal((await call('chen', 'GET', '/v1/notifications')).body.length, before + 1);
});

test('the default mailer is an in-memory outbox', async () => {
  const { router: r2, db: db2 } = testDb();
  const d = createApp({ router: r2, directory: devDirectory(), connectorFor: () => sim });
  assert.ok(d.mailer instanceof OutboxMailer);
  await d.idle();
  await db2.close();
});
