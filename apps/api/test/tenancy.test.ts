import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { StorageRouter, RoutingError } from '../src/storage/router.ts';
import { InMemoryTenantRegistry, POOLED_TARGET } from '../src/storage/registry.ts';
import { SqliteStorage } from '../src/storage/sqlite.ts';
import type { Storage } from '../src/storage/types.ts';
import { ROUTING_STATUS, ensureRegistered, pooledEntry, refusalOf } from '../src/tenancy.ts';
import { dueTenants } from '../src/identity/sync.ts';
import { testDb } from './helpers.ts';
import { FakeIdp, OIDC_SETTINGS, harness } from './idp-fixture.ts';

/**
 * DBR-004, ARC-027, DEC-38: every request reaches data through StorageRouter.forTenant, once, for the tenant of the person who asked.
 * A refusal from the router is a plain JSON error with the router's reason; a lookup that must find the tenant first reads each active
 * tenant in its own context.
 */

/** The database underneath the router, recording the tenant id of every call, so a test can prove which tenants a request touched. */
class SpyStorage extends SqliteStorage {
  calls: { method: string; tenant: string }[] = [];
  constructor() {
    super(':memory:');
    return new Proxy(this, {
      get: (target, prop, receiver) => {
        const v = Reflect.get(target, prop, receiver);
        if (typeof v !== 'function' || typeof prop !== 'string' || ['close', 'constructor'].includes(prop)) return v;
        return (...a: unknown[]) => { if (typeof a[0] === 'string') target.calls.push({ method: prop, tenant: a[0] }); return v.apply(target, a); };
      },
    });
  }
}
/** The router, counting how many times each request asked it for a tenant. */
class CountingRouter extends StorageRouter {
  asked: string[] = [];
  override async forTenant(tenantId: string) { this.asked.push(tenantId); return super.forTenant(tenantId); }
}

async function rig(o: { autoRegister?: boolean; register?: string[] } = {}) {
  const spy = new SpyStorage();
  const registry = new InMemoryTenantRegistry();
  const router = new CountingRouter({ registry, open: async (ref) => { if (ref === 'vault:db/broken') throw new Error('connect ECONNREFUSED 10.0.0.5:5432'); return spy as unknown as Storage; } });
  for (const t of o.register ?? ['acme', 'globex']) await router.registerTenant(pooledEntry(t, 'test'), 'test');
  const directory = devDirectory();
  directory.set('ines', { id: 'ines', tenantId: 'initech', role: 'L5' });
  const app = createApp({ router, directory, connectorFor: () => new SimConnector(), autoRegister: o.autoRegister ?? false, clock: { now: () => Date.parse('2026-12-07T10:00:00Z') } });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  return { spy, registry, router, app, call, close: async () => { await app.idle(); await new Promise<void>((r) => { app.server.close(() => r()); }); await spy.close(); } };
}

test('DBR-004: a request asks the router once, for the tenant of the person, and the database sees no other tenant', async () => {
  const r = await rig();
  try {
    await r.app.ready;
    const requests: [string, string, string, unknown?][] = [
      ['elena', 'POST', '/v1/types', { name: 'Cache', source: 'AWS', fieldLines: 'node: Text\nnodes: Number' }],
      ['elena', 'GET', '/v1/types'],
      ['elena', 'GET', '/v1/uploads'],
      ['elena', 'GET', '/v1/stale'],
      ['elena', 'GET', '/v1/scorecard'],
      ['elena', 'GET', '/v1/tenant/roles'],
      ['elena', 'GET', '/v1/mcp'],
      ['elena', 'GET', '/v1/notifications'],
      ['omar', 'GET', '/v1/audit'],
      ['elena', 'PUT', '/v1/notifications/preferences', { digest: 'daily' }],
      ['elena', 'POST', '/v1/digests/executive/preview', {}],
      ['elena', 'GET', '/v1/tenant/notifications'],
      ['zoe', 'POST', '/v1/types', { name: 'Globex cache', source: 'AWS', fieldLines: 'node: Text' }],
      ['zoe', 'GET', '/v1/types'],
      ['zoe', 'GET', '/v1/audit'],
    ];
    for (const [who, method, path, body] of requests) {
      const tenant = who === 'zoe' ? 'globex' : 'acme';
      r.router.asked.length = 0; r.spy.calls.length = 0;
      const res = await r.call(who, method, path, body);
      assert.ok(res.status < 500, `${who} ${method} ${path}: ${res.status}`);
      assert.deepEqual(r.router.asked, [tenant], `${who} ${method} ${path} asked the router once, for ${tenant}`);
      await r.app.idle();
      assert.ok(r.spy.calls.length > 0, `${method} ${path} reached the database`);
      assert.deepEqual([...new Set(r.spy.calls.map((c) => c.tenant))], [tenant], `${method} ${path} touched only ${tenant}`);
    }
    // what each tenant wrote stays in its own rows
    assert.equal((await r.call('zoe', 'GET', '/v1/types')).body.length, 1);
    assert.equal((await r.call('elena', 'GET', '/v1/types')).body.length, 1);
    assert.ok((await r.call('omar', 'GET', '/v1/audit')).body.every((e: { tenantId: string }) => e.tenantId === 'acme'));
  } finally { await r.close(); }
});

test('DBR-004: a suspended tenant gets a plain refusal with the router\'s reason, other tenants carry on, resuming restores access', async () => {
  const r = await rig();
  try {
    assert.equal((await r.call('elena', 'GET', '/v1/types')).status, 200);
    await r.router.suspend('acme', 'ops', 'invoice unpaid');
    for (const [method, path] of [['GET', '/v1/types'], ['GET', '/v1/uploads'], ['POST', '/v1/types'], ['GET', '/v1/scorecard'], ['GET', '/v1/notifications']] as const) {
      const res = await r.call('elena', method, path, method === 'POST' ? { name: 'X', fieldLines: 'a: Text' } : undefined);
      assert.equal(res.status, 403, `${method} ${path}`);
      assert.equal(res.body.error.code, 'TENANT_SUSPENDED');
      assert.match(res.body.error.message, /Tenant acme is suspended \(invoice unpaid\)\. Its data is kept but nothing can read or change it/);
    }
    assert.equal((await r.call('zoe', 'GET', '/v1/types')).status, 200, 'another tenant is not affected');
    assert.equal((await r.call('nobody', 'GET', '/v1/types')).status, 401, 'an unknown person is still unauthenticated, not a tenant error');
    await r.router.resume('acme', 'ops');
    assert.equal((await r.call('elena', 'GET', '/v1/types')).status, 200);
  } finally { await r.close(); }
});

test('DBR-004: offboarding, erased, moving and unavailable tenants are refused with plain JSON and the right status; nothing about a broken database is sent', async () => {
  const logged: unknown[] = []; const original = console.error; console.error = (...a: unknown[]) => { logged.push(a); };
  const r = await rig({ register: ['acme', 'globex', 'initech'] });
  try {
    await r.router.beginOffboarding('globex', { requestedBy: 'a', approvedBy: 'b', reason: 'contract ended' });
    const off = await r.call('zoe', 'GET', '/v1/types');
    assert.deepEqual([off.status, off.body.error.code], [403, 'TENANT_OFFBOARDING']);
    assert.match(off.body.error.message, /being offboarded and can no longer be used/);
    await r.router.completeOffboarding('globex', 'ops');
    const gone = await r.call('zoe', 'GET', '/v1/types');
    assert.deepEqual([gone.status, gone.body.error.code], [410, 'TENANT_ERASED']);

    const entry = (await r.registry.get('initech'))!;
    await r.registry.put({ ...entry, moveStage: 'copying', moveTarget: 'vault:db/other' });
    const moving = await r.call('ines', 'GET', '/v1/types');
    assert.deepEqual([moving.status, moving.body.error.code], [503, 'TENANT_MOVING']);
    assert.match(moving.body.error.message, /unavailable for a short time/);

    await r.registry.put({ ...entry, databaseTarget: 'vault:db/broken' });
    const broken = await r.call('ines', 'GET', '/v1/types');
    assert.deepEqual([broken.status, broken.body.error.code], [503, 'TARGET_UNAVAILABLE']);
    assert.ok(!/vault:db\/broken|cannot be opened|ECONNREFUSED/.test(broken.body.error.message), 'the detail goes to the log, not to the client');
    assert.ok(logged.length >= 1, 'a refusal that is our side to fix is logged');
  } finally { await r.close(); console.error = original; }
});

test('DBR-004: an unregistered tenant is refused unless auto-registration is on, and then it becomes a pooled tenant, once', async () => {
  const strict = await rig();
  try {
    const no = await strict.call('ines', 'GET', '/v1/types');
    assert.deepEqual([no.status, no.body.error.code], [404, 'UNKNOWN_TENANT']);
    assert.match(no.body.error.message, /Tenant initech is not registered/);
    assert.equal(await strict.registry.get('initech'), null, 'production tenants are created through registry entries only; a request creates nothing');
  } finally { await strict.close(); }

  const dev = await rig({ autoRegister: true, register: [] });
  try {
    await dev.app.ready;
    assert.deepEqual((await dev.registry.list()).map((e) => e.tenantId), ['acme', 'globex', 'initech'], 'the tenants of the directory are registered at startup');
    const e = (await dev.registry.get('initech'))!;
    assert.deepEqual([e.tier, e.databaseTarget, e.partitionKey, e.status, e.encryptionKeyRef], ['pooled', POOLED_TARGET, 'initech', 'active', null]);
    assert.equal((await dev.call('ines', 'GET', '/v1/types')).status, 200);
    assert.equal((await dev.registry.listAudit('initech')).filter((a) => a.action === 'tenant.register').length, 1);
    await dev.router.suspend('initech', 'ops', 'test');
    assert.equal((await dev.call('ines', 'GET', '/v1/types')).status, 403, 'auto-registration never overrides an existing entry');
  } finally { await dev.close(); }

  // a person whose tenant appears after startup is registered by the request
  const late = await rig({ autoRegister: true, register: ['acme', 'globex'] });
  try {
    await late.app.ready;
    assert.equal((await late.call('ines', 'GET', '/v1/types')).status, 200);
    assert.ok(await late.registry.get('initech'));
  } finally { await late.close(); }
});

test('DBR-004: a tenant that is refused at startup is skipped, not seeded, and does not stop the others', async () => {
  const spy = new SpyStorage(); const registry = new InMemoryTenantRegistry();
  const router = new StorageRouter({ registry, open: async () => spy as unknown as Storage });
  await router.registerTenant(pooledEntry('acme'), 't'); await router.registerTenant(pooledEntry('globex'), 't');
  await router.suspend('globex', 't', 'x');
  const app = createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector(), autoRegister: false });
  try {
    await app.ready;
    assert.ok((await spy.listGrants('acme')).length > 0, 'acme was seeded');
    assert.equal((await spy.listGrants('globex')).length, 0, 'the suspended tenant was not touched');
  } finally { await app.idle(); await spy.close(); }
});

test('DBR-004: the pure helpers: status per refusal code, the pooled entry, and ensureRegistered leaves an existing entry alone', async () => {
  const codes = Object.keys(ROUTING_STATUS) as (keyof typeof ROUTING_STATUS)[];
  assert.equal(codes.length, 10);
  assert.ok(codes.every((c) => ROUTING_STATUS[c] >= 400 && ROUTING_STATUS[c] < 600));
  assert.deepEqual([ROUTING_STATUS.UNKNOWN_TENANT, ROUTING_STATUS.TENANT_SUSPENDED, ROUTING_STATUS.TENANT_OFFBOARDING], [404, 403, 403]);
  assert.deepEqual(refusalOf(new RoutingError('TENANT_SUSPENDED', 'because')), { status: 403, code: 'TENANT_SUSPENDED', message: 'because' });
  assert.equal(refusalOf(new RoutingError('TARGET_UNAVAILABLE', 'secret detail')).message.includes('secret'), false);
  assert.deepEqual(pooledEntry('t9'), { tenantId: 't9', tier: 'pooled', databaseTarget: POOLED_TARGET, region: 'dev', partitionKey: 't9', status: 'active', encryptionKeyRef: null });
  const { router, registry, db } = testDb();
  await ensureRegistered(router, 't9'); await ensureRegistered(router, 't9');
  assert.equal((await registry.list()).length, 1);
  await assert.rejects(ensureRegistered(router, 'bad id!'), (e: unknown) => e instanceof RoutingError && e.code === 'INVALID_ENTRY');
  await db.close();
});

test('DBR-004: lookups that must find the tenant first read each active tenant in its own context and skip suspended ones', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch, secrets: { 'vault:identity/acme': 'the-secret' } });
  try {
    await h.app.ready;
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS)).status, 200);
    const scimSettings = { provider: 'none', allowedEmailDomains: ['globex.example'], directory: { kind: 'scim', syncIntervalMinutes: 60 }, groupMapping: [] };
    assert.equal((await h.call('zoe', 'PUT', '/v1/tenant/identity', scimSettings)).status, 200);
    const token = (await h.call('zoe', 'POST', '/v1/tenant/identity/scim-token')).body.token as string;
    const scim = (path = '/Users') => h.call('', 'GET', `/scim/v2${path}`, undefined, { authorization: `Bearer ${token}` });

    // by email domain: the tenant is found among the active tenants
    const start = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    assert.equal(start.status, 200);
    assert.equal((await scim()).status, 200);

    await h.router.suspend('acme', 'ops', 'test');
    await h.router.suspend('globex', 'ops', 'test');
    const byDomain = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    assert.deepEqual([byDomain.status, byDomain.body.error.code], [404, 'NO_SSO'], 'a suspended tenant is not even looked at');
    const bySlug = await h.call('', 'POST', '/v1/auth/oidc/start', { tenant: 'acme' });
    assert.deepEqual([bySlug.status, bySlug.body.error.code], [403, 'TENANT_SUSPENDED']);
    const noToken = await scim();
    assert.equal(noToken.status, 401, 'the SCIM token of a suspended tenant finds nobody');
    assert.equal(noToken.body.schemas[0], 'urn:ietf:params:scim:api:messages:2.0:Error');
    // the callback of a sign-in started before the suspension finds nothing
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: start.body.state, code: 'x' });
    assert.deepEqual([cb.status, cb.body.error.code], [400, 'LOGIN_UNKNOWN']);
    // an unknown name is "no single sign-on" and registers nothing
    const nope = await h.call('', 'POST', '/v1/auth/oidc/start', { tenant: 'nope' });
    assert.deepEqual([nope.status, nope.body.error.code], [404, 'NO_SSO']);
    assert.ok(!(await h.router.listAllConfigByPrefix('identity-settings')).some((x) => x.tenantId === 'nope'));
    // the scheduled sync leaves suspended tenants alone
    assert.deepEqual(await h.app.identity!.runDueSyncs(), []);

    await h.router.resume('globex', 'ops');
    assert.equal((await scim()).status, 200);
    await h.router.resume('acme', 'ops');
    assert.equal((await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' })).status, 200);
  } finally { await h.close(); }
});

test('DBR-004: a signed session of a person in a suspended tenant is refused, whether or not the person is in memory; SCIM refuses a tenant suspended after its token was found', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch });
  try {
    await h.app.ready;
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS)).status, 200);
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code: idp.authorize(s.body.authorizationUrl, 'ada@acme.example') });
    const bearer = { authorization: `Bearer ${cb.body.token}` };
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, bearer)).status, 200);
    await h.router.suspend('acme', 'ops', 'test');
    const inMemory = await h.call('', 'GET', '/v1/types', undefined, bearer);
    assert.deepEqual([inMemory.status, inMemory.body.error.code], [403, 'TENANT_SUSPENDED']);
    // another instance that never saw Ada asks the identity source, which goes through the router too
    const fresh = await harness({ fetch: idp.fetch });
    try {
      await fresh.app.ready;
      await fresh.db.putConfig('acme', 'idp-person:ada@acme.example', (await h.db.getConfig('acme', 'idp-person:ada@acme.example')));
      await fresh.router.suspend('acme', 't', 'test');
      const id = await fresh.app.identity!.identify('acme:ada@acme.example').catch((e: unknown) => e);
      assert.ok(id instanceof RoutingError && id.code === 'TENANT_SUSPENDED');
      assert.equal(await fresh.app.identity!.identify('unregistered:ada'), undefined, 'an unregistered tenant vouches for nobody');
    } finally { await fresh.close(); }
  } finally { await h.close(); }
});

test('DBR-004: dueTenants reads each active tenant in its own context', async () => {
  const { router, db } = testDb();
  for (const t of ['t1', 't2', 't3']) await ensureRegistered(router, t);
  const pull = { provider: 'none', allowedEmailDomains: [], groupMapping: [], defaultAccess: 'viewer', directory: { kind: 'okta', syncIntervalMinutes: 60 } };
  await db.putConfig('t1', 'identity-settings', pull);
  await db.putConfig('t2', 'identity-settings', { ...pull, directory: { kind: 'scim', syncIntervalMinutes: 60 } });
  await db.putConfig('t3', 'identity-settings', pull);
  assert.deepEqual(await dueTenants(router, Date.now()), ['t1', 't3'], 'a push source (SCIM) is never pulled');
  await router.suspend('t3', 'ops', 'x');
  assert.deepEqual(await dueTenants(router, Date.now()), ['t1']);
  await db.close();
});

test('DBR-004: if startup cannot read the database the health check still answers and every other request is a plain 500', async () => {
  const logged: unknown[] = []; const original = console.error; console.error = (...a: unknown[]) => { logged.push(a); };
  class Broken extends SqliteStorage { override async listGrants(): Promise<never> { throw new Error('disk is gone'); } }
  const db = new Broken(':memory:');
  const router = new StorageRouter({ registry: new InMemoryTenantRegistry(), open: async () => db });
  const app = createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector() });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  try {
    assert.equal((await fetch(`${base}/v1/health`)).status, 200);
    const res = await fetch(`${base}/v1/types`, { headers: { 'x-principal': 'elena' } });
    assert.equal(res.status, 500);
    assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'INTERNAL');
    assert.ok(logged.length >= 1);
  } finally { console.error = original; await new Promise<void>((r) => { app.server.close(() => r()); }); await db.close(); }
});
