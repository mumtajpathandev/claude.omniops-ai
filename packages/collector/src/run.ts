import { createHash } from 'node:crypto';
import { isAccess, isRateLimit, isTransient, SourceError, type Clock, type Connector, type SourceRecord, type Sleep } from './contract.ts';
import { LeaseStore, TokenBucket } from './pacing.ts';
import { RecordSink, WatermarkStore } from './stores.ts';

export type RunMode = 'auto' | 'full' | 'from';
export type RunState = 'SUCCEEDED' | 'FAILED' | 'SKIPPED';

/** MASTER-PRD Appendix E: facts every run captures. */
export interface AttemptRecord { n: number; max: number; result: 'ok' | 'failed'; errorClass?: string; message?: string; retried: boolean; waitedMs: number }
export interface RunRecord {
  runId: string; tenantId: string; typeId: string; scope: string; schemaVersion: string; collectorVersion: string;
  trigger: 'schedule' | 'event' | 'manual'; actor: string; reason?: string;
  mode: 'full' | 'incremental'; watermarkField: string; watermarkClock: string;
  readFrom: number | null; readUpTo: number | null; overlapMs: number; newWatermark: number | null; watermarkAdvanced: boolean;
  startedAt: number; finishedAt: number; durationMs: number;
  recordsRead: number; created: number; changed: number; unchanged: number; repeatsRemoved: number; removalsDetected: number; lateRecords: number;
  pages: number; calls: number; rateLimitResponses: number; throttleWaitMs: number; bytes: number;
  skewMs: number | null; attempts: AttemptRecord[];
  state: RunState; errorClass?: string; error?: string; nextAction: string; batchCheck: string;
  /** Record ids whose stored value changed: used to invalidate bound approvals (DAT-022). */
  changedIds: string[]; missingIds: string[];
}

export interface RunOptions {
  tenantId: string; typeId: string; scope: string; connector: Connector;
  sink: RecordSink; watermarks: WatermarkStore; clock: Clock; sleep: Sleep;
  runId: string; mode?: RunMode; fromMs?: number;
  retry?: { attempts: number; waitMs: number };
  overlapMs?: number; skewToleranceMs?: number;
  trigger?: RunRecord['trigger']; actor?: string; reason?: string; collectorVersion?: string;
  bucket?: TokenBucket; leases?: LeaseStore;
  maxRateLimitWaits?: number;
}

const DEFAULT_OVERLAP = 5 * 60_000;

/**
 * One collection run. Rules implemented here:
 * JOB-011/012 first run full, later incremental from the watermark; JOB-013 watermark advances only on success;
 * JOB-014 overlap with de-duplication; JOB-015 removals only from full reads; JOB-017/019 rerun, never backwards;
 * JOB-022/023 retry policy, no retry on access errors; JOB-024 resume from last good run; JOB-026 facts;
 * JOB-028 skew widens the overlap; JOB-030 one run per scope at a time.
 */
export async function runCollection(o: RunOptions): Promise<RunRecord> {
  const startedAt = o.clock.now();
  const decl = o.connector.declaration;
  const retry = o.retry ?? { attempts: 3, waitMs: 5 * 60_000 };
  const leaseKey = `${o.tenantId}|${o.typeId}|${o.scope}`;
  const prior = o.watermarks.get(o.tenantId, o.typeId, o.scope);

  const mode: 'full' | 'incremental' =
    o.mode === 'full' || (o.mode !== 'from' && prior.watermark === null) ? 'full' : 'incremental';

  const base: RunRecord = {
    runId: o.runId, tenantId: o.tenantId, typeId: o.typeId, scope: o.scope, schemaVersion: decl.schemaVersion,
    collectorVersion: o.collectorVersion ?? '0.1.0', trigger: o.trigger ?? 'schedule', actor: o.actor ?? 'scheduler',
    ...(o.reason ? { reason: o.reason } : {}),
    mode, watermarkField: decl.watermark.field, watermarkClock: decl.watermark.clock, readFrom: null, readUpTo: null,
    overlapMs: o.overlapMs ?? DEFAULT_OVERLAP, newWatermark: null, watermarkAdvanced: false,
    startedAt, finishedAt: startedAt, durationMs: 0,
    recordsRead: 0, created: 0, changed: 0, unchanged: 0, repeatsRemoved: 0, removalsDetected: 0, lateRecords: 0,
    pages: 0, calls: 0, rateLimitResponses: 0, throttleWaitMs: 0, bytes: 0, skewMs: null, attempts: [],
    state: 'SUCCEEDED', nextAction: 'Next scheduled run reads changes since this run', batchCheck: '', changedIds: [], missingIds: [],
  };

  if (o.leases && !o.leases.tryAcquire(leaseKey, 30 * 60_000)) {
    return { ...base, state: 'SKIPPED', nextAction: 'Another run is active for this scope; it was not started', finishedAt: o.clock.now() };
  }
  try {
    // JOB-028: measure skew and widen the overlap when it exceeds tolerance.
    if (o.connector.sourceNow) {
      const srcNow = await o.connector.sourceNow();
      base.skewMs = srcNow - o.clock.now();
      const tol = o.skewToleranceMs ?? 5_000;
      if (Math.abs(base.skewMs) > tol) base.overlapMs = base.overlapMs + Math.abs(base.skewMs) * 2;
    }
    const since =
      mode === 'full' ? null
      : o.mode === 'from' ? (o.fromMs ?? 0)
      : Math.max(0, prior.watermark! - base.overlapMs); // auto mode with no watermark is always a full read above
    base.readFrom = since;

    const maxRl = o.maxRateLimitWaits ?? 5;
    let lastError: SourceError | null = null;
    for (let n = 1; n <= retry.attempts; n++) {
      const attempt: AttemptRecord = { n, max: retry.attempts, result: 'ok', retried: false, waitedMs: 0 };
      try {
        await readAll(o, base, since, mode, prior.watermark, maxRl);
        base.attempts.push(attempt);
        lastError = null;
        break;
      } catch (e) {
        const err = e instanceof SourceError ? e : new SourceError('source-error', e instanceof Error ? e.message : String(e));
        lastError = err;
        attempt.result = 'failed'; attempt.errorClass = err.errorClass; attempt.message = err.message;
        const canRetry = isTransient(err) && n < retry.attempts && !isAccess(err);
        attempt.retried = canRetry;
        if (canRetry) { attempt.waitedMs = retry.waitMs; await o.sleep(retry.waitMs); }
        base.attempts.push(attempt);
        if (!canRetry) break;
      }
    }

    if (lastError) {
      // JOB-013: a failed run never moves the watermark. JOB-024: next run resumes from the last good one.
      base.state = 'FAILED'; base.errorClass = lastError.errorClass; base.error = lastError.message;
      base.nextAction = isAccess(lastError)
        ? 'Fix the credential, then rerun. Access errors are not retried automatically'
        : 'Next scheduled run resumes from the last successful run';
    } else {
      const newest = base.readUpTo;
      const advanced = newest !== null && (prior.watermark === null || newest > prior.watermark);
      // JOB-019: a rerun from an earlier time never moves the watermark backwards.
      const wm = advanced ? newest : prior.watermark;
      base.newWatermark = wm;
      base.watermarkAdvanced = advanced;
      o.watermarks.set(o.tenantId, o.typeId, o.scope, { watermark: wm, lastSuccessRunId: o.runId, lastSuccessAt: o.clock.now() });
    }
  } finally {
    o.leases?.release(leaseKey);
  }
  base.finishedAt = o.clock.now();
  base.durationMs = base.finishedAt - base.startedAt;
  return base;
}

async function readAll(o: RunOptions, run: RunRecord, since: number | null, mode: 'full' | 'incremental', priorWm: number | null, maxRl: number): Promise<void> {
  // Reset per-attempt counters that describe data read; call counters keep accumulating across attempts.
  run.recordsRead = 0; run.created = 0; run.changed = 0; run.unchanged = 0; run.repeatsRemoved = 0; run.lateRecords = 0; run.changedIds = []; run.pages = 0; run.bytes = 0; run.readUpTo = null;
  const seen = new Map<string, SourceRecord>();
  let cursor: string | undefined;
  let rlWaits = 0;
  for (;;) {
    if (o.bucket) run.throttleWaitMs += await o.bucket.take();
    run.calls++;
    let page;
    try {
      page = await o.connector.readPage({ scope: o.scope, since, ...(cursor ? { cursor } : {}) });
    } catch (e) {
      if (isRateLimit(e)) {
        run.rateLimitResponses++;
        if (++rlWaits > maxRl) throw new SourceError('rate-limit', 'Rate limit did not clear; giving up this attempt');
        const wait = e.retryAfterMs ?? 30_000;
        run.throttleWaitMs += wait;
        await o.sleep(wait);
        continue;
      }
      throw e;
    }
    run.pages++;
    run.bytes += JSON.stringify(page.records).length;
    for (const r of page.records) {
      run.recordsRead++;
      const prev = seen.get(r.id);
      if (prev) run.repeatsRemoved++;
      if (!prev || r.updatedAt >= prev.updatedAt) seen.set(r.id, r);
      if (priorWm !== null && r.updatedAt <= priorWm) run.lateRecords++;
      if (run.readUpTo === null || r.updatedAt > run.readUpTo) run.readUpTo = r.updatedAt;
    }
    const counts = o.sink.upsert(o.tenantId, o.typeId, page.records);
    run.created += counts.created; run.changed += counts.changed; run.unchanged += counts.unchanged;
    run.changedIds.push(...counts.changedIds);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  // Overlap re-reads are expected: they show as unchanged, not as repeats; repeats counted inside one read only.
  if (mode === 'full' && o.connector.declaration.deletionSemantics === 'full-read-only') {
    run.missingIds = o.sink.markMissing(o.tenantId, o.typeId, new Set(seen.keys()));
    run.removalsDetected = run.missingIds.length;
  }
  run.batchCheck = createHash('sha256').update([...seen.values()].map((r) => `${r.id}@${r.updatedAt}`).sort().join('|')).digest('hex').slice(0, 16);
}
