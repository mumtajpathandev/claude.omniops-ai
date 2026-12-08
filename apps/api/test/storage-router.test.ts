import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { SqliteStorage, sqliteOpener } from '../src/storage/sqlite.ts';
import { StorageRouter, RoutingError } from '../src/storage/router.ts';
import { InMemoryTenantRegistry, SqliteTenantRegistry, validateEntry, type TenantEntry } from '../src/storage/registry.ts';
import { summarize, firstDifference, canonicalJson, type TenantRows } from '../src/storage/tables.ts';
import { TENANT_METHODS, type Storage } from '../src/storage/types.ts';

const entry = (tenantId: string, over: Partial<TenantEntry> = {}): TenantEntry => ({
  tenantId, tier: 'pooled', databaseTarget: 'vault:db/pooled', region: 'eu-west', partitionKey: tenantId, status: 'active', encryptionKeyRef: `kms:keys/${tenantId}`, ...over,
});
const type = (tenantId: string, id: string) => ({ tenantId, id, name: id, fields: [] }) as never;
const at = new Date('2026-12-08T10:00:00Z');
const refusal = async (p: Promise<unknown>, code: string, text: RegExp) => {
  await assert.rejects(p, (e: unknown) => { assert.ok(e instanceof RoutingError); assert.equal(e.code, code); assert.match(e.message, text); return true; });
};

/** A router whose every vault reference is its own in-memory SQLite database; `made` lets a test reach them. */
function setup(wrap?: (ref: string, s: SqliteStorage) => Storage) {
  const made = new Map<string, Storage>();
  const base = sqliteOpener(() => ':memory:');
  const registry = new InMemoryTenantRegistry();
  const router = new StorageRouter({ registry, now: () => at, open: async (ref, e) => { const s = (await base(ref, e)) as SqliteStorage; const w = wrap ? wrap(ref, s) : s; made.set(ref, w); return w; } });
  return { router, registry, made };
}

test('DEC-38: pooled tenants share one database, a dedicated tenant has its own, and handlers use the same calls for both', async () => {
  const { router, made } = setup();
  await router.registerTenant(entry('acme'), 'ops');
  await router.registerTenant(entry('globex'), 'ops');
  await router.registerTenant(entry('initech', { tier: 'dedicated', databaseTarget: 'vault:db/initech' }), 'ops');
  const work = async (id: string) => { const s = await router.forTenant(id); await s.putType(type(id, 'server')); await s.putConfig('k', id); return s; };
  for (const id of ['acme', 'globex', 'initech']) await work(id);
  assert.equal(made.size, 2, 'two databases: the shared one and initech\'s');
  assert.deepEqual([...made.keys()].sort(), ['vault:db/initech', 'vault:db/pooled']);
  // the shared database holds acme and globex; initech's holds only initech
  const shared = made.get('vault:db/pooled')!, own = made.get('vault:db/initech')!;
  assert.equal((await shared.listTypes('acme')).length, 1); assert.equal((await shared.listTypes('globex')).length, 1); assert.equal((await shared.listTypes('initech')).length, 0);
  assert.equal((await own.listTypes('initech')).length, 1); assert.equal((await own.listTypes('acme')).length, 0);
  await router.close();
});

test('ARC-007: storage handed out is bound to one tenant and cannot be pointed at another', async () => {
  const { router } = setup();
  await router.registerTenant(entry('acme'), 'ops'); await router.registerTenant(entry('globex'), 'ops');
  const acme = await router.forTenant('acme'), globex = await router.forTenant('globex');
  await acme.putType(type('acme', 'a')); await globex.putType(type('globex', 'g'));
  assert.deepEqual((await acme.listTypes()).map((t) => t.id), ['a']);
  assert.deepEqual((await globex.listTypes()).map((t) => t.id), ['g']);
  assert.equal(await acme.getType('g'), null, 'another tenant\'s id is simply not found');
  await assert.rejects(acme.putType(type('globex', 'sneaky')), /cannot be written for tenant/);
  assert.deepEqual((await globex.listTypes()).map((t) => t.id), ['g']);
  assert.ok(Object.isFrozen(acme));
  assert.deepEqual(Object.keys(acme).sort(), [...TENANT_METHODS].sort(), 'only the per-tenant operations exist: no export, import, close or cross-tenant call');
  for (const name of ['tenantsWithConfig', 'listAllConfigByPrefix', 'exportTenant', 'importTenant', 'close', 'forTenant']) assert.equal(name in acme, false);
  await router.close();
});

test('ARC-007: an unknown tenant, a suspended tenant and one being offboarded are refused with a plain reason', async () => {
  const { router, registry } = setup();
  await refusal(router.forTenant('nobody'), 'UNKNOWN_TENANT', /Tenant nobody is not registered/);
  await router.registerTenant(entry('acme'), 'ops');
  await (await router.forTenant('acme')).putConfig('k', 1);
  await refusal(router.suspend('acme', 'ops', ' '), 'BAD_REQUEST', /reason is required/);
  await router.suspend('acme', 'ops', 'unpaid invoice');
  await refusal(router.forTenant('acme'), 'TENANT_SUSPENDED', /suspended \(unpaid invoice\)\. Its data is kept/);
  await refusal(router.suspend('acme', 'ops', 'again'), 'BAD_REQUEST', /is suspended, not active/);
  await router.resume('acme', 'ops');
  assert.equal(await (await router.forTenant('acme')).getConfig('k'), 1, 'the data was kept');
  await refusal(router.resume('acme', 'ops'), 'BAD_REQUEST', /is active, not suspended/);
  await refusal(router.suspend('nobody', 'ops', 'x'), 'UNKNOWN_TENANT', /not registered/);
  await registry.put({ ...(await registry.get('acme'))!, status: 'offboarding' });
  await refusal(router.forTenant('acme'), 'TENANT_OFFBOARDING', /being offboarded/);
  assert.deepEqual((await registry.listAudit('acme')).map((a) => a.action), ['tenant.register', 'tenant.suspend', 'tenant.resume']);
  await router.close();
});

test('DEC-38: a registry entry must hold a vault reference, never a connection string, and says why when it does not', async () => {
  const bad = (over: Partial<TenantEntry>) => validateEntry(entry('acme', over));
  assert.equal(bad({}), null);
  assert.match(bad({ databaseTarget: 'postgres://u:p@host/db' })!, /looks like a connection string/);
  assert.match(bad({ databaseTarget: 'host=db password=x' })!, /looks like a connection string/);
  assert.match(bad({ databaseTarget: 'data/acme.sqlite' })!, /must be a vault reference/);
  assert.match(bad({ moveTarget: 'postgres://x' })!, /move target looks like/);
  assert.match(bad({ previousTarget: 'nope' })!, /previous target must be a vault reference/);
  assert.match(bad({ tier: 'shared' as never })!, /tier must be one of/);
  assert.match(bad({ status: 'gone' as never })!, /status must be one of/);
  assert.match(bad({ region: ' ' })!, /region is required/);
  assert.match(bad({ partitionKey: 'other' })!, /partition key must equal/);
  assert.match(bad({ encryptionKeyRef: 'secret-key-bytes' })!, /encryption key must be a reference/);
  assert.equal(bad({ encryptionKeyRef: null }), null);
  assert.match(validateEntry(entry('../x'))!, /tenant id must be/);
  const { router } = setup();
  await refusal(router.registerTenant(entry('acme', { databaseTarget: 'postgres://u:p@h/d' }), 'ops'), 'INVALID_ENTRY', /connection string/);
  await router.registerTenant(entry('acme'), 'ops');
  await refusal(router.registerTenant(entry('acme'), 'ops'), 'TENANT_EXISTS', /already registered/);
  await router.close();
});

test('DEC-38: a reference this server cannot open is refused when registering and when serving', async () => {
  const registry = new InMemoryTenantRegistry();
  const router = new StorageRouter({ registry, open: sqliteOpener((r) => (r === 'vault:db/pooled' ? ':memory:' : undefined)) });
  await refusal(router.registerTenant(entry('acme', { databaseTarget: 'vault:db/unset' }), 'ops'), 'TARGET_UNAVAILABLE', /vault:db\/unset for tenant acme cannot be opened: the reference vault:db\/unset is not set up/);
  await registry.put(entry('acme', { databaseTarget: 'vault:db/unset' }));
  await refusal(router.forTenant('acme'), 'TARGET_UNAVAILABLE', /cannot be opened/);
  const odd = new StorageRouter({ registry, open: async () => { throw 'plain text failure'; } });
  await refusal(odd.forTenant('acme'), 'TARGET_UNAVAILABLE', /plain text failure/);
  await router.close();
});

test('ARC-007: lookups that must find the tenant first read each active tenant in its own context and skip the others', async () => {
  const { router, registry } = setup();
  for (const id of ['a', 'b', 'c', 'd']) await router.registerTenant(entry(id, id === 'c' ? { tier: 'dedicated', databaseTarget: 'vault:db/c' } : {}), 'ops');
  for (const id of ['a', 'b', 'c', 'd']) { const s = await router.forTenant(id); if (id !== 'd') await s.putConfig('identity:settings', { domain: `${id}.example` }); await s.putConfig('other', 1); }
  await router.suspend('b', 'ops', 'x');
  await registry.put({ ...(await registry.get('d'))!, moveStage: 'copying', moveTarget: 'vault:db/z' });
  await registry.put(entry('e', { erasedAt: '2026-12-01T00:00:00.000Z' }));
  assert.deepEqual(await router.tenantsWithConfig('identity:settings'), ['a', 'c']);
  assert.deepEqual((await router.listAllConfigByPrefix<{ domain: string }>('identity:')).map((r) => `${r.tenantId}:${r.key}:${r.value.domain}`), ['a:identity:settings:a.example', 'c:identity:settings:c.example']);
  await router.close();
});

test('ARC-018: moving a tenant copies everything, proves the copy, switches the registry and keeps the source until confirmed', async () => {
  const { router, registry, made } = setup();
  await router.registerTenant(entry('acme'), 'ops'); await router.registerTenant(entry('globex'), 'ops');
  const acme = await router.forTenant('acme');
  await acme.putType(type('acme', 't1')); await acme.putConfig('k', { n: 1 }); await acme.grant('dara', 'tenant-admin' as never);
  await acme.addAudit({ tenantId: 'acme', id: 'e1', at: '2026-12-08T09:00:00.000Z', actor: 'dara', action: 'x', target: 't', detail: '' } as never);
  await (await router.forTenant('globex')).putType(type('globex', 'g1'));
  const pooled = made.get('vault:db/pooled')!;
  const before = summarize(await pooled.exportTenant('acme'));

  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/pooled', actor: 'ops' }), 'BAD_REQUEST', /already on vault:db\/pooled/);
  await refusal(router.moveTenant('acme', { toTarget: 'postgres://u:p@h/d', actor: 'ops' }), 'INVALID_ENTRY', /connection string/);
  await refusal(router.moveTenant('nobody', { toTarget: 'vault:db/x', actor: 'ops' }), 'UNKNOWN_TENANT', /not registered/);
  const report = await router.moveTenant('acme', { toTarget: 'vault:db/acme', toTier: 'dedicated', actor: 'ops' });

  assert.equal(report.sourceKept, true); assert.equal(report.tier, 'dedicated');
  assert.deepEqual(report.tables, before, 'row counts and checksums of every table are the same after the copy');
  assert.equal(report.tables['types']!.count, 1); assert.equal(report.tables['audit']!.count, 1);
  const moved = (await registry.get('acme'))!;
  assert.equal(moved.databaseTarget, 'vault:db/acme'); assert.equal(moved.tier, 'dedicated'); assert.equal(moved.previousTarget, 'vault:db/pooled'); assert.equal(moved.moveStage, undefined);
  // new reads and writes go to the new database; the old copy is still there, untouched
  const after = await router.forTenant('acme');
  assert.deepEqual((await after.listTypes()).map((t) => t.id), ['t1']);
  await after.putType(type('acme', 't2'));
  assert.equal((await made.get('vault:db/acme')!.listTypes('acme')).length, 2);
  assert.equal((await pooled.listTypes('acme')).length, 1, 'source kept until confirmed');
  assert.equal((await pooled.listTypes('globex')).length, 1, 'the neighbour never moved');
  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/other', actor: 'ops' }), 'BAD_REQUEST', /not confirmed yet/);
  await refusal(router.beginOffboarding('acme', { requestedBy: 'a', approvedBy: 'b', reason: 'x' }), 'BAD_REQUEST', /move that is not finished or confirmed/);

  const confirmed = await router.confirmMove('acme', 'ops');
  assert.ok(confirmed.removedRows >= 4);
  assert.equal((await pooled.listTypes('acme')).length, 0, 'the source copy is removed only now');
  assert.equal((await pooled.listTypes('globex')).length, 1);
  assert.equal((await registry.get('acme'))!.previousTarget, undefined);
  await refusal(router.confirmMove('acme', 'ops'), 'BAD_REQUEST', /no unconfirmed move/);
  await refusal(router.revertMove('acme', 'ops'), 'BAD_REQUEST', /no unconfirmed move to revert/);
  assert.deepEqual((await registry.listAudit('acme')).map((a) => a.action), ['tenant.register', 'tenant.move.start', 'tenant.move.switched', 'tenant.move.confirmed']);
  await router.close();
});

test('ARC-018: a move can be reverted before it is confirmed, and the changes made since come back with it', async () => {
  const { router, registry, made } = setup();
  await router.registerTenant(entry('acme'), 'ops');
  await (await router.forTenant('acme')).putType(type('acme', 't1'));
  await router.moveTenant('acme', { toTarget: 'vault:db/acme', actor: 'ops' });
  await (await router.forTenant('acme')).putType(type('acme', 't2'));
  const report = await router.revertMove('acme', 'ops');
  assert.equal(report.to, 'vault:db/pooled'); assert.equal(report.tables['types']!.count, 2);
  const e = (await registry.get('acme'))!;
  assert.equal(e.databaseTarget, 'vault:db/pooled'); assert.equal(e.previousTarget, 'vault:db/acme');
  assert.deepEqual((await (await router.forTenant('acme')).listTypes()).map((t) => t.id), ['t1', 't2']);
  await router.confirmMove('acme', 'ops');
  assert.equal((await made.get('vault:db/acme')!.listTypes('acme')).length, 0);
  await router.close();
});

test('ARC-018: nobody can use a tenant while it is being copied, and a copy that does not match is never switched to', async () => {
  let duringCopy: unknown;
  class Spy extends SqliteStorage {
    router?: StorageRouter; mode: 'ok' | 'lossy' | 'throws' = 'ok';
    override async importTenant(t: string, rows: TenantRows) {
      if (this.router) duringCopy = await this.router.forTenant(t).catch((e: unknown) => e);
      if (this.mode === 'throws') throw new Error('disk full');
      await super.importTenant(t, this.mode === 'lossy' ? { ...rows, types: rows['types']!.slice(1) } : rows);
    }
  }
  const spies = new Map<string, Spy>();
  const { router, registry } = setup((ref, s) => { const spy = new Spy(s.store); spies.set(ref, spy); return spy; });
  await router.registerTenant(entry('acme'), 'ops');
  const s = await router.forTenant('acme'); await s.putType(type('acme', 't1')); await s.putType(type('acme', 't2'));
  // the destination must be opened before it can be primed: opening happens on the first move attempt, so prime via a failing move
  await registry.put(entry('zzz', { databaseTarget: 'vault:db/new' })); await router.forTenant('zzz');
  const dest = spies.get('vault:db/new')!; dest.router = router;

  dest.mode = 'lossy';
  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/new', actor: 'ops' }), 'MOVE_FAILED', /copy does not match the source \(types: 2 rows at the source, 1 at the destination\)\. Nothing was switched/);
  assert.ok(duringCopy instanceof RoutingError && duringCopy.code === 'TENANT_MOVING' && /being moved/.test(duringCopy.message), 'no reads or writes during the copy');
  let e = (await registry.get('acme'))!;
  assert.equal(e.databaseTarget, 'vault:db/pooled'); assert.equal(e.moveStage, undefined); assert.equal(e.previousTarget, undefined);
  assert.equal((await dest.listTypes('acme')).length, 0, 'the partial copy was removed');
  assert.equal((await (await router.forTenant('acme')).listTypes()).length, 2, 'the tenant works as before');

  dest.mode = 'throws';
  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/new', actor: 'ops' }), 'MOVE_FAILED', /failed and nothing was switched: disk full/);
  dest.mode = 'ok';
  await dest.putType('acme', type('acme', 'leftover'));
  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/new', actor: 'ops' }), 'BAD_REQUEST', /already holds data for tenant acme/);
  await dest.deleteTenant('acme');
  await router.moveTenant('acme', { toTarget: 'vault:db/new', actor: 'ops' });
  e = (await registry.get('acme'))!; assert.equal(e.databaseTarget, 'vault:db/new');
  assert.deepEqual((await registry.listAudit('acme')).map((a) => a.action).filter((a) => a.endsWith('failed')), ['tenant.move.failed', 'tenant.move.failed']);
  await router.close();
});

test('ARC-018: a move needs an active tenant, and two names for one database are refused', async () => {
  const { router, registry } = setup();
  await router.registerTenant(entry('acme'), 'ops');
  await router.suspend('acme', 'ops', 'x');
  await refusal(router.moveTenant('acme', { toTarget: 'vault:db/new', actor: 'ops' }), 'BAD_REQUEST', /must be active/);
  await router.resume('acme', 'ops');
  const shared = new SqliteStorage();
  const same = new StorageRouter({ registry, open: async () => shared });
  await refusal(same.moveTenant('acme', { toTarget: 'vault:db/alias', actor: 'ops' }), 'BAD_REQUEST', /same database as vault:db\/pooled/);
  await router.close();
});

test('ARC-022: offboarding needs a second approver, keeps an audit digest and the key reference in the platform audit, erases the data and asks for the key to go', async () => {
  const { router, registry, made } = setup();
  await router.registerTenant(entry('acme'), 'ops'); await router.registerTenant(entry('globex'), 'ops');
  const acme = await router.forTenant('acme');
  await acme.putType(type('acme', 't1')); await acme.addAudit({ tenantId: 'acme', id: 'e1', at: '2026-12-08T09:00:00.000Z', actor: 'dara', action: 'x', target: 't', detail: '' } as never);
  await (await router.forTenant('globex')).putType(type('globex', 'g1'));
  const digest = summarize(await made.get('vault:db/pooled')!.exportTenant('acme'))['audit']!.checksum;

  await refusal(router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: 'ops', reason: 'contract ended' }), 'BAD_REQUEST', /second person/);
  await refusal(router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: '', reason: 'contract ended' }), 'BAD_REQUEST', /second person/);
  await refusal(router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: 'cto', reason: '' }), 'BAD_REQUEST', /reason is required/);
  await refusal(router.completeOffboarding('acme', 'ops'), 'BAD_REQUEST', /Approve its offboarding first/);
  await router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: 'cto', reason: 'contract ended' });
  await refusal(router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: 'cto', reason: 'again' }), 'BAD_REQUEST', /already being offboarded/);
  await refusal(router.forTenant('acme'), 'TENANT_OFFBOARDING', /being offboarded/);
  const done = await router.completeOffboarding('acme', 'ops');
  assert.equal(done.auditDigest, digest); assert.equal(done.encryptionKeyRef, 'kms:keys/acme'); assert.ok(done.removedRows >= 2);
  const e = (await registry.get('acme'))!;
  assert.equal(e.encryptionKeyRef, null); assert.ok(e.erasedAt && e.keyEraseRequestedAt);
  await refusal(router.forTenant('acme'), 'TENANT_ERASED', /was erased on 2026-12-08/);
  await refusal(router.completeOffboarding('acme', 'ops'), 'TENANT_ERASED', /already erased/);
  await refusal(router.beginOffboarding('acme', { requestedBy: 'ops', approvedBy: 'cto', reason: 'x' }), 'BAD_REQUEST', /already being offboarded/);
  const rec = (await registry.listAudit('acme')).find((a) => a.action === 'tenant.offboard')!;
  assert.equal(rec.detail['auditDigest'], digest); assert.equal(rec.detail['encryptionKeyRef'], 'kms:keys/acme');
  assert.equal((await made.get('vault:db/pooled')!.listTypes('acme')).length, 0);
  assert.equal((await made.get('vault:db/pooled')!.listTypes('globex')).length, 1, 'another tenant is untouched');
  await router.close();
});

test('DEC-38: a dedicated tenant can live in a file of its own, and the registry survives a restart', async () => {
  const dir = `/tmp/omniops-router-${randomUUID()}`;
  const files: Record<string, string> = { 'vault:db/pooled': `${dir}/shared.sqlite`, 'vault:db/initech': `${dir}/initech.sqlite` };
  const open = sqliteOpener((r) => files[r]);
  await (await open('vault:db/pooled', {} as never)).close(); // creates the folder
  const reg1 = new SqliteTenantRegistry(`${dir}/registry.sqlite`);
  const r1 = new StorageRouter({ registry: reg1, open, now: () => at });
  await r1.registerTenant(entry('acme'), 'ops'); await r1.registerTenant(entry('initech', { tier: 'dedicated', databaseTarget: 'vault:db/initech' }), 'ops');
  await (await r1.forTenant('initech')).putType(type('initech', 'x'));
  await r1.close(); reg1.close();
  assert.ok(existsSync(`${dir}/initech.sqlite`) && existsSync(`${dir}/shared.sqlite`), 'one file per dedicated tenant, one shared file');
  const reg2 = new SqliteTenantRegistry(`${dir}/registry.sqlite`);
  const r2 = new StorageRouter({ registry: reg2, open });
  assert.deepEqual((await reg2.list()).map((e) => e.tenantId), ['acme', 'initech']);
  assert.deepEqual((await (await r2.forTenant('initech')).listTypes()).map((t) => t.id), ['x']);
  assert.deepEqual((await reg2.listAudit()).map((a) => a.action), ['tenant.register', 'tenant.register']);
  assert.deepEqual((await reg2.listAudit('acme')).length, 1);
  assert.equal(await reg2.get('nobody'), null);
  await r2.close(); reg2.close();
  rmSync(dir, { recursive: true, force: true });
});

test('ARC-018: the checksum does not depend on row order or on how a database spells JSON', () => {
  assert.equal(canonicalJson('{"b":[1,{"y":2,"x":1}],"a":null}'), '{"a":null,"b":[1,{"x":1,"y":2}]}');
  const rows = (order: string[]): TenantRows => ({ types: order.map((id) => ({ id, json: `{"id":"${id}","z":1,"a":2}` })) });
  const x = summarize(rows(['1', '2'])), y = summarize({ types: [{ id: '2', json: '{ "a": 2, "id": "2", "z": 1 }' }, { id: '1', json: '{"a":2,"z":1,"id":"1"}' }] });
  assert.equal(firstDifference(x, y), null);
  assert.match(firstDifference(x, summarize(rows(['1'])))!, /types: 2 rows at the source, 1 at the destination/);
  assert.match(firstDifference(x, summarize(rows(['1', '3'])))!, /types: the rows differ/);
  assert.equal(summarize({})['audit']!.count, 0);
});
