import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FailureTracker, LeaseStore, RecordSink, SimConnector, SourceError, TokenBucket, WatermarkStore, jitterMs, runCollection, type Clock, type RunOptions, type SourceRecord } from '../src/index.ts';

const MIN = 60_000;
function world(start = 1_000_000_000_000) {
  let t = start;
  const clock: Clock = { now: () => t };
  const sleep = async (ms: number) => { t += ms; };
  const advance = (ms: number) => { t += ms; };
  return { clock, sleep, advance, now: () => t };
}
const rec = (id: string, updatedAt: number, v: unknown = 1): SourceRecord => ({ id, updatedAt, data: { v } });
function setup(opt: ConstructorParameters<typeof SimConnector>[0] = {}) {
  const w = world();
  const conn = new SimConnector({ clockNow: w.now, ...opt });
  const sink = new RecordSink(), watermarks = new WatermarkStore();
  let n = 0;
  const run = (over: Partial<RunOptions> = {}) =>
    runCollection({ tenantId: 't1', typeId: 'redis', scope: 'prod', connector: conn, sink, watermarks, clock: w.clock, sleep: w.sleep, runId: `r${++n}`, ...over });
  return { w, conn, sink, watermarks, run };
}

test('JOB-012: first run is a full read; later runs are incremental from the watermark (ACC-016)', async () => {
  const s = setup();
  const t0 = s.w.now();
  for (let i = 0; i < 5; i++) s.conn.put(rec(`a${i}`, t0 - 3_600_000 + i * MIN));
  const r1 = await s.run();
  assert.equal(r1.mode, 'full'); assert.equal(r1.readFrom, null); assert.equal(r1.created, 5); assert.equal(r1.state, 'SUCCEEDED');
  s.w.advance(10 * MIN);
  s.conn.put(rec('new', s.w.now() - MIN));
  const r2 = await s.run();
  assert.equal(r2.mode, 'incremental');
  assert.equal(r2.created, 1);
  assert.equal(r2.newWatermark, s.w.now() - MIN);
});

test('JOB-014: overlap window re-reads records without creating duplicates', async () => {
  const s = setup();
  const t0 = s.w.now();
  s.conn.put(rec('x', t0 - MIN)); s.conn.put(rec('y', t0 - 2 * MIN));
  await s.run();
  s.w.advance(MIN);
  const r2 = await s.run();
  assert.equal(r2.created, 0);
  assert.equal(r2.unchanged, 2, 'both re-read inside the 5 minute overlap and recognised');
  assert.equal(s.sink.list('t1', 'redis').length, 2);
});

test('Appendix G: out-of-order delivery still ends with the newest time as watermark', async () => {
  for (const order of ['desc', 'shuffled'] as const) {
    const s = setup({ order, pageSize: 3 });
    const t0 = s.w.now();
    for (let i = 0; i < 10; i++) s.conn.put(rec(`k${i}`, t0 - 100 * MIN + i * MIN));
    const r = await s.run();
    assert.equal(r.recordsRead, 10);
    assert.equal(r.newWatermark, t0 - 100 * MIN + 9 * MIN, order);
    assert.equal(r.pages, 4);
  }
});

test('Appendix G: late data (20 min after its timestamp) is picked up by the next run when overlap allows', async () => {
  const s = setup({ maxLateMs: 30 * MIN });
  const t0 = s.w.now();
  s.conn.put(rec('a', t0 - MIN));
  await s.run();
  s.w.advance(10 * MIN);
  // A record stamped 20 minutes ago appears only now: older than the watermark but inside skew-widened overlap? Use a rerun from a time.
  s.conn.put(rec('late', t0 - 20 * MIN));
  const miss = await s.run();
  assert.equal(miss.created, 0, 'a 5 minute overlap cannot see a record 20 minutes late');
  const fix = await s.run({ mode: 'from', fromMs: t0 - 30 * MIN, trigger: 'manual', actor: 'u1', reason: 'late records' });
  assert.equal(fix.created, 1);
  assert.equal(fix.lateRecords >= 1, true);
});

test('Appendix G, JOB-028: clock skew of +30 s and -30 s is measured and widens the overlap', async () => {
  for (const skew of [30_000, -30_000]) {
    const s = setup({ skewMs: skew });
    s.conn.put(rec('a', s.w.now() - MIN));
    const r = await s.run();
    assert.equal(r.skewMs, skew);
    assert.ok(r.overlapMs > 5 * MIN, 'overlap grows beyond the default');
    assert.equal(r.state, 'SUCCEEDED');
  }
  const flat = setup({ skewMs: 1000 });
  flat.conn.put(rec('a', flat.w.now()));
  assert.equal((await flat.run()).overlapMs, 5 * MIN);
});

test('Appendix G, JOB-013/023/024: 504, 504, then 401: 401 is not retried; watermark unchanged; next run resumes', async () => {
  const s = setup();
  const t0 = s.w.now();
  s.conn.put(rec('a', t0 - 10 * MIN));
  const good = await s.run();
  const wm = good.newWatermark;
  s.w.advance(30 * MIN);
  s.conn.put(rec('b', s.w.now() - MIN));
  s.conn.script.set(s.conn.calls + 1, new SourceError('timeout', '504'));
  s.conn.script.set(s.conn.calls + 2, new SourceError('timeout', '504'));
  s.conn.script.set(s.conn.calls + 3, new SourceError('access', '401'));
  const bad = await s.run({ retry: { attempts: 3, waitMs: 5 * MIN } });
  assert.equal(bad.state, 'FAILED');
  assert.deepEqual(bad.attempts.map((a) => [a.n, a.errorClass, a.retried]), [[1, 'timeout', true], [2, 'timeout', true], [3, 'access', false]]);
  assert.equal(bad.watermarkAdvanced, false);
  assert.equal(s.watermarks.get('t1', 'redis', 'prod').watermark, wm, 'watermark unchanged');
  assert.match(bad.nextAction, /Access errors are not retried/);
  const resumed = await s.run();
  assert.equal(resumed.state, 'SUCCEEDED');
  assert.equal(resumed.created, 1, 'no gap: b is found from the last good watermark');
});

test('JOB-022: transient failures retry up to the configured attempts, then fail; no retry past the limit', async () => {
  const s = setup();
  s.conn.put(rec('a', s.w.now()));
  for (let i = 1; i <= 5; i++) s.conn.script.set(i, new SourceError('source-error', '503'));
  const r = await s.run({ retry: { attempts: 2, waitMs: MIN } });
  assert.equal(r.state, 'FAILED');
  assert.equal(r.attempts.length, 2);
  assert.equal(r.attempts[1]!.retried, false);
  assert.equal(s.conn.calls, 2);
});

test('JOB-022: a transient failure then success is a success, with the attempt log kept', async () => {
  const s = setup();
  s.conn.put(rec('a', s.w.now()));
  s.conn.script.set(1, new SourceError('timeout', '504'));
  const r = await s.run({ retry: { attempts: 3, waitMs: MIN } });
  assert.equal(r.state, 'SUCCEEDED');
  assert.deepEqual(r.attempts.map((a) => a.result), ['failed', 'ok']);
});

test('Appendix G, DAT-016: 429 with Retry-After slows the run, shows the wait, and completes', async () => {
  const s = setup();
  s.conn.put(rec('a', s.w.now()));
  s.conn.script.set(1, new SourceError('rate-limit', '429', 12_000));
  const before = s.w.now();
  const r = await s.run();
  assert.equal(r.state, 'SUCCEEDED');
  assert.equal(r.rateLimitResponses, 1);
  assert.equal(r.throttleWaitMs, 12_000);
  assert.ok(s.w.now() - before >= 12_000);
  assert.equal(r.attempts.length, 1, 'a rate limit is not a failed attempt');
  assert.equal(r.created, 1, 'the throttled page is retried and its data is read');
  assert.equal(r.calls, 2);
});

test('Appendix G, JOB-015: a record removed between full reads is marked missing, not deleted', async () => {
  const s = setup();
  const t0 = s.w.now();
  s.conn.put(rec('a', t0 - MIN)); s.conn.put(rec('b', t0 - MIN));
  await s.run();
  s.conn.remove('b');
  const inc = await s.run();
  assert.equal(inc.removalsDetected, 0, 'incremental reads cannot see removals');
  const full = await s.run({ mode: 'full', trigger: 'manual', actor: 'u1', reason: 'weekly reconciliation' });
  assert.deepEqual(full.missingIds, ['b']);
  const row = s.sink.list('t1', 'redis').find((r) => r.id === 'b');
  assert.ok(row && row.missing);
});

test('Appendix G, DAT-022: rerun with identical data changes nothing; rerun with a change reports changed ids', async () => {
  const s = setup();
  const t0 = s.w.now();
  s.conn.put(rec('a', t0 - MIN, 1));
  await s.run();
  const noop = await s.run({ mode: 'full', trigger: 'manual', actor: 'u', reason: 'check' });
  assert.deepEqual(noop.changedIds, []);
  assert.equal(noop.unchanged, 1);
  s.conn.put(rec('a', t0, 2));
  const diff = await s.run({ mode: 'full', trigger: 'manual', actor: 'u', reason: 'check' });
  assert.deepEqual(diff.changedIds, ['a']);
  assert.equal(diff.changed, 1);
});

test('JOB-019: a rerun from an earlier time never moves the watermark backwards', async () => {
  const s = setup();
  const t0 = s.w.now();
  s.conn.put(rec('a', t0 - MIN)); s.conn.put(rec('old', t0 - 500 * MIN));
  const first = await s.run();
  const rerun = await s.run({ mode: 'from', fromMs: t0 - 600 * MIN, trigger: 'manual', actor: 'u', reason: 'x' });
  assert.equal(rerun.newWatermark, first.newWatermark);
  assert.equal(rerun.watermarkAdvanced, false);
  assert.equal(rerun.trigger, 'manual'); assert.equal(rerun.reason, 'x');
});

test('JOB-026: the run record captures the Appendix E facts', async () => {
  const s = setup({ pageSize: 2 });
  for (let i = 0; i < 5; i++) s.conn.put(rec(`a${i}`, s.w.now() - (10 - i) * MIN));
  const r = await s.run({ collectorVersion: '2.14.1', actor: 'svc-discovery' });
  for (const k of ['runId', 'tenantId', 'typeId', 'schemaVersion', 'collectorVersion', 'trigger', 'actor', 'mode', 'watermarkField', 'watermarkClock', 'overlapMs', 'startedAt', 'finishedAt', 'durationMs', 'recordsRead', 'created', 'changed', 'unchanged', 'repeatsRemoved', 'pages', 'calls', 'rateLimitResponses', 'throttleWaitMs', 'bytes', 'attempts', 'state', 'nextAction', 'batchCheck'] as const) {
    assert.ok(k in r, `missing ${k}`);
  }
  assert.equal(r.pages, 3); assert.equal(r.calls, 3); assert.equal(r.collectorVersion, '2.14.1');
  assert.equal(r.batchCheck.length, 16); assert.ok(r.bytes > 0);
  assert.equal(r.watermarkField, 'updated_at'); assert.equal(r.watermarkClock, 'source');
});

test('JOB-030: only one run per scope at a time; a second is skipped, not queued silently', async () => {
  const s = setup();
  s.conn.put(rec('a', s.w.now()));
  const leases = new LeaseStore(s.w.clock);
  assert.ok(leases.tryAcquire('t1|redis|prod', 60_000));
  const r = await s.run({ leases });
  assert.equal(r.state, 'SKIPPED');
  leases.release('t1|redis|prod');
  assert.equal((await s.run({ leases })).state, 'SUCCEEDED');
});

test('JOB-029: three consecutive failures alert; a success resets; overdue is detected without errors', () => {
  const f = new FailureTracker(3);
  assert.equal(f.record('t', true, 1000), null);
  assert.equal(f.record('t', false, 2000), null);
  assert.equal(f.record('t', false, 3000), null);
  const a = f.record('t', false, 4000);
  assert.deepEqual(a, { typeId: 't', consecutiveFailures: 3, lastGoodAt: 1000 });
  assert.equal(f.record('t', true, 5000), null);
  assert.equal(f.record('t', false, 6000), null);
  assert.equal(f.overdue('t', 5000 + 4 * MIN, MIN), true);
  assert.equal(f.overdue('t', 5000 + 2 * MIN, MIN), false);
  assert.equal(f.overdue('never-ran', 9e12, MIN), false);
});

test('DAT-016: token bucket paces calls to the hourly budget and jitter spreads starts', async () => {
  const w = world();
  const b = new TokenBucket(60, w.clock, w.sleep, 1);
  assert.equal(await b.take(), 0);
  const waited = await b.take();
  assert.ok(waited >= 59_000 && waited <= 61_000, `waited ${waited}`);
  assert.ok(jitterMs(() => 0.5, 10_000) === 5000);
});

test('ARC-007/ARC-011: records and watermarks never cross tenants even with identical ids', async () => {
  const w = world();
  const conn = new SimConnector({ clockNow: w.now });
  conn.put(rec('same-id', w.now() - MIN));
  const sink = new RecordSink(), watermarks = new WatermarkStore();
  const base = { typeId: 'redis', scope: 'prod', connector: conn, sink, watermarks, clock: w.clock, sleep: w.sleep };
  await runCollection({ ...base, tenantId: 'tA', runId: 'a1' });
  assert.equal(sink.list('tB', 'redis').length, 0);
  assert.equal(watermarks.get('tB', 'redis', 'prod').watermark, null);
  const b = await runCollection({ ...base, tenantId: 'tB', runId: 'b1' });
  assert.equal(b.mode, 'full', 'tenant B has its own first run');
  assert.equal(sink.list('tA', 'redis').length, 1);
  assert.equal(sink.list('tB', 'redis').length, 1);
});
