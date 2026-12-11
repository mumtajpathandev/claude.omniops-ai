import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector, SourceError, type Clock } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

let t = Date.parse('2026-12-07T10:00:00Z');
const clock: Clock = { now: () => t };
const sim = new SimConnector({ clockNow: () => t });
const { router, db } = testDb();
const app = createApp({ router, directory: devDirectory(), clock, sleep: async (ms) => { t += ms; }, connectorFor: () => sim });
let base = '';

before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
after(async () => { await app.idle(); app.server.close(); await db.close(); });

async function call(who: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', ...(who ? { 'x-principal': who } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}
const redis = {
  name: 'Redis cluster', kind: 'asset', family: 'cache', source: 'AWS', scope: 'tag: engine=redis',
  fieldLines: 'node id: Text\nnodes: Number\nversion: Text', frequency: 'Every 15 minutes', expectedCount: 500,
};
const MIN = 60_000;
let typeId = '';

test('unknown principal is rejected', async () => {
  assert.equal((await call(null, 'GET', '/v1/types')).status, 401);
  assert.equal((await call('nobody', 'GET', '/v1/types')).status, 401);
  assert.equal((await call(null, 'GET', '/v1/health')).status, 200);
});

test('ACC-020/021: only an L5 defines types; bad input is rejected with a clear message', async () => {
  const denied = await call('chen', 'POST', '/v1/types', redis);
  assert.equal(denied.status, 403);
  assert.match(denied.body.error.message, /needs L5/);
  assert.equal((await call('elena', 'POST', '/v1/types', { ...redis, fieldLines: 'nodes Number' })).status, 422);
  const unsafe = await call('elena', 'POST', '/v1/types', { ...redis, frequency: 'Every minute' });
  assert.equal(unsafe.status, 422);
  assert.match(unsafe.body.error.message, /fastest safe interval is every 5 minutes/);
  const ok = await call('elena', 'POST', '/v1/types', redis);
  assert.equal(ok.status, 201);
  assert.deepEqual(ok.body.version, { major: 1, minor: 0 });
  typeId = ok.body.id;
  const dup = await call('elena', 'POST', '/v1/types', redis);
  assert.equal(dup.status, 422);
  assert.match(dup.body.error.message, /already exists/);
});

test('ARC-007/ARC-011: another tenant cannot see, change or run a type, even knowing its id', async () => {
  assert.deepEqual((await call('zoe', 'GET', '/v1/types')).body, []);
  assert.equal((await call('zoe', 'GET', `/v1/types/${typeId}`)).status, 404);
  assert.equal((await call('zoe', 'PATCH', `/v1/types/${typeId}/schedule`, { frequency: 'Hourly' })).status, 404);
  assert.equal((await call('zoe', 'POST', `/v1/types/${typeId}/runs`, { mode: 'full', reason: 'x' })).status, 404);
  assert.equal((await call('zoe', 'GET', `/v1/types/${typeId}/runs`)).status, 404);
  // The same name is fine in another tenant.
  assert.equal((await call('zoe', 'POST', '/v1/types', redis)).status, 201);
  assert.equal((await call('elena', 'GET', '/v1/types')).body.length, 1);
});

test('DAT-015: schedule changes are checked and audited', async () => {
  const bad = await call('elena', 'PATCH', `/v1/types/${typeId}/schedule`, { frequency: 'Every minute' });
  assert.equal(bad.status, 422);
  const big = await call('elena', 'PATCH', `/v1/types/${typeId}/schedule`, { frequency: 'Every 30 minutes', expectedCount: 100000 });
  assert.equal(big.status, 422);
  const ok = await call('elena', 'PATCH', `/v1/types/${typeId}/schedule`, { frequency: 'Hourly', mode: 'realtime' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.schedule.mode, 'realtime');
  assert.equal((await call('dara', 'PATCH', `/v1/types/${typeId}/schedule`, { frequency: 'Hourly' })).status, 403, 'L4 edits schedules of agents, not type definitions');
});

test('DAT-017/018/019: schema changes are classed; breaking needs confirmation; removed fields are kept as deprecated', async () => {
  const compat = await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { fieldLines: 'node id: Text\nnodes: Number\nversion: Text\nregion: Text' });
  assert.equal(compat.status, 200);
  assert.deepEqual(compat.body.definition.version, { major: 1, minor: 1 });
  const preview = await call('elena', 'POST', `/v1/types/${typeId}/schema-preview`, { fieldLines: 'node id: Text\nversion: Text\nregion: Text', dependents: [{ kind: 'dashboard', id: 'd1', fieldIds: ['fld-nodes'] }] });
  assert.equal(preview.body.diff.class, 'breaking');
  assert.deepEqual(preview.body.affected.map((a: any) => a.id), ['d1']);
  const refused = await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { fieldLines: 'node id: Text\nversion: Text\nregion: Text' });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'BREAKING_NEEDS_CONFIRMATION');
  const done = await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { fieldLines: 'node id: Text\nversion: Text\nregion: Text', confirmBreaking: true });
  assert.deepEqual(done.body.definition.version, { major: 2, minor: 0 });
  const nodes = done.body.definition.fields.find((f: any) => f.id === 'fld-nodes');
  assert.equal(nodes.deprecated, true);
});

test('JOB-012/017/018: first run is full, next incremental; manual rerun needs the permission and a reason', async () => {
  for (let i = 0; i < 4; i++) sim.put({ id: `redis-${i}`, updatedAt: t - (10 - i) * MIN, data: { nodes: 3 } });
  const first = await call('gita', 'POST', `/v1/types/${typeId}/runs`, {});
  assert.equal(first.status, 201);
  assert.equal(first.body.mode, 'full'); assert.equal(first.body.created, 4);
  t += 10 * MIN;
  const second = await call('gita', 'POST', `/v1/types/${typeId}/runs`, {});
  assert.equal(second.body.mode, 'incremental');
  assert.equal((await call('chen', 'POST', `/v1/types/${typeId}/runs`, { mode: 'full', reason: 'x' })).status, 403);
  assert.equal((await call('gita', 'POST', `/v1/types/${typeId}/runs`, { mode: 'full' })).status, 422);
  const manual = await call('gita', 'POST', `/v1/types/${typeId}/runs`, { mode: 'full', reason: 'Console shows 5 clusters' });
  assert.equal(manual.body.trigger, 'manual'); assert.equal(manual.body.reason, 'Console shows 5 clusters');
  assert.equal((await call('elena', 'GET', `/v1/types/${typeId}/runs`)).body.length, 3);
});

test('GOV and DAT-022: stale approval follows the rules, and a changed asset invalidates a pending request', async () => {
  const id = 'redis-1';
  assert.equal((await call('ben', 'POST', `/v1/stale/${id}/initiate`, { reason: 'idle' })).status, 403, 'L2 cannot initiate');
  assert.equal((await call('chen', 'POST', `/v1/stale/${id}/initiate`, { reason: '' })).status, 409);
  const init = await call('chen', 'POST', `/v1/stale/${id}/initiate`, { reason: 'No traffic for 90 days' });
  assert.equal(init.status, 200); assert.equal(init.body.state, 'PENDING_L5_APPROVAL');
  assert.equal((await call('chen', 'POST', `/v1/stale/${id}/approve`, {})).status, 403, 'L3 cannot approve');
  // The asset changes at the source and a rerun collects it.
  sim.put({ id, updatedAt: t - MIN, data: { nodes: 9 } });
  await call('gita', 'POST', `/v1/types/${typeId}/runs`, { mode: 'full', reason: 'asset changed' });
  const list = (await call('elena', 'GET', '/v1/stale')).body.find((s: any) => s.assetId === id);
  assert.equal(list.state, 'CANDIDATE', 'pending request invalidated by changed evidence');
  assert.equal((await call('elena', 'POST', `/v1/stale/${id}/approve`, {})).status, 409);
  // Start again; a different L5 approves; the initiator cannot.
  await call('chen', 'POST', `/v1/stale/${id}/initiate`, { reason: 'Re-checked after the change' });
  assert.equal((await call('elena', 'POST', `/v1/stale/${id}/approve`, {})).body.state, 'APPROVED_STALE');
});

test('GOV-003/004: an L5 initiator needs a different L5 to approve', async () => {
  const id = 'redis-2';
  const init = await call('elena', 'POST', `/v1/stale/${id}/initiate`, { reason: 'Unused' });
  assert.equal(init.body.state, 'PENDING_L5_APPROVAL');
  const self = await call('elena', 'POST', `/v1/stale/${id}/approve`, {});
  assert.equal(self.status, 403); assert.equal(self.body.error.code, 'SELF_APPROVAL');
  assert.equal((await call('farid', 'POST', `/v1/stale/${id}/approve`, {})).body.state, 'APPROVED_STALE');
  // Another tenant's L5 cannot touch it.
  assert.equal((await call('zoe', 'POST', `/v1/stale/${id}/approve`, {})).status, 404);
});

test('JOB-029: three consecutive failed runs are recorded as a persistent failure in the audit log', async () => {
  const s = new SimConnector({ clockNow: () => t });
  const local = createApp({ router, directory: devDirectory(), clock, sleep: async (ms) => { t += ms; }, connectorFor: () => s });
  await new Promise<void>((r) => local.server.listen(0, () => r()));
  const a = local.server.address();
  const b2 = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const post = async (path: string, body: unknown) => (await fetch(b2 + path, { method: 'POST', headers: { 'x-principal': 'gita', 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
  for (let i = 1; i <= 30; i++) s.script.set(i, new SourceError('access', '401'));
  for (let i = 0; i < 3; i++) await post(`/v1/types/${typeId}/runs`, {});
  local.server.close();
  const log = (await call('omar', 'GET', '/v1/audit')).body as any[];
  assert.ok(log.some((e) => e.action === 'run.persistent-failure'));
});

test('SEC-006: audit is readable only by the Auditor role, and only within the tenant', async () => {
  assert.equal((await call('elena', 'GET', '/v1/audit')).status, 403);
  const log = (await call('omar', 'GET', '/v1/audit')).body as any[];
  assert.ok(log.length > 5);
  assert.ok(log.every((e) => e.tenantId === 'acme'));
  assert.ok(log.some((e) => e.action === 'type.define'));
  assert.ok(log.some((e) => e.action === 'stale.approve'));
  assert.equal((await call('zoe', 'GET', '/v1/audit')).status, 403, 'zoe is not an auditor');
});
