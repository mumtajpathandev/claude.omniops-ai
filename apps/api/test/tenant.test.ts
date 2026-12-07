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
const grants = async (who = 'elena') => (await call(who, 'GET', '/v1/tenant/roles')).body as { userId: string; role: string }[];
const supers = async () => (await grants()).filter((g) => g.role === 'tenant-super-admin').map((g) => g.userId);

test('ROL-009: a tenant starts with one super administrator and several administrators; ordinary users cannot see roles', async () => {
  const list = await grants('dara');
  assert.deepEqual(list.filter((g) => g.role.startsWith('tenant')), [
    { userId: 'dara', role: 'tenant-admin' }, { userId: 'farid', role: 'tenant-admin' }, { userId: 'elena', role: 'tenant-super-admin' },
  ]);
  const denied = await call('chen', 'GET', '/v1/tenant/roles');
  assert.equal(denied.status, 403); assert.equal(denied.body.error.code, 'NEEDS_TENANT_ADMIN');
  assert.equal((await call('elena', 'GET', '/v1/tenant/roles')).status, 200, 'the super administrator can also read');
  assert.deepEqual((await call('zoe', 'GET', '/v1/tenant/roles')).body.filter((g: { role: string }) => g.role.startsWith('tenant')), [{ userId: 'zoe', role: 'tenant-super-admin' }], 'another tenant has its own');
});

test('ROL-012: one person can hold several roles; a tenant administrator hands out the working roles, only the super administrator hands out administrator roles', async () => {
  assert.equal((await call('chen', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'auditor' })).body.error.code, 'NEEDS_TENANT_ADMIN');
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'mcp-dashboard-admin' })).status, 201);
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'data-import-admin' })).status, 201);
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'data-import-admin' })).status, 201, 'giving it twice is harmless');
  assert.deepEqual((await grants()).filter((g) => g.userId === 'chen').map((g) => g.role).sort(), ['data-import-admin', 'mcp-dashboard-admin'], 'two roles on one person');
  assert.equal((await call('chen', 'GET', '/v1/tenant/roles')).status, 403, 'neither role includes tenant administration');
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'tenant-admin' })).body.error.code, 'NEEDS_SUPER_ADMIN');
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'wizard' })).body.error.code, 'UNKNOWN_ROLE');
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'zoe', role: 'auditor' })).body.error.code, 'NOT_A_MEMBER');
  assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { role: 'auditor' })).status, 422);
  assert.equal((await call('elena', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'tenant-super-admin' })).body.error.code, 'USE_TRANSFER');

  assert.equal((await call('dara', 'DELETE', '/v1/tenant/roles/chen/mcp-dashboard-admin')).status, 200);
  assert.equal((await call('dara', 'DELETE', '/v1/tenant/roles/chen/mcp-dashboard-admin')).status, 404, 'already gone');
  assert.equal((await call('dara', 'DELETE', '/v1/tenant/roles/chen/wizard')).status, 422);
  assert.equal((await call('dara', 'DELETE', '/v1/tenant/roles/farid/tenant-admin')).status, 403, 'removing an administrator role is for the super administrator');
  assert.equal((await call('elena', 'DELETE', '/v1/tenant/roles/farid/tenant-admin')).status, 200);
  assert.equal((await call('elena', 'POST', '/v1/tenant/roles', { userId: 'farid', role: 'tenant-admin' })).status, 201);
  assert.equal((await call('elena', 'DELETE', '/v1/tenant/roles/elena/tenant-super-admin')).body.error.code, 'SUPER_ADMIN_REQUIRED');
  await call('dara', 'DELETE', '/v1/tenant/roles/chen/data-import-admin');
});

test('ROL-010: the super administrator role is moved in one step, so there is always exactly one', async () => {
  assert.equal((await call('farid', 'PUT', '/v1/tenant/super-admin', { userId: 'farid' })).status, 403);
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'elena' })).body.error.code, 'ALREADY_SUPER_ADMIN');
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'zoe' })).status, 422);
  assert.equal((await call('elena', 'PUT', '/v1/tenant/super-admin', { userId: 'farid' })).status, 200);
  assert.deepEqual(await supers(), ['farid']);
  const mine = (await grants()).filter((g) => g.userId === 'farid').map((g) => g.role);
  assert.deepEqual(mine.sort(), ['data-import-admin', 'tenant-super-admin'], 'the old administrator grant is folded into the new role; other roles stay');
  assert.equal((await call('elena', 'POST', '/v1/tenant/roles', { userId: 'chen', role: 'tenant-admin' })).status, 403, 'the previous holder is now an ordinary administrator');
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

test('bootstrap: administrators are seeded only once; a tenant with no granted roles starts with none', async () => {
  const s = new Store();
  const a = mk(s);
  const b = mk(s);
  const seeded = s.listGrants('acme').length;
  assert.ok(seeded > 3, 'seeded from the directory');
  s.grant('acme', 'chen', 'auditor');
  const c = mk(s);
  assert.equal(s.listGrants('acme').length, seeded + 1, 'a second app on the same store does not re-seed');
  const bare = new Store();
  mk(bare, new Map([['x', { id: 'x', tenantId: 'solo', role: 'L5' as const }], ['y', { id: 'y', tenantId: 'solo', role: 'L2' as const, roles: ['tenant-admin' as const] }]]));
  assert.deepEqual(bare.listGrants('solo'), [{ userId: 'y', role: 'tenant-admin' }]);
  for (const x of [a, b, c]) x.server.close();
  s.close(); bare.close();
});
