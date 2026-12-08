import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PostgresStorage, PostgresTenantRegistry, type SqlClient, type SqlConnection, type SqlResult } from '../src/storage/postgres.ts';
import { TENANT_METHODS } from '../src/storage/types.ts';
import { TENANT_TABLES, type TenantRows } from '../src/storage/tables.ts';
import { loadPg } from '../src/storage/select.ts';
import { runStorageContract } from './storage-contract.ts';
import type { TenantEntry } from '../src/storage/registry.ts';

interface Call { conn: number; text: string; params: unknown[] | undefined }
/** A fake driver that records every statement and answers from a small rule set. `open` counts connections checked out. */
function fake(opts: { pool?: boolean; fail?: RegExp; failRollback?: boolean; answer?: (text: string) => SqlResult | undefined } = {}) {
  const log: Call[] = [];
  let next = 0, open = 0, maxOpen = 0, released = 0;
  const answer = (text: string): SqlResult => {
    const custom = opts.answer?.(text); if (custom) return custom;
    if (/^SELECT/.test(text) && !/set_config/.test(text)) return { rows: [{ json: '{"id":"x","tenantId":"acme"}', key: 'k', user_id: 'u', role: 'auditor' }] };
    return { rows: [], rowCount: 1 };
  };
  const connection = (id: number): SqlConnection => ({
    async query(text, params) {
      log.push({ conn: id, text, params });
      if (opts.fail?.test(text)) throw new Error('boom');
      if (opts.failRollback && text === 'ROLLBACK') throw new Error('rollback failed');
      await Promise.resolve();
      return answer(text);
    },
  });
  const client: SqlClient = opts.pool
    ? { ...connection(0), async connect() { const id = ++next; open++; maxOpen = Math.max(maxOpen, open); return { ...connection(id), release() { open--; released++; } }; } }
    : connection(0);
  return { client, log, stats: () => ({ maxOpen, open, released }) };
}

/** Splits a log into transactions and checks the rule that matters: every statement is inside BEGIN .. COMMIT with the tenant set first. */
function transactions(log: Call[]): Call[][] {
  const out: Call[][] = []; let cur: Call[] | null = null;
  for (const c of log) {
    if (c.text === 'BEGIN') { assert.equal(cur, null, 'a transaction began inside another'); cur = [c]; continue; }
    assert.ok(cur, `statement outside a transaction: ${c.text}`);
    cur.push(c);
    if (c.text === 'COMMIT' || c.text === 'ROLLBACK') { out.push(cur); cur = null; }
  }
  assert.equal(cur, null, 'a transaction was left open');
  return out;
}
function assertTenantContext(log: Call[], tenant: string) {
  for (const tx of transactions(log)) {
    assert.match(tx[1]!.text, /^SELECT set_config\('app\.tenant_id', \$1, true\)$/, 'the tenant is set first, for this transaction only');
    assert.deepEqual(tx[1]!.params, [tenant]);
    for (const c of tx.slice(2, -1)) {
      assert.match(c.text, /tenant_id/, `statement does not name tenant_id: ${c.text}`);
      assert.ok(c.params?.includes(tenant), `statement does not carry the tenant id: ${c.text}`);
    }
  }
}

const rec = (extra: object = {}) => ({ tenantId: 'acme', id: 'x', assetId: 'x', runId: 'x', typeId: 'ty', startedAt: 1_765_000_000_000, to: 'u', createdAt: '2026-12-08T10:00:00.000Z', at: '2026-12-08T10:00:00.000Z', submittedAt: '2026-12-08T10:00:00.000Z', ...extra }) as never;

test('ARC-016, ARC-017: every operation runs inside a transaction that sets app.tenant_id first, and names the tenant in every statement', async () => {
  const f = fake();
  const s = new PostgresStorage(f.client);
  const calls: Record<string, () => Promise<unknown>> = {
    putType: () => s.putType('acme', rec()), getType: () => s.getType('acme', 'x'), listTypes: () => s.listTypes('acme'),
    putRun: () => s.putRun('acme', rec()), listRuns: () => s.listRuns('acme', 'ty'),
    putStale: () => s.putStale('acme', rec()), getStale: () => s.getStale('acme', 'x'), listStale: () => s.listStale('acme'),
    addAudit: () => s.addAudit('acme', rec()), listAudit: () => s.listAudit('acme'),
    addNotification: () => s.addNotification('acme', rec()), updateNotification: () => s.updateNotification('acme', rec()),
    listNotifications: () => s.listNotifications('acme', 'u'), getNotification: () => s.getNotification('acme', 'x'),
    getPrefs: () => s.getPrefs('acme', 'u'), putPrefs: () => s.putPrefs('acme', 'u', {} as never),
    getScorecard: () => s.getScorecard('acme'), putScorecard: () => s.putScorecard('acme', {} as never),
    getMailConfig: () => s.getMailConfig('acme'), putMailConfig: () => s.putMailConfig('acme', {} as never),
    listGrants: () => s.listGrants('acme'), rolesFor: () => s.rolesFor('acme', 'u'), grant: () => s.grant('acme', 'u', 'auditor' as never),
    revoke: () => s.revoke('acme', 'u', 'auditor' as never), transferSuperAdmin: () => s.transferSuperAdmin('acme', 'u'),
    putMcp: () => s.putMcp('acme', rec()), getMcp: () => s.getMcp('acme', 'x'), listMcp: () => s.listMcp('acme'),
    getManaged: () => s.getManaged('acme', 'ty', 'k'), listManaged: () => s.listManaged('acme', 'ty'),
    putManaged: () => s.putManaged('acme', 'ty', 'k', { a: 'b' }), deleteManaged: () => s.deleteManaged('acme', 'ty', 'k'),
    putUpload: () => s.putUpload('acme', rec()), getUpload: () => s.getUpload('acme', 'x'), listUploads: () => s.listUploads('acme'),
    deleteByIdPrefix: () => s.deleteByIdPrefix('acme', 'smp-'), getConfig: () => s.getConfig('acme', 'k'), putConfig: () => s.putConfig('acme', 'k', 1),
    deleteConfig: () => s.deleteConfig('acme', 'k'), listConfigByPrefix: () => s.listConfigByPrefix('acme', 'p'), deleteTenant: () => s.deleteTenant('acme'),
  };
  assert.deepEqual(Object.keys(calls).sort(), [...TENANT_METHODS].sort(), 'this test covers every Storage operation');
  for (const [name, call] of Object.entries(calls)) {
    f.log.length = 0;
    await call();
    assert.ok(f.log.length >= 4, `${name} issued no statement`);
    assertTenantContext(f.log, 'acme');
  }
  f.log.length = 0;
  await s.exportTenant('acme'); assertTenantContext(f.log, 'acme');
  f.log.length = 0;
  await s.importTenant('acme', { types: [{ id: 'x', json: '{}' }] }); assertTenantContext(f.log, 'acme');
});

test('ARC-017: no tenant id means no statement at all, and so does a record of another tenant', async () => {
  const f = fake();
  const s = new PostgresStorage(f.client);
  await assert.rejects(s.listTypes(''), /tenant id is required/);
  await assert.rejects(s.putType('acme', rec({ tenantId: 'globex' })), /cannot be written for tenant/);
  await assert.rejects(s.putRun('acme', rec({ tenantId: 'globex' })), /cannot be written for tenant/);
  assert.equal(f.log.length, 0);
});

test('ARC-016: the statements are the ones the schema expects: upserts, ordering in byte order, JSON read as text, escaped prefixes', async () => {
  const f = fake();
  const s = new PostgresStorage(f.client);
  await s.putType('acme', rec());
  assert.match(f.log[2]!.text, /INSERT INTO types \(tenant_id, id, json\) VALUES \(\$1, \$2, \$3::jsonb\) ON CONFLICT \(tenant_id, id\) DO UPDATE/);
  f.log.length = 0; await s.putRun('acme', rec());
  assert.match(f.log[2]!.text, /^DELETE FROM runs WHERE tenant_id = \$1 AND run_id = \$2/);
  assert.match(f.log[3]!.text, /INSERT INTO runs .*started_ts.*to_timestamp\(\$5::double precision \/ 1000\.0\)/);
  assert.deepEqual(f.log[3]!.params!.slice(3, 5), [1_765_000_000_000, 1_765_000_000_000]);
  f.log.length = 0; await s.listAudit('acme');
  assert.match(f.log[2]!.text, /json::text AS json FROM audit WHERE tenant_id = \$1 ORDER BY at DESC, id COLLATE "C"/);
  f.log.length = 0; await s.listConfigByPrefix('acme', '50%_');
  assert.deepEqual(f.log[2]!.params, ['acme', '50\\%\\_%']);
  assert.match(f.log[2]!.text, /LIKE \$2 ESCAPE '\\'/);
  f.log.length = 0; await s.deleteByIdPrefix('acme', 'smp-');
  const deleted = f.log.slice(2, -1).map((c) => /DELETE FROM (\w+)/.exec(c.text)![1]);
  assert.deepEqual(deleted, ['types', 'runs', 'stale', 'mcp', 'uploads'], 'audit is append-only, so it is not touched');
  f.log.length = 0; await s.deleteTenant('acme');
  assert.deepEqual(f.log.slice(2, -1).map((c) => /DELETE FROM (\w+)/.exec(c.text)![1]), TENANT_TABLES.map((t) => t.name).filter((n) => n !== 'audit'));
  f.log.length = 0; await s.transferSuperAdmin('acme', 'dara');
  assert.equal(f.log.length, 6, 'BEGIN, set tenant, three statements, COMMIT: one transaction');
});

test('ARC-025: what the database answers is turned back into the records the application wrote', async () => {
  const f = fake({ answer: (text) => {
    if (/FROM types WHERE tenant_id = \$1 AND id/.test(text)) return { rows: [] };
    if (/FROM role_grants/.test(text) && /user_id, role/.test(text)) return { rows: [{ user_id: 'dara', role: 'auditor' }] };
    if (/INSERT INTO notifications/.test(text)) return { rows: [], rowCount: 0 };
    if (/^DELETE FROM role_grants/.test(text)) return { rows: [], rowCount: 0 };
    if (/^SELECT key, json::text/.test(text) && /managed/.test(text)) return { rows: [{ key: 'k1', json: '{"a":"b"}' }] };
    if (/^SELECT key, json::text/.test(text)) return { rows: [{ key: 'p:1', json: '7' }] };
    if (/FROM tenant_config WHERE tenant_id = \$1 AND key = \$2/.test(text)) return { rows: [{ json: '"scalar"' }] };
    return undefined;
  } });
  const s = new PostgresStorage(f.client);
  assert.equal(await s.getType('acme', 'none'), null);
  assert.deepEqual(await s.listGrants('acme'), [{ userId: 'dara', role: 'auditor' }]);
  assert.equal(await s.addNotification('acme', rec()), false, 'a replay inserts no row');
  assert.equal(await s.revoke('acme', 'dara', 'auditor' as never), false);
  assert.deepEqual(await s.listManaged('acme', 'ty'), [{ key: 'k1', values: { a: 'b' } }]);
  assert.deepEqual(await s.listConfigByPrefix('acme', 'p:'), [{ key: 'p:1', value: 7 }]);
  assert.equal(await s.getConfig('acme', 'k'), 'scalar', 'a JSON string value survives');
  assert.deepEqual(await s.rolesFor('acme', 'u'), ['auditor']);
  assert.equal(await s.deleteTenant('acme'), 8, 'the nine tables the application may delete from, one of which answered 0 here');
});

test('ARC-018: export reads every table in a fixed shape and import writes every row back, replacing by key', async () => {
  const f = fake({ answer: (text) => {
    const m = /FROM (\w+) WHERE tenant_id = \$1 ORDER BY/.exec(text);
    if (!m) return undefined;
    if (m[1] === 'runs') return { rows: [{ run_id: 'r1', type_id: 'ty', started_at: '1765000000000', json: '{"a":1}' }] };
    if (m[1] === 'audit') return { rows: [{ id: 'e1', at: '2026-12-08T10:00:00.000Z', json: '{}' }] };
    return { rows: [] };
  } });
  const s = new PostgresStorage(f.client);
  const out = await s.exportTenant('acme');
  assert.deepEqual(out['runs'], [{ run_id: 'r1', type_id: 'ty', started_at: 1_765_000_000_000, json: '{"a":1}' }], 'a bigint comes back as a number');
  assert.deepEqual(out['audit'], [{ id: 'e1', at: '2026-12-08T10:00:00.000Z', json: '{}' }]);
  const sel = f.log.map((c) => c.text);
  assert.ok(sel.some((t) => /to_char\(at AT TIME ZONE 'UTC'/.test(t)), 'audit time is read as ISO text');
  assert.ok(sel.some((t) => /started_at::double precision AS started_at/.test(t)));

  const all: TenantRows = {
    types: [{ id: 't', json: '{}' }], runs: [{ run_id: 'r', type_id: 't', started_at: 5, json: '{}' }], stale: [{ asset_id: 'a', json: '{}' }],
    notifications: [{ id: 'n', to_user: 'u', created_at: 'c', json: '{}' }], tenant_config: [{ key: 'k', json: '{}' }], role_grants: [{ user_id: 'u', role: 'r' }],
    mcp: [{ id: 'm', json: '{}' }], uploads: [{ id: 'u', submitted_at: 's', json: '{}' }], managed: [{ type_id: 't', key: 'k', json: '{}' }], audit: [{ id: 'e', at: '2026-12-08T10:00:00.000Z', json: '{}' }],
  };
  f.log.length = 0;
  await s.importTenant('acme', all);
  const stmts = f.log.slice(2, -1).map((c) => c.text);
  assert.equal(stmts.length, TENANT_TABLES.length);
  assert.match(stmts.find((t) => /INTO role_grants/.test(t))!, /ON CONFLICT \(tenant_id, user_id, role\) DO NOTHING/);
  assert.match(stmts.find((t) => /INTO types/.test(t))!, /ON CONFLICT \(tenant_id, id\) DO UPDATE SET json = EXCLUDED\.json/);
  assert.match(stmts.find((t) => /INTO audit/.test(t))!, /\$3::timestamptz.*DO NOTHING/);
  assert.match(stmts.find((t) => /INTO runs/.test(t))!, /started_ts.*DO NOTHING/);
  assert.match(stmts.find((t) => /INTO managed/.test(t))!, /\(tenant_id, type_id, key\) DO UPDATE SET json/);
  f.log.length = 0;
  await s.importTenant('acme', {}); // nothing to write is still one clean transaction
  assert.equal(f.log.length, 3);
});

test('ARC-017: a failed statement rolls the transaction back, releases the connection, and a failed rollback does not hide the cause', async () => {
  const f = fake({ pool: true, fail: /FROM types WHERE tenant_id = \$1 AND id/ });
  const s = new PostgresStorage(f.client);
  await assert.rejects(s.getType('acme', 'x'), /boom/);
  assert.deepEqual(f.log.map((c) => c.text).slice(-2), ['SELECT json::text AS json FROM types WHERE tenant_id = $1 AND id = $2', 'ROLLBACK']);
  assert.equal(f.stats().open, 0, 'the connection went back to the pool');
  const g = fake({ pool: true, fail: /FROM types WHERE tenant_id = \$1 AND id/, failRollback: true });
  await assert.rejects(new PostgresStorage(g.client).getType('acme', 'x'), /boom/);
  assert.equal(g.stats().released, 1);
});

test('ARC-009: with a pool each transaction gets its own connection; with one connection transactions never interleave', async () => {
  const p = fake({ pool: true });
  const sp = new PostgresStorage(p.client);
  await Promise.all([sp.listTypes('acme'), sp.listTypes('globex'), sp.listTypes('acme')]);
  assert.equal(p.stats().released, 3); assert.equal(p.stats().open, 0);
  assert.ok(p.stats().maxOpen >= 2, 'transactions of different requests overlap on different connections');
  for (const conn of new Set(p.log.map((c) => c.conn))) transactions(p.log.filter((c) => c.conn === conn));

  const one = fake();
  const s1 = new PostgresStorage(one.client);
  await Promise.all([s1.listTypes('acme'), s1.listTypes('globex'), s1.putType('acme', rec())]);
  assert.equal(transactions(one.log).length, 3, 'three complete transactions, one after another');
  one.log.length = 0;
  const fails = fake({ fail: /FROM types WHERE tenant_id = \$1 ORDER BY/ });
  const s2 = new PostgresStorage(fails.client);
  const results = await Promise.allSettled([s2.listTypes('acme'), s2.listStale('acme')]);
  assert.deepEqual(results.map((r) => r.status), ['rejected', 'fulfilled'], 'one failure does not block the next transaction');
});

test('ARC-025: closing ends the driver when it can be ended', async () => {
  let ended = 0;
  const f = fake();
  await new PostgresStorage({ ...f.client, async end() { ended++; } } as SqlClient).close();
  assert.equal(ended, 1);
  await new PostgresStorage(f.client).close();
});

const rows = (r: Record<string, unknown>) => ({ rows: [r] });
test('DEC-38: the PostgreSQL tenant registry reads and writes the control-plane table, with every optional field', async () => {
  const f = fake({ answer: (text) => {
    if (/FROM tenant_registry WHERE tenant_id/.test(text)) return rows({ tenant_id: 'acme', display_name: 'Acme', tier: 'dedicated', database_target: 'vault:db/acme', region: 'eu', partition_key: 'acme', status: 'suspended', status_reason: 'unpaid', encryption_key_ref: 'kms:k', move_stage: 'copying', move_target: 'vault:db/x', previous_target: 'vault:db/pooled', key_erase_requested_at: '2026-12-08T10:00:00.000Z', erased_at: '2026-12-08T10:00:00.000Z' });
    if (/FROM tenant_registry ORDER BY/.test(text)) return rows({ tenant_id: 'min', tier: 'pooled', database_target: 'vault:db/pooled', region: 'eu', partition_key: 'min', status: 'active', encryption_key_ref: null });
    if (/FROM platform_audit WHERE tenant_id/.test(text) || /FROM platform_audit ORDER BY/.test(text)) return rows({ tenant_id: 'acme', id: 'a1', at: '2026-12-08T10:00:00.000Z', actor: 'ops', action: 'tenant.register', detail: '{"k":1}' });
    return undefined;
  } });
  const reg = new PostgresTenantRegistry(f.client);
  assert.deepEqual(await reg.get('acme'), { tenantId: 'acme', displayName: 'Acme', tier: 'dedicated', databaseTarget: 'vault:db/acme', region: 'eu', partitionKey: 'acme', status: 'suspended', statusReason: 'unpaid', encryptionKeyRef: 'kms:k', moveStage: 'copying', moveTarget: 'vault:db/x', previousTarget: 'vault:db/pooled', keyEraseRequestedAt: '2026-12-08T10:00:00.000Z', erasedAt: '2026-12-08T10:00:00.000Z' });
  assert.deepEqual(await reg.list(), [{ tenantId: 'min', tier: 'pooled', databaseTarget: 'vault:db/pooled', region: 'eu', partitionKey: 'min', status: 'active', encryptionKeyRef: null }]);
  const full = (await reg.get('acme'))!;
  await reg.put(full);
  const put = f.log.at(-1)!;
  assert.match(put.text, /INSERT INTO tenant_registry .* ON CONFLICT \(tenant_id\) DO UPDATE/s);
  assert.equal(put.params!.length, 14);
  await reg.put({ tenantId: 'min', tier: 'pooled', databaseTarget: 'vault:db/pooled', region: 'eu', partitionKey: 'min', status: 'active', encryptionKeyRef: null });
  assert.deepEqual(f.log.at(-1)!.params!.slice(1, 2).concat(f.log.at(-1)!.params!.slice(9)), [null, null, null, null, null, null]);
  await reg.audit({ tenantId: 'acme', actor: 'ops', action: 'tenant.register', detail: { k: 1 } }, new Date('2026-12-08T10:00:00Z'));
  assert.match(f.log.at(-1)!.text, /INSERT INTO platform_audit/);
  assert.deepEqual((await reg.listAudit('acme'))[0], { tenantId: 'acme', id: 'a1', at: '2026-12-08T10:00:00.000Z', actor: 'ops', action: 'tenant.register', detail: { k: 1 } });
  assert.equal((await reg.listAudit()).length, 1);
  const none = new PostgresTenantRegistry(fake({ answer: () => ({ rows: [] }) }).client);
  assert.equal(await none.get('x'), null);
});

test('DEC-36: the pg package is loaded only when asked for, with a plain message when it is missing', async () => {
  class FakePool { o: { connectionString: string }; constructor(o: { connectionString: string }) { this.o = o; } }
  assert.equal(await loadPg(async () => ({ Pool: FakePool })) as unknown, FakePool);
  assert.equal(await loadPg(async () => ({ default: { Pool: FakePool } })) as unknown, FakePool, 'the CommonJS default export works too');
  await assert.rejects(loadPg(async () => { throw new Error('Cannot find package'); }), /"pg" package is not installed.*unset DATABASE_URL/);
  await assert.rejects(loadPg(async () => ({})), /no Pool class/);
  await assert.rejects(loadPg(async () => undefined), /no Pool class/);
});

// Against a real PostgreSQL 16 server (CI job postgres-adapter): the same contract as SQLite, as the non-owner application role.
const url = process.env['OMNIOPS_TEST_DATABASE_URL'];
if (url) {
  const Pool = await loadPg();
  runStorageContract('PostgreSQL storage', async () => new PostgresStorage(new Pool({ connectionString: url })));
  const platformUrl = process.env['OMNIOPS_TEST_PLATFORM_DATABASE_URL'];
  if (platformUrl) {
    test('PostgreSQL: the tenant registry round-trips through the control-plane table', async () => {
      const pool = new Pool({ connectionString: platformUrl });
      const reg = new PostgresTenantRegistry(pool);
      const id = `reg-${Date.now()}`;
      const e: TenantEntry = { tenantId: id, displayName: 'Registry test', tier: 'dedicated', databaseTarget: 'vault:db/test', region: 'eu-west', partitionKey: id, status: 'active', encryptionKeyRef: 'kms:keys/test' };
      await reg.put(e);
      assert.deepEqual(await reg.get(id), e);
      await reg.put({ ...e, status: 'suspended', statusReason: 'test', moveStage: 'copying', moveTarget: 'vault:db/other', previousTarget: 'vault:db/old', erasedAt: '2026-12-08T10:00:00.000Z' });
      assert.equal((await reg.get(id))!.status, 'suspended');
      assert.ok((await reg.list()).some((x) => x.tenantId === id));
      await reg.audit({ tenantId: id, actor: 'ci', action: 'test', detail: { ok: true } }, new Date('2026-12-08T10:00:00Z'));
      assert.deepEqual((await reg.listAudit(id)).map((a) => [a.action, a.detail]), [['test', { ok: true }]]);
      assert.ok((await reg.listAudit()).length >= 1);
      await (pool as unknown as { end(): Promise<void> }).end();
    });
  }
}
