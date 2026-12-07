import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RecordSink, SimConnector, SourceError, TokenBucket, WatermarkStore, runCollection, type Clock, type Connector, type Page, type SourceRecord } from '../src/index.ts';

function world() { let t = 1_000_000_000_000; const clock: Clock = { now: () => t }; return { clock, sleep: async (ms: number) => { t += ms; }, now: () => t }; }
const rec = (id: string, updatedAt: number, v: unknown = 1): SourceRecord => ({ id, updatedAt, data: { v } });
function opts(conn: Connector, w = world()) {
  return { tenantId: 't', typeId: 'ty', scope: 's', connector: conn, sink: new RecordSink(), watermarks: new WatermarkStore(), clock: w.clock, sleep: w.sleep };
}

test('a plain Error and a thrown string are treated as retryable source errors', async () => {
  const w = world();
  const s = new SimConnector({ clockNow: w.now });
  s.put(rec('a', w.now()));
  let n = 0;
  const flaky: Connector = { declaration: s.declaration, readPage: async (r) => { n++; if (n === 1) throw new Error('socket hang up'); if (n === 2) throw 'boom'; return s.readPage(r); } };
  const run = await runCollection({ ...opts(flaky, w), runId: 'r1', retry: { attempts: 3, waitMs: 1000 } });
  assert.equal(run.state, 'SUCCEEDED');
  assert.deepEqual(run.attempts.map((a) => a.message ?? 'ok'), ['socket hang up', 'boom', 'ok']);
});

test('a rate limit with no Retry-After waits 30 s; one that never clears ends the attempt', async () => {
  const w = world();
  const s = new SimConnector({ clockNow: w.now });
  s.put(rec('a', w.now()));
  s.script.set(1, new SourceError('rate-limit', '429'));
  const ok = await runCollection({ ...opts(s, w), runId: 'r1' });
  assert.equal(ok.throttleWaitMs, 30_000);
  const s2 = new SimConnector({ clockNow: w.now });
  for (let i = 1; i <= 10; i++) s2.script.set(i, new SourceError('rate-limit', '429', 10));
  const bad = await runCollection({ ...opts(s2, w), runId: 'r2', maxRateLimitWaits: 2 });
  assert.equal(bad.state, 'FAILED'); assert.equal(bad.errorClass, 'rate-limit');
});

test('a token bucket paces the calls of a run', async () => {
  const w = world();
  const s = new SimConnector({ clockNow: w.now, pageSize: 1 });
  for (let i = 0; i < 3; i++) s.put(rec(`a${i}`, w.now() - i));
  const bucket = new TokenBucket(60, w.clock, w.sleep, 1);
  const r = await runCollection({ ...opts(s, w), runId: 'r1', bucket });
  assert.equal(r.pages, 3);
  assert.ok(r.throttleWaitMs >= 100_000, `waited ${r.throttleWaitMs}`);
});

test('rerun from a time with no fromMs reads from the beginning', async () => {
  const w = world();
  const s = new SimConnector({ clockNow: w.now });
  s.put(rec('a', 5));
  const r = await runCollection({ ...opts(s, w), runId: 'r1', mode: 'from' });
  assert.equal(r.readFrom, 0); assert.equal(r.created, 1);
});

test('the same record twice in one read keeps the newest and counts the repeat', async () => {
  const w = world();
  const s = new SimConnector({ clockNow: w.now });
  const pages: Page[] = [{ records: [rec('a', 200)], nextCursor: '1' }, { records: [rec('a', 100)] }];
  let i = 0;
  const dup: Connector = { declaration: s.declaration, readPage: async () => pages[i++]! };
  const r = await runCollection({ ...opts(dup, w), runId: 'r1' });
  assert.equal(r.repeatsRemoved, 1); assert.equal(r.recordsRead, 2); assert.equal(r.readUpTo, 200);
});

test('the sink ignores an older version of a stored record, and a watermark can be reset', () => {
  const sink = new RecordSink();
  sink.upsert('t', 'ty', [rec('a', 200, 'new')]);
  const c = sink.upsert('t', 'ty', [rec('a', 100, 'old')]);
  assert.equal(c.unchanged, 1);
  assert.deepEqual(sink.list('t', 'ty')[0]!.data, { v: 'new' });
  const wm = new WatermarkStore();
  wm.set('t', 'ty', 's', { watermark: 5, lastSuccessRunId: 'r', lastSuccessAt: 1 });
  wm.reset('t', 'ty', 's');
  assert.equal(wm.get('t', 'ty', 's').watermark, null);
});

test('the simulator reports its own clock and zero skew by default', async () => {
  assert.equal(await new SimConnector().sourceNow(), 0);
  assert.equal(await new SimConnector({ clockNow: () => 50, skewMs: 7 }).sourceNow(), 57);
});

test('a previously deleted-then-returned record is stored again as not missing', () => {
  const sink = new RecordSink();
  sink.upsert('t', 'ty', [rec('a', 100)]);
  sink.markMissing('t', 'ty', new Set());
  assert.equal(sink.list('t', 'ty')[0]!.missing, true);
  const c = sink.upsert('t', 'ty', [rec('a', 100)]);
  assert.equal(c.changed, 1);
  assert.equal(sink.list('t', 'ty')[0]!.missing, false);
});
