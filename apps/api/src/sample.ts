import type { TypeDefinition } from '@omniops/catalog';
import type { RunRecord } from '@omniops/collector';
import type { AuditEvent, StaleRecord } from '@omniops/domain';
import type { TenantStorage } from './storage/types.ts';

/** Every sample row has an id that starts with this, which is how unloading finds it. */
export const SAMPLE_PREFIX = 'sample-';
export const SAMPLE_TENANT = 'acme';

const MIN = 60_000;
const HOUR = 60 * MIN;

function type(id: string, name: string, family: string, source: string, frequency: string, expectedCount: number, fieldLines: string[]): TypeDefinition {
  const fields = fieldLines.map((n, i) => ({ id: `fld-${i + 1}`, name: n, type: 'Text' as const }));
  return {
    id: `${SAMPLE_PREFIX}${id}`, tenantId: SAMPLE_TENANT, kind: 'asset', family, name, version: { major: 1, minor: 0 }, fields,
    identityKey: ['fld-1'], source, scope: '', schedule: { frequency, mode: 'balanced', expectedCount, fullReconciliation: 'Weekly' },
    retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: 'Everyone, within their scope', staleEligible: true, owner: 'elena',
  };
}

function run(typeId: string, n: number, now: number, state: RunRecord['state'], recordsRead: number): RunRecord {
  const startedAt = now - n * HOUR;
  const failed = state !== 'SUCCEEDED';
  return {
    runId: `${SAMPLE_PREFIX}run-${typeId.slice(SAMPLE_PREFIX.length)}-${n}`, tenantId: SAMPLE_TENANT, typeId, scope: 'all', schemaVersion: '1.0',
    collectorVersion: 'sample', trigger: 'schedule', actor: 'system', mode: n === 3 ? 'full' : 'incremental', watermarkField: 'updatedAt',
    watermarkClock: 'source', readFrom: startedAt - HOUR, readUpTo: startedAt, overlapMs: 5 * MIN, newWatermark: failed ? null : startedAt, watermarkAdvanced: !failed,
    startedAt, finishedAt: startedAt + 40_000, durationMs: 40_000, recordsRead, created: n === 3 ? recordsRead : 0, changed: failed ? 0 : 2,
    unchanged: failed ? 0 : recordsRead - 2, repeatsRemoved: 0, removalsDetected: 0, lateRecords: 0, pages: 1, calls: 1, rateLimitResponses: 0,
    throttleWaitMs: 0, bytes: recordsRead * 400, skewMs: null, attempts: [], state,
    ...(failed ? { errorClass: 'transient', error: 'Source timed out (sample)' } : {}),
    nextAction: failed ? 'Retry on the next schedule' : 'None', batchCheck: 'ok', changedIds: [], missingIds: [],
  } as RunRecord;
}

/**
 * Loads a small, clearly labelled demo set: three asset types, a short run history and stale reviews in different states.
 * Running it again replaces the earlier sample rows, so it is safe to repeat. Real data is never touched.
 */
export async function loadSample(st: TenantStorage, nowMs: number): Promise<{ rows: number }> {
  await unloadSample(st);
  const types = [
    type('redis', 'Cache - Redis', 'cache', 'AWS', 'Every 15 minutes', 8, ['name', 'version', 'nodes']),
    type('ec2', 'Virtual machine - EC2', 'compute', 'AWS', 'Hourly', 240, ['instance id', 'size', 'owner']),
    type('kafka', 'Message broker - Kafka', 'messaging', 'Confluent', 'Every 30 minutes', 12, ['cluster', 'brokers', 'region']),
  ];
  const runs = types.flatMap((t) => [3, 2, 1].map((n) => run(t.id, n, nowMs, n === 2 && t.family === 'messaging' ? 'FAILED' : 'SUCCEEDED', t.schedule.expectedCount)));
  const stale: StaleRecord[] = [
    { tenantId: SAMPLE_TENANT, assetId: `${SAMPLE_PREFIX}redis-2`, state: 'CANDIDATE' },
    { tenantId: SAMPLE_TENANT, assetId: `${SAMPLE_PREFIX}ec2-17`, state: 'PENDING_L5_APPROVAL', initiatorId: 'chen', reason: 'No traffic for 60 days', evidenceHash: 'sample' },
    { tenantId: SAMPLE_TENANT, assetId: `${SAMPLE_PREFIX}ec2-31`, state: 'APPROVED_STALE', initiatorId: 'chen', deciderId: 'elena', reason: 'Replaced by ec2-40', evidenceHash: 'sample' },
    { tenantId: SAMPLE_TENANT, assetId: `${SAMPLE_PREFIX}kafka-1`, state: 'PROTECTED_NOT_STALE', initiatorId: 'dara', reason: 'Disaster-recovery standby' },
  ];
  const audit: AuditEvent[] = stale.filter((s) => s.initiatorId).map((s, i) => ({
    id: `${SAMPLE_PREFIX}audit-${i}`, tenantId: SAMPLE_TENANT, at: new Date(nowMs - (i + 1) * HOUR).toISOString(), actor: s.initiatorId!,
    action: 'stale.initiate', target: s.assetId, detail: s.reason ?? '',
  }));
  for (const t of types) await st.putType(t);
  for (const r of runs) await st.putRun(r);
  for (const x of stale) await st.putStale(x);
  for (const e of audit) await st.addAudit(e);
  return { rows: types.length + runs.length + stale.length + audit.length };
}

/** Removes every sample row of this tenant and nothing else. */
export async function unloadSample(st: TenantStorage): Promise<{ rows: number }> {
  return { rows: await st.deleteByIdPrefix(SAMPLE_PREFIX) };
}
