import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseBackend, vaultVariable, buildRouter, postgresOpener, POOLED_TARGET, type Backend } from '../src/storage/select.ts';
import { PostgresStorage } from '../src/storage/postgres.ts';
import type { SqlClient } from '../src/storage/postgres.ts';

test('DEC-36: DATABASE_URL selects PostgreSQL, OMNIOPS_DB selects SQLite, and SQLite is the default', () => {
  assert.deepEqual(chooseBackend({}), { kind: 'sqlite', path: 'data/omniops.sqlite' });
  assert.deepEqual(chooseBackend({ OMNIOPS_DB: '/data/o.sqlite' }), { kind: 'sqlite', path: '/data/o.sqlite' });
  assert.deepEqual(chooseBackend({ DATABASE_URL: 'postgres://a', OMNIOPS_DB: '/data/o.sqlite' }), { kind: 'postgres', url: 'postgres://a', platformUrl: 'postgres://a' }, 'PostgreSQL wins once DATABASE_URL is set');
  assert.deepEqual(chooseBackend({ DATABASE_URL: 'postgres://a', PLATFORM_DATABASE_URL: 'postgres://p' }), { kind: 'postgres', url: 'postgres://a', platformUrl: 'postgres://p' });
});

test('DEC-38: a vault reference names an environment variable the same way everywhere', () => {
  assert.equal(vaultVariable('vault:db/acme-eu'), 'VAULT_DB_ACME_EU');
  assert.equal(vaultVariable(POOLED_TARGET), 'VAULT_DB_POOLED');
});

test('DEC-38: with SQLite the router serves the pooled file and any dedicated file the environment names', async () => {
  const backend: Backend = { kind: 'sqlite', path: ':memory:' };
  const router = await buildRouter(backend, { VAULT_DB_ACME: ':memory:' });
  const entry = (id: string, target: string) => ({ tenantId: id, tier: 'pooled' as const, databaseTarget: target, region: 'eu', partitionKey: id, status: 'active' as const, encryptionKeyRef: null });
  await router.registerTenant(entry('a', POOLED_TARGET), 'ops');
  await router.registerTenant(entry('b', 'vault:db/acme'), 'ops');
  await assert.rejects(router.registerTenant(entry('c', 'vault:db/unset'), 'ops'), /VAULT_DB_UNSET|not set up/);
  await (await router.forTenant('a')).putConfig('k', 1);
  await router.close();
  const withFile = await buildRouter(backend, { OMNIOPS_REGISTRY: ':memory:' });
  await withFile.registerTenant(entry('a', POOLED_TARGET), 'ops');
  await withFile.close();
});

test('DEC-36: with PostgreSQL the router is built from the pg package, one pool for tenant data and one for the control plane', async () => {
  const made: string[] = [];
  class FakePool { o: { connectionString: string }; constructor(o: { connectionString: string }) { this.o = o; made.push(o.connectionString); } async query() { return { rows: [], rowCount: 1 }; } }
  const backend: Backend = { kind: 'postgres', url: 'postgres://app', platformUrl: 'postgres://platform' };
  const router = await buildRouter(backend, { VAULT_DB_ACME: 'postgres://acme' }, async () => ({ Pool: FakePool }));
  assert.deepEqual(made, ['postgres://platform'], 'the registry pool is created first; data pools are created when a tenant needs them');
  await router.registerTenant({ tenantId: 'a', tier: 'pooled', databaseTarget: POOLED_TARGET, region: 'eu', partitionKey: 'a', status: 'active', encryptionKeyRef: null }, 'ops')
    .catch(() => undefined);
  assert.ok(made.includes('postgres://app'), 'the pooled reference resolves to DATABASE_URL');
  await assert.rejects(buildRouter(backend, {}, async () => { throw new Error('nope'); }), /"pg" package is not installed/);
});

test('DEC-38: a PostgreSQL reference that is not set up is refused with the variable to set', async () => {
  class FakePool { async query() { return { rows: [] }; } }
  const open = postgresOpener((ref) => (ref === 'vault:db/x' ? 'postgres://x' : undefined), FakePool as unknown as new (o: { connectionString: string }) => SqlClient);
  assert.ok((await open('vault:db/x', {} as never)) instanceof PostgresStorage);
  await assert.rejects(open('vault:db/y', {} as never), /set VAULT_DB_Y/);
});
