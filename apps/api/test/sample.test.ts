import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSample, unloadSample, SAMPLE_TENANT } from '../src/sample.ts';
import { Store } from '../src/store.ts';

const count = (s: Store) => s.listTypes(SAMPLE_TENANT).length + s.listStale(SAMPLE_TENANT).length + s.listAudit(SAMPLE_TENANT).length;

test('sample data: load is repeatable, unload removes only sample rows', () => {
  const s = new Store();
  assert.equal(count(s), 0, 'a new store is clean');
  const first = loadSample(s, Date.parse('2026-12-07T10:00:00Z'));
  assert.ok(first.rows > 0);
  const afterFirst = count(s);
  const second = loadSample(s, Date.parse('2026-12-07T11:00:00Z'));
  assert.equal(second.rows, first.rows);
  assert.equal(count(s), afterFirst, 'loading again overwrites instead of adding');
  const t = s.listTypes(SAMPLE_TENANT)[0]!;
  assert.equal(s.listRuns(SAMPLE_TENANT, t.id).length, 3);
  assert.ok(s.listRuns(SAMPLE_TENANT, 'sample-kafka').some((r) => r.state === 'FAILED'));

  s.putType({ ...t, id: 'ty-mine', name: 'Mine' });
  s.putStale({ tenantId: SAMPLE_TENANT, assetId: 'my-asset', state: 'CANDIDATE' });
  assert.equal(unloadSample(s).rows, first.rows);
  assert.deepEqual(s.listTypes(SAMPLE_TENANT).map((x) => x.id), ['ty-mine']);
  assert.equal(s.listStale(SAMPLE_TENANT).length, 1);
  assert.equal(unloadSample(s).rows, 0, 'unloading twice is harmless');
  s.close();
});
