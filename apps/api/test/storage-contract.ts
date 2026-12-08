import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Storage } from '../src/storage/types.ts';
import { summarize } from '../src/storage/tables.ts';

/**
 * The Storage contract (ARC-025): the same tests run against every implementation. SQLite runs them in this repository
 * (storage-sqlite.test.ts); the PostgreSQL adapter runs them in CI against a real server (storage-postgres.test.ts, set
 * OMNIOPS_TEST_DATABASE_URL). Tenant ids carry a random suffix so a rerun against a persistent database never collides.
 */
export function runStorageContract(label: string, make: () => Promise<Storage>): void {
  const run = randomUUID().slice(0, 8);
  const A = `ct-a-${run}`, B = `ct-b-${run}`;
  let storage: Storage | undefined;
  const db = async (): Promise<Storage> => (storage ??= await make());
  after(async () => { await storage?.close(); });
  const t = (name: string, fn: (s: Storage) => Promise<void>) => test(`${label}: ${name}`, async () => fn(await db()));

  const type = (tenantId: string, id: string) => ({ tenantId, id, name: id, fields: [] }) as any;
  const run_ = (tenantId: string, runId: string, typeId: string, startedAt: number) => ({ tenantId, runId, typeId, startedAt }) as any;
  const audit = (tenantId: string, id: string, at: string) => ({ tenantId, id, at, actor: 'dara', action: 'x', target: 'y', detail: '' }) as any;
  const note = (tenantId: string, id: string, to: string, createdAt: string) => ({ tenantId, id, to, createdAt, status: 'queued' }) as any;

  t('ARC-007: types are kept per tenant, listed in id order, and replaced by id', async (s) => {
    await s.putType(A, type(A, 'b')); await s.putType(A, type(A, 'a')); await s.putType(B, type(B, 'a'));
    assert.deepEqual((await s.listTypes(A)).map((x) => x.id), ['a', 'b']);
    assert.equal((await s.getType(A, 'a'))?.tenantId, A);
    assert.equal(await s.getType(A, 'zzz'), null);
    await s.putType(A, { ...type(A, 'a'), name: 'renamed' } as never);
    assert.equal(((await s.getType(A, 'a')) as unknown as { name: string }).name, 'renamed');
    assert.equal((await s.listTypes(A)).length, 2);
    assert.deepEqual((await s.listTypes(B)).map((x) => x.id), ['a']);
  });

  t('ARC-007: a record that names another tenant is refused and nothing is stored', async (s) => {
    for (const w of [
      () => s.putType(A, type(B, 'x')), () => s.putRun(A, run_(B, 'r', 'a', 1)), () => s.putStale(A, { tenantId: B, assetId: 'a' } as never),
      () => s.addAudit(A, audit(B, 'e', '2026-12-08T00:00:00.000Z')), () => s.addNotification(A, note(B, 'n', 'u', '2026-12-08T00:00:00.000Z')),
      () => s.updateNotification(A, note(B, 'n', 'u', '2026-12-08T00:00:00.000Z')), () => s.putMcp(A, { tenantId: B, id: 'm' } as never),
      () => s.putUpload(A, { tenantId: B, id: 'u', submittedAt: '2026-12-08T00:00:00.000Z' } as never),
    ]) await assert.rejects(w(), /cannot be written for tenant/);
    assert.equal((await s.listTypes(A)).some((x) => x.id === 'x'), false);
  });

  t('ARC-025: runs of a type come newest first, per tenant', async (s) => {
    await s.putRun(A, run_(A, 'r1', 'a', 1_765_000_000_000)); await s.putRun(A, run_(A, 'r2', 'a', 1_765_000_500_000)); await s.putRun(A, run_(A, 'r3', 'b', 1_765_000_900_000));
    await s.putRun(A, { ...run_(A, 'r1', 'a', 1_765_000_000_000), extra: 1 } as never); // replaced by run id
    await s.putRun(B, run_(B, 'r1', 'a', 1_765_000_100_000));
    assert.deepEqual((await s.listRuns(A, 'a')).map((r) => r.runId), ['r2', 'r1']);
    assert.deepEqual((await s.listRuns(B, 'a')).map((r) => r.runId), ['r1']);
    assert.deepEqual(await s.listRuns(A, 'none'), []);
  });

  t('stale records are stored by asset', async (s) => {
    await s.putStale(A, { tenantId: A, assetId: 'z', state: 'CANDIDATE' } as never); await s.putStale(A, { tenantId: A, assetId: 'y', state: 'CANDIDATE' } as never);
    await s.putStale(A, { tenantId: A, assetId: 'z', state: 'CONFIRMED' } as never);
    assert.deepEqual((await s.listStale(A)).map((x) => x.assetId), ['y', 'z']);
    assert.equal((await s.getStale(A, 'z'))?.state, 'CONFIRMED');
    assert.equal(await s.getStale(B, 'z'), null);
  });

  t('audit lists newest first, ties by id, and never mixes tenants', async (s) => {
    await s.addAudit(A, audit(A, 'e1', '2026-12-08T10:00:00.000Z')); await s.addAudit(A, audit(A, 'e3', '2026-12-08T12:00:00.000Z'));
    await s.addAudit(A, audit(A, 'e2b', '2026-12-08T11:00:00.000Z')); await s.addAudit(A, audit(A, 'e2a', '2026-12-08T11:00:00.000Z'));
    await s.addAudit(B, audit(B, 'e1', '2026-12-08T10:00:00.000Z'));
    assert.deepEqual((await s.listAudit(A)).map((e) => e.id), ['e3', 'e2a', 'e2b', 'e1']);
    assert.equal((await s.listAudit(B)).length, 1);
  });

  t('NTF: a notification is added once, can be updated, and lists newest first for its person', async (s) => {
    assert.equal(await s.addNotification(A, note(A, 'n1', 'dara', '2026-12-08T10:00:00.000Z')), true);
    assert.equal(await s.addNotification(A, note(A, 'n1', 'dara', '2026-12-08T10:00:00.000Z')), false, 'a replay is not added twice');
    await s.addNotification(A, note(A, 'n2', 'dara', '2026-12-08T11:00:00.000Z')); await s.addNotification(A, note(A, 'n3', 'chen', '2026-12-08T12:00:00.000Z'));
    await s.updateNotification(A, { ...note(A, 'n1', 'dara', '2026-12-08T10:00:00.000Z'), status: 'sent' } as never);
    assert.deepEqual((await s.listNotifications(A, 'dara')).map((n) => n.id), ['n2', 'n1']);
    assert.equal((await s.getNotification(A, 'n1'))?.status, 'sent');
    assert.equal(await s.getNotification(B, 'n1'), null);
  });

  t('settings: prefs, scorecard, mail and free keys are kept per tenant, with prefix listing that treats % and _ as plain text', async (s) => {
    assert.equal(await s.getPrefs(A, 'dara'), null);
    await s.putPrefs(A, 'dara', { digest: 'daily' } as never); assert.deepEqual(await s.getPrefs(A, 'dara'), { digest: 'daily' });
    assert.equal(await s.getScorecard(A), null);
    await s.putScorecard(A, { spend: 1, saving: 2, tiers: [], overdue: [] } as never); assert.equal((await s.getScorecard(A))?.spend, 1);
    assert.equal(await s.getMailConfig(A), null);
    await s.putMailConfig(A, { provider: 'resend' } as never); assert.deepEqual(await s.getMailConfig(A), { provider: 'resend' });
    await s.putConfig(A, 'scalar', 'text'); await s.putConfig(A, 'num', 7); await s.putConfig(A, 'list', [1, 2]);
    assert.equal(await s.getConfig(A, 'scalar'), 'text'); assert.equal(await s.getConfig(A, 'num'), 7); assert.deepEqual(await s.getConfig(A, 'list'), [1, 2]);
    await s.putConfig(A, 'sync:b', { n: 2 }); await s.putConfig(A, 'sync:a', { n: 1 }); await s.putConfig(A, 'syncXc', { n: 3 }); await s.putConfig(A, '50%_off', 1); await s.putConfig(A, '50xyoff', 2);
    assert.deepEqual((await s.listConfigByPrefix(A, 'sync:')).map((r) => r.key), ['sync:a', 'sync:b']);
    assert.deepEqual((await s.listConfigByPrefix(A, '50%_')).map((r) => r.key), ['50%_off']);
    assert.deepEqual(await s.listConfigByPrefix(B, 'sync:'), []);
    await s.deleteConfig(A, 'sync:a'); assert.equal(await s.getConfig(A, 'sync:a'), null);
  });

  t('ROL-012: roles are granted once, revoked once, and the super administrator moves in one step', async (s) => {
    await s.grant(A, 'dara', 'tenant-admin' as never); await s.grant(A, 'dara', 'tenant-admin' as never); await s.grant(A, 'dara', 'auditor' as never); await s.grant(A, 'elena', 'tenant-super-admin' as never);
    assert.deepEqual(await s.rolesFor(A, 'dara'), ['auditor', 'tenant-admin']);
    assert.deepEqual((await s.listGrants(A)).map((g) => `${g.userId}:${g.role}`), ['dara:auditor', 'dara:tenant-admin', 'elena:tenant-super-admin']);
    assert.equal(await s.revoke(A, 'dara', 'auditor' as never), true); assert.equal(await s.revoke(A, 'dara', 'auditor' as never), false);
    await s.transferSuperAdmin(A, 'dara');
    assert.deepEqual((await s.listGrants(A)).map((g) => `${g.userId}:${g.role}`), ['elena:tenant-admin', 'dara:tenant-super-admin']);
    assert.deepEqual(await s.rolesFor(B, 'dara'), []);
  });

  t('MCP entries, managed values and uploads are kept per tenant', async (s) => {
    await s.putMcp(A, { tenantId: A, id: 'm2' } as never); await s.putMcp(A, { tenantId: A, id: 'm1' } as never);
    assert.deepEqual((await s.listMcp(A)).map((m) => m.id), ['m1', 'm2']); assert.equal((await s.getMcp(A, 'm1'))?.id, 'm1'); assert.equal(await s.getMcp(B, 'm1'), null);
    await s.putManaged(A, 'ty', 'k2', { owner: 'dara' }); await s.putManaged(A, 'ty', 'k1', { owner: 'chen' }); await s.putManaged(A, 'ty', 'k1', { owner: 'farid' });
    assert.deepEqual(await s.getManaged(A, 'ty', 'k1'), { owner: 'farid' });
    assert.deepEqual((await s.listManaged(A, 'ty')).map((m) => m.key), ['k1', 'k2']);
    await s.deleteManaged(A, 'ty', 'k1'); assert.equal(await s.getManaged(A, 'ty', 'k1'), null); assert.deepEqual(await s.listManaged(B, 'ty'), []);
    const up = (id: string, at: string) => ({ tenantId: A, id, submittedAt: at, status: 'pending' }) as any;
    await s.putUpload(A, up('u1', '2026-12-08T10:00:00.000Z')); await s.putUpload(A, up('u2', '2026-12-08T11:00:00.000Z'));
    await s.putUpload(A, { ...up('u1', '2026-12-08T10:00:00.000Z'), status: 'approved' } as never);
    assert.deepEqual((await s.listUploads(A)).map((u) => u.id), ['u2', 'u1']); assert.equal((await s.getUpload(A, 'u1'))?.status, 'approved'); assert.equal(await s.getUpload(B, 'u1'), null);
  });

  t('SMP-006: deleting by id prefix touches only that tenant', async (s) => {
    await s.putType(B, type(B, 'smp-1')); await s.putType(A, type(A, 'smp-1')); await s.putType(A, type(A, 'smp-2')); await s.putType(A, type(A, 'keep'));
    await s.putRun(A, run_(A, 'smp-r', 'keep', 1_765_000_000_000)); await s.addAudit(A, audit(A, 'smp-e', '2026-12-08T09:00:00.000Z'));
    const n = await s.deleteByIdPrefix(A, 'smp-');
    assert.ok(n >= 3);
    assert.deepEqual((await s.listTypes(A)).map((x) => x.id).filter((i) => i.startsWith('smp-')), []);
    assert.ok(await s.getType(A, 'keep')); assert.ok(await s.getType(B, 'smp-1'), "another tenant's sample rows stay");
    assert.equal((await s.listAudit(A)).some((e) => e.id === 'smp-e'), s.auditAppendOnly, 'audit rows are removed only where audit may be purged');
  });

  t('ARC-018: a tenant can be exported, emptied and imported back with identical rows and checksums', async (s) => {
    const before = await s.exportTenant(A);
    const sum = summarize(before);
    assert.ok(sum['types']!.count >= 2 && sum['audit']!.count >= 4 && sum['tenant_config']!.count >= 5);
    await s.deleteTenant(A);
    await s.importTenant(A, before);
    assert.deepEqual(summarize(await s.exportTenant(A)), sum);
    await s.importTenant(A, before); // importing the same rows again is harmless
    assert.deepEqual(summarize(await s.exportTenant(A)), sum);
    assert.deepEqual((await s.listTypes(B)).map((x) => x.id), ['a', 'smp-1'], 'the other tenant was not touched');
  });

  t('ARC-011: deleting a tenant removes its rows and no one else\'s', async (s) => {
    const bBefore = summarize(await s.exportTenant(B));
    const n = await s.deleteTenant(A);
    assert.ok(n > 0);
    const after = await s.exportTenant(A);
    for (const [table, rows] of Object.entries(after)) if (!(table === 'audit' && s.auditAppendOnly)) assert.equal(rows.length, 0, `${table} should be empty`);
    assert.deepEqual(summarize(await s.exportTenant(B)), bBefore);
    assert.equal(await s.deleteTenant(`ct-none-${run}`), 0);
  });
}
