import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector, SourceError, type Clock, type Connector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

let t = Date.parse('2026-12-07T10:00:00Z');
const clock: Clock = { now: () => t };
const sim = new SimConnector({ clockNow: () => t });
let broken = false;
const { router, db } = testDb();
const app = createApp({
  router, directory: devDirectory(), clock, sleep: async (ms) => { t += ms; },
  connectorFor: (): Connector => { if (broken) throw new Error('connector exploded'); return sim; },
});
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
after(async () => { await app.idle(); app.server.close(); await db.close(); });

async function raw(url: string, who: string | null, method: string, body?: string) {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(who ? { 'x-principal': who } : {}) }, ...(body === undefined ? {} : { body }) });
  return { status: res.status, body: await res.json() };
}
const call = (who: string | null, method: string, path: string, body?: unknown) => raw(base + path, who, method, body === undefined ? undefined : JSON.stringify(body));
const MIN = 60_000;
let typeId = '', dataId = '';

test('defaults: a minimal definition is filled in; empty and invalid bodies are rejected', async () => {
  assert.equal((await call('elena', 'POST', '/v1/types', {})).status, 422);
  assert.equal((await call('elena', 'POST', '/v1/types', { name: ' ', source: 'AWS', fieldLines: 'a: Text' })).status, 422);
  const ok = await call('elena', 'POST', '/v1/types', { name: 'Minimal', source: 'AWS', fieldLines: 'a: Text' });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.family, 'custom'); assert.equal(ok.body.schedule.frequency, 'Hourly'); assert.equal(ok.body.schedule.mode, 'balanced');
  assert.equal(ok.body.retry.attempts, 3); assert.equal(ok.body.retentionDays, 90); assert.equal(ok.body.staleEligible, true);
  typeId = ok.body.id;
  const noStale = await call('elena', 'POST', '/v1/types', { name: 'No stale', source: 'AWS', fieldLines: 'a: Text', staleEligible: false });
  assert.equal(noStale.body.staleEligible, false);
});

test('data types: must say what they describe; the link is stored and stale eligibility is omitted', async () => {
  const body = { name: 'Slow log', kind: 'data', family: 'logs', source: 'Splunk', fieldLines: 'ts: Time\nmsg: Text', frequency: 'Every 5 minutes' };
  const bad = await call('elena', 'POST', '/v1/types', body);
  assert.equal(bad.status, 422); assert.match(bad.body.error.message, /which assets/);
  const ok = await call('elena', 'POST', '/v1/types', { ...body, describes: 'Minimal' });
  assert.equal(ok.status, 201); assert.equal(ok.body.describes, 'Minimal'); assert.equal('staleEligible' in ok.body, false);
  dataId = ok.body.id;
});

test('schema: fields array, scope change, and the three ways to send a bad change', async () => {
  const cur = (await call('elena', 'GET', `/v1/types/${typeId}`)).body;
  const withArr = await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { fields: [...cur.fields, { id: 'fld-b', name: 'b', type: 'Number' }], scope: 'tag: x' });
  assert.equal(withArr.status, 200); assert.equal(withArr.body.definition.scope, 'tag: x');
  assert.deepEqual(withArr.body.definition.version, { major: 1, minor: 1 }, 'a scope change needs review and counts as a minor version');
  assert.equal((await call('elena', 'PUT', `/v1/types/${typeId}/schema`, {})).status, 422);
  assert.equal((await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { fieldLines: 'nope' })).status, 422);
  assert.equal((await call('elena', 'POST', `/v1/types/${typeId}/schema-preview`, { fieldLines: 'nope' })).status, 422);
  const dup = await call('elena', 'PUT', `/v1/types/${typeId}/schema`, { confirmBreaking: true, fields: [{ id: 'fld-a', name: 'a', type: 'Text' }, { id: 'fld-a', name: 'a2', type: 'Text' }] });
  assert.equal(dup.status, 422); assert.equal(dup.body.error.code, 'INVALID_TYPE');
  const prev = await call('elena', 'POST', `/v1/types/${typeId}/schema-preview`, { fieldLines: 'a: Text' });
  assert.equal(prev.status, 200); assert.deepEqual(prev.body.affected, []);
});

test('schedule: mode and expected count are applied; unknown paths are not found', async () => {
  const r = await call('elena', 'PATCH', `/v1/types/${typeId}/schedule`, { mode: 'scheduled', expectedCount: 50 });
  assert.equal(r.status, 200); assert.equal(r.body.schedule.mode, 'scheduled'); assert.equal(r.body.schedule.expectedCount, 50);
  assert.equal((await call('elena', 'PATCH', `/v1/types/${typeId}/schedule`, {})).status, 200, 'an empty patch changes nothing');
  assert.equal((await call('elena', 'GET', `/v1/types/${typeId}/unknown`)).status, 404);
  assert.equal((await call('elena', 'PUT', '/v1/types', {})).status, 404);
});

test('runs: non-administrators are denied; scope and fromMs are honoured', async () => {
  sim.put({ id: 'x1', updatedAt: t - 3 * MIN, data: { a: 1 } });
  assert.equal((await call('elena', 'POST', `/v1/types/${typeId}/runs`, {})).status, 403);
  const first = await call('gita', 'POST', `/v1/types/${typeId}/runs`, { scope: 'eu' });
  assert.equal(first.body.scope, 'eu'); assert.equal(first.body.mode, 'full');
  const from = await call('gita', 'POST', `/v1/types/${typeId}/runs`, { scope: 'eu', mode: 'from', fromMs: t - 10 * MIN, reason: 'check the last ten minutes' });
  assert.equal(from.body.readFrom, t - 10 * MIN); assert.equal(from.body.trigger, 'manual');
});

test('stale operations: every operation, wrong states and unknown assets', async () => {
  assert.equal((await call('chen', 'POST', '/v1/stale/ghost/initiate', { reason: 'x' })).status, 404, 'no collected evidence');
  assert.equal((await call('chen', 'POST', '/v1/stale/ghost/approve', {})).status, 404, 'no stale record');
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/frobnicate', {})).status, 404);
  assert.equal((await call('chen', 'POST', '/v1/stale', {})).status, 404);
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/initiate', { reason: 'idle' })).body.state, 'PENDING_L5_APPROVAL');
  assert.equal((await call('ben', 'POST', '/v1/stale/x1/withdraw', {})).status, 403, 'only the initiator');
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/withdraw', {})).body.state, 'CANDIDATE');
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/initiate', { reason: 'idle again' })).body.state, 'PENDING_L5_APPROVAL');
  assert.equal((await call('elena', 'POST', '/v1/stale/x1/reject', { reason: 'month-end job' })).body.state, 'CANDIDATE');
  assert.equal((await call('ben', 'POST', '/v1/stale/x1/protect', { reason: 'x' })).status, 403);
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/protect', { reason: 'DR drill' })).body.state, 'PROTECTED_NOT_STALE');
  assert.equal((await call('chen', 'POST', '/v1/stale/x1/unlock', { reason: 'done' })).status, 403);
  assert.equal((await call('elena', 'POST', '/v1/stale/x1/unlock', { reason: 'drill finished' })).body.state, 'UNASSESSED');
  assert.equal((await call('elena', 'POST', '/v1/stale/x1/revoke', { reason: 'x' })).status, 409, 'nothing approved to revoke');
  await call('chen', 'POST', '/v1/stale/x1/initiate', { reason: 'unused' });
  assert.equal((await call('farid', 'POST', '/v1/stale/x1/approve', {})).body.state, 'APPROVED_STALE');
  assert.equal((await call('elena', 'POST', '/v1/stale/x1/revoke', { reason: 'owner objected' })).body.state, 'CANDIDATE');
  assert.equal((await call('elena', 'GET', '/v1/stale')).body.length, 1);
});

test('routing and errors: unknown paths, bad JSON, wrong methods, internal errors', async () => {
  // A GET outside /v1 is a page of the front end (static hosting, see static.test.ts); only other methods are unknown there.
  assert.equal((await call('elena', 'POST', '/other')).status, 404);
  assert.equal((await call('elena', 'POST', '/')).status, 404);
  assert.equal((await call('elena', 'GET', '/v1/nothing')).status, 404);
  assert.equal((await call('elena', 'GET', '/v1/types/')).status, 200, 'trailing slash is ignored');
  assert.equal((await call('omar', 'POST', '/v1/audit', {})).status, 404);
  const bad = await raw(base + '/v1/types', 'elena', 'POST', '{not json');
  assert.equal(bad.status, 400); assert.equal(bad.body.error.code, 'BAD_JSON');
  broken = true;
  const boom = await call('gita', 'POST', `/v1/types/${dataId}/runs`, {});
  broken = false;
  assert.equal(boom.status, 500); assert.equal(boom.body.error.code, 'INTERNAL');
});

test('defaults: the real clock and the real sleep are used when none are injected', async () => {
  const { router: realRouter, db: realDb } = testDb();
  const conn = new SimConnector();
  conn.put({ id: 'r1', updatedAt: Date.now() - 1000, data: { a: 1 } });
  conn.script.set(1, new SourceError('rate-limit', '429', 5));
  const real = createApp({ router: realRouter, directory: devDirectory(), connectorFor: () => conn });
  await new Promise<void>((r) => real.server.listen(0, () => r()));
  const a = real.server.address();
  const b = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const created = await raw(b + '/v1/types', 'elena', 'POST', JSON.stringify({ name: 'Real', source: 'AWS', fieldLines: 'a: Text' }));
  const run = await raw(`${b}/v1/types/${created.body.id}/runs`, 'gita', 'POST', '{}');
  real.server.close(); await realDb.close();
  assert.equal(run.status, 201); assert.equal(run.body.created, 1); assert.equal(run.body.rateLimitResponses, 1);
  assert.ok(run.body.startedAt > Date.parse('2026-12-07T00:00:00Z'));
});
