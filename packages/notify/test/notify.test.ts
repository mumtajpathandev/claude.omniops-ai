import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AuditEvent, Principal } from '@omniops/domain';
import { notificationsFor, deliver, OutboxMailer, type Context } from '../src/index.ts';

const P = (id: string, role: Principal['role'], tenantId = 'acme', email: string | undefined = `${id}@x.example`): Principal => ({ id, role, tenantId, ...(email ? { email } : {}) });
const members = [P('l1', 'L1'), P('l2', 'L2'), P('l3', 'L3'), P('l4', 'L4'), P('e1', 'L5'), P('e2', 'L5'), P('noemail', 'L5', 'acme', ''), P('other', 'L5', 'globex')];
const ev = (action: string, actor: string, detail = ''): AuditEvent => ({ id: `ev-${action}-${actor}`, tenantId: 'acme', at: '2026-12-07T10:00:00.000Z', actor, action, target: 'asset-1', detail });
const ctx = (initiator?: string): Context => ({ members, initiatorOf: () => initiator });
const who = (e: AuditEvent, c = ctx()) => notificationsFor(e, c).map((n) => `${n.to}:${n.topic}`).sort();

test('NTF-005: any change to an asset reaches every L3 and above in the tenant, with an email address', () => {
  assert.deepEqual(who(ev('stale.protect', 'l3')), ['e1:asset-change', 'e2:asset-change', 'l3:asset-change', 'l4:asset-change']);
  assert.equal(who(ev('upload.apply', 'e1')).length, 4);
  assert.deepEqual(who(ev('run.start', 'system')), [], 'a run is not an asset change');
});

test('NTF-006: an approval request goes to the initiator and every other L5; the initiator is never asked to approve their own', () => {
  assert.deepEqual(who(ev('stale.initiate', 'l3')), ['e1:approval-needed', 'e2:approval-needed', 'l3:approval-needed']);
  assert.deepEqual(who(ev('upload.submit', 'e1')), ['e1:approval-needed', 'e2:approval-needed']);
});

test('NTF-006: a decision goes to the initiator and the decider; approving also tells L3+ about the asset change, with the most urgent topic per person', () => {
  assert.deepEqual(who(ev('stale.reject', 'e1'), ctx('l3')), ['e1:approval-decided', 'l3:approval-decided']);
  const approved = who(ev('stale.approve', 'e1'), ctx('l3'));
  assert.deepEqual(approved, ['e1:approval-decided', 'e2:asset-change', 'l3:approval-decided', 'l4:asset-change']);
  assert.deepEqual(who(ev('stale.reject', 'e1'), ctx()), ['e1:approval-decided'], 'no known initiator');
});

test('other tenants and people without an address are never included; one email per person per event', () => {
  const all = notificationsFor(ev('stale.approve', 'e1'), ctx('l3'));
  assert.ok(all.every((n) => n.tenantId === 'acme' && n.to !== 'other' && n.to !== 'noemail'));
  assert.equal(new Set(all.map((n) => n.to)).size, all.length);
  const again = notificationsFor(ev('stale.approve', 'e1'), ctx('l3'));
  assert.deepEqual(all.map((n) => n.id), again.map((n) => n.id), 'ids are stable, so a replay can be de-duplicated');
});

test('messages say what happened, who did it and what to do', () => {
  const [n] = notificationsFor(ev('stale.initiate', 'l3', 'No traffic for 60 days'), ctx()).filter((x) => x.to === 'e1');
  assert.match(n!.subject, /^Approval needed: stale initiate for asset-1/);
  assert.match(n!.body, /l3 did “stale initiate” on asset-1/); assert.match(n!.body, /Detail: No traffic/);
  const [c] = notificationsFor(ev('stale.protect', 'l3'), ctx()).filter((x) => x.to === 'l4');
  assert.match(c!.subject, /^Asset changed: asset-1/); assert.ok(!c!.body.includes("Detail"));
  const [d] = notificationsFor(ev('stale.reject', 'e1'), ctx('l3')).filter((x) => x.to === 'l3');
  assert.match(d!.subject, /^Decision recorded/);
});

test('NTF-008: delivery success is recorded; a failing provider is recorded, not thrown', async () => {
  const [n] = notificationsFor(ev('stale.protect', 'l3'), ctx());
  const box = new OutboxMailer();
  assert.equal((await deliver(n!, box)).status, 'sent'); assert.equal(box.sent[0]!.to, n!.email);
  const bad = await deliver(n!, { send: async () => { throw new Error('smtp down'); } });
  assert.deepEqual([bad.status, bad.error], ['failed', 'smtp down']);
  const odd = await deliver(n!, { send: async () => { throw 'boom'; } });
  assert.equal(odd.error, 'boom');
});

test('NTF-010: a change to tenant settings or administrators tells every tenant administrator and the super administrator, and nobody else', () => {
  const admins = [{ ...P('ta', 'L4'), roles: ['tenant-admin' as const] }, { ...P('sa', 'L1'), roles: ['tenant-super-admin' as const] }, P('plain', 'L5'), { ...P('far', 'L4', 'globex'), roles: ['tenant-admin' as const] }];
  const e = ev('tenant.notification-config', 'ta');
  const got = notificationsFor(e, { members: admins, initiatorOf: () => undefined });
  assert.deepEqual(got.map((n) => n.to).sort(), ['sa', 'ta']);
  assert.ok(got.every((n) => n.topic === 'admin-change' && /^Tenant settings changed/.test(n.subject)));
});
