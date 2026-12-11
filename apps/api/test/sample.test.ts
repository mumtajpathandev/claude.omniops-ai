import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSample, unloadSample, SAMPLE_TENANT } from '../src/sample.ts';
import type { TenantStorage } from '../src/storage/types.ts';
import { ensureRegistered } from '../src/tenancy.ts';
import { testDb } from './helpers.ts';

const count = async (s: TenantStorage) => (await s.listTypes()).length + (await s.listStale()).length + (await s.listAudit()).length;

test('sample data: load is repeatable, unload removes only sample rows', async () => {
  const { router, db } = testDb();
  await ensureRegistered(router, SAMPLE_TENANT);
  const s = await router.forTenant(SAMPLE_TENANT);
  assert.equal(await count(s), 0, 'a new store is clean');
  const first = await loadSample(s, Date.parse('2026-12-07T10:00:00Z'));
  assert.ok(first.rows > 0);
  const afterFirst = await count(s);
  const second = await loadSample(s, Date.parse('2026-12-07T11:00:00Z'));
  assert.equal(second.rows, first.rows);
  assert.equal(await count(s), afterFirst, 'loading again overwrites instead of adding');
  const t = (await s.listTypes())[0]!;
  assert.equal((await s.listRuns(t.id)).length, 3);
  assert.ok((await s.listRuns('sample-kafka')).some((r) => r.state === 'FAILED'));

  await s.putType({ ...t, id: 'ty-mine', name: 'Mine' });
  await s.putStale({ tenantId: SAMPLE_TENANT, assetId: 'my-asset', state: 'CANDIDATE' });
  assert.equal((await unloadSample(s)).rows, first.rows);
  assert.deepEqual((await s.listTypes()).map((x) => x.id), ['ty-mine']);
  assert.equal((await s.listStale()).length, 1);
  assert.equal((await unloadSample(s)).rows, 0, 'unloading twice is harmless');
  await db.close();
});
