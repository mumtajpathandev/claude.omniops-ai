import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer } from '@omniops/notify';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { Store } from '../src/store.ts';

const t0 = Date.parse('2026-12-07T10:00:00Z');
const box = new OutboxMailer();
const store = new Store();
const mk = (s: Store, d = devDirectory()) => createApp({ store: s, directory: d, clock: { now: () => t0 }, sleep: async () => {}, connectorFor: () => new SimConnector(), mailer: box });
const app = mk(store);
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
after(() => { app.server.close(); store.close(); });
async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}
const supers = async (who = 'elena') => (await call(who, 'GET', '/v1/tenant/admins')).body.filter((a: { kind: string }) => a.kind === 'super').map((a: { userId: string }) => a.userId);

test('ROL-009: a tenant starts with one super administrator and several administrators; ordinary users cannot see them', async () => {
  const list = (await call('dara', 'GET', '/v1/tenant/admins')).body;
  assert.deepEqual(list, [{ userId: 'elena', kind: 'super' }, { userId: 'dara', kind: 'admin' }, { userId: 'farid', kind: 'admin' }]);
  const denied = await call('chen', 'GET', '/v1/tenant/admins');
  assert.equal(denied.status, 403); assert.equal(denied.body.error.code, 'NEEDS_TENANT_ADMIN');
  assert.equal((await call('elena', 'GET', '/v1/tenant/admins')).status, 200, 'the super administrator can also read');
  assert.deepEqual((await call('zoe', 'GET', '/v1/tenant/admins')).body, [{ userId: 'zoe', kind: 'super' }], 'another tenant has its own');
});

test('ROL-010: only the super administrator adds, removes and transfers; there is always exactly one super administrator', async () => {
  assert.equal((await call('dara', 'POST', '/v1/tenant/admins', { userId: 'chen' })).body.error.code, 'NEEDS_SUPER_ADMIN');
  assert.equal((await call('elena', 'POST', '/v1/tenant/admins', { userId: 'zoe' })).body.error.code, 'NOT_A_MEMBER', 'a member of another tenant');
  assert.equal((await call('elena', 'POST', '/v1/tenant/admins', {})).status, 422);
  assert.equal((await call('elena', 'POST', '/v1/tenant/admins', { userId: 'chen' })).status, 201);
  assert.equal((await call('chen', 'GET', '/v1/tenant/admins')).status, 200, 'now an administrator');
  assert.equal((await call('elena', 'POST', '/v1/tenant/admins', { userId: 'chen' })).status, 201, 'adding twice is harmless');

  assert.equal((await call('dara', 'DELETE', '/v1/tenant/admins/chen')).status, 403);
  assert.equal((await call('elena', 'DELETE', '/v1/tenant/admins/elena')).body.error.code, 'SUPER_ADMIN_REQUIRED');
  assert.equal((await call('elena', 'DELETE', '/v1/tenant/admins/nobody')).status, 404);
  assert.equal((await call('elena', 'DELETE', '/v1/tenant/admins/chen')).status, 200);
  assert.equal((await call('chen', 'GET', '/v1/tenant/admins')).status, 403, 'no longer an administrator');

  assert.equal((await call('farid', 'PUT', '/v1/tenant/super-admin', { userId: 'farid' })).status, 403);
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'elena' })).body.error.code, 'ALREADY_SUPER_ADMIN');
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'zoe' })).status, 422);
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'farid' })).status, 200);
  assert.deepEqual(await supers(), ['farid']);
  assert.equal((await call('elena', 'POST', '/v1/tenant/admins', { userId: 'chen' })).status, 403, 'the previous holder is now an ordinary administrator');
  assert.equal((await call('farid', 'PUT', '/v1/tenant/super-admin', { userId: 'elena' })).status, 200);
  assert.deepEqual(await supers(), ['elena']);
});

test('NTF-011: email settings are per tenant, validated, secret-free, audited, and tell every administrator', async () => {
  assert.equal((await call('chen', 'GET', '/v1/tenant/notifications')).status, 403);
  assert.deepEqual((await call('dara', 'GET', '/v1/tenant/notifications')).body, { config: null, canSend: true });
  assert.equal((await call('chen', 'PUT', '/v1/tenant/notifications', { provider: 'outbox', fromAddress: 'ops@acme.example' })).status, 403);
  assert.equal((await call('dara', 'PUT', '/v1/tenant/notifications', { provider: 'smtp' })).body.error.code, 'INVALID_MAIL_CONFIG');
  assert.match((await call('dara', 'PUT', '/v1/tenant/notifications', { provider: 'outbox', fromAddress: 'ops@acme.example', password: 'x' })).body.error.message, /vault/);

  box.sent.length = 0;
  const ok = await call('dara', 'PUT', '/v1/tenant/notifications', { provider: 'outbox', fromAddress: 'ops@acme.example' });
  assert.equal(ok.status, 200); assert.equal(ok.body.canSend, true);
  await app.idle();
  assert.deepEqual(box.sent.map((m) => m.to).sort(), ['dara@acme.example', 'elena@acme.example', 'farid@acme.example']);
  assert.match(box.sent[0]!.subject, /^Tenant settings changed/);
  assert.equal((await call('ben', 'GET', '/v1/notifications')).body.length, 0, 'people who are not administrators are not told');
  assert.equal((await call('zoe', 'GET', '/v1/tenant/notifications')).body.config, null, 'another tenant is unaffected');
});

test('a provider this build cannot send with is accepted but reported, and deliveries fail visibly', async () => {
  const r = await call('farid', 'PUT', '/v1/tenant/notifications', { provider: 'smtp', fromAddress: 'ops@acme.example', host: 'smtp.acme.example', port: 587, secretRef: 'vault:mail/acme' });
  assert.equal(r.body.canSend, false);
  await app.idle();
  const mine = (await call('dara', 'GET', '/v1/notifications')).body;
  const failed = mine.find((n: { status: string }) => n.status === 'failed');
  assert.match(failed.error, /not installed/);
  await call('dara', 'PUT', '/v1/tenant/notifications', { provider: 'outbox', fromAddress: 'ops@acme.example' });
  await app.idle();
});

test('bootstrap: administrators are seeded only once; a tenant with no flagged administrator starts with none', async () => {
  const s = new Store();
  const a = mk(s);
  const b = mk(s);
  assert.equal(s.listAdmins('acme').length, 3, 'a second app on the same store does not re-seed');
  s.addAdmin('acme', 'chen');
  const c = mk(s);
  assert.equal(s.listAdmins('acme').length, 4);
  const bare = new Store();
  mk(bare, new Map([['x', { id: 'x', tenantId: 'solo', role: 'L5' as const }], ['y', { id: 'y', tenantId: 'solo', role: 'L2' as const, tenantAdmin: true }]]));
  assert.deepEqual(bare.listAdmins('solo'), [{ userId: 'y', kind: 'admin' }]);
  for (const x of [a, b, c]) x.server.close();
  s.close(); bare.close();
});
