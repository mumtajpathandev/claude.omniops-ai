import { randomUUID } from 'node:crypto';
import { auditEvent, type AuditEvent } from '@omniops/domain';
import type { Store } from '../store.ts';
import type { DirectoryReader } from './mappers.ts';
import type { LeaverNote, People } from './people.ts';
import type { IdentitySettings, SyncRun } from './types.ts';

export interface SyncEnv {
  store: Store; people: People; now: () => Date; audit: (e: AuditEvent) => void;
  readerFor: (s: IdentitySettings) => DirectoryReader | null;
  /** Tenants with a run in progress, so two never overlap. */
  running: Set<string>;
}
const RUN = 'idp-run:';
const STATE = 'identity-sync-state';
/** If more than this share of the people a source gave us would leave in one run, nothing is applied until an administrator confirms. A broken filter must not remove a whole company. */
export const LEAVER_BRAKE = 0.25;
const KEEP_RUNS = 30;

export const listRuns = (store: Store, tenantId: string): SyncRun[] => store.listConfigByPrefix<SyncRun>(tenantId, RUN).map((r) => r.value).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

/**
 * Reads the tenant's directory and applies adds, changes and leavers (IDN-009, ROL-015). Every run reads everything, so someone missing from the source is a leaver;
 * the run records when the directory was last known good (the watermark, JOB-011 language) and a failed or held run never advances it.
 * Idempotent: running twice on the same data changes nothing the second time.
 */
export async function runDirectorySync(env: SyncEnv, tenantId: string, opts: { force?: boolean; trigger?: 'manual' | 'schedule' } = {}): Promise<SyncRun> {
  const s = env.store.getConfig<IdentitySettings>(tenantId, 'identity-settings');
  const kind = s?.directory.kind ?? 'none';
  const started = env.now();
  const state = env.store.getConfig<{ lastSuccessAt: string }>(tenantId, STATE);
  const run: SyncRun = {
    runId: `sync-${started.toISOString()}-${randomUUID().slice(0, 6)}`, tenantId, kind, mode: 'full', trigger: opts.trigger ?? 'manual',
    startedAt: started.toISOString(), finishedAt: started.toISOString(), status: 'succeeded', watermark: state?.lastSuccessAt ?? null,
    counts: { read: 0, added: 0, changed: 0, unchanged: 0, left: 0, guests: 0 }, errors: [], leavers: [],
  };
  const finish = (status: SyncRun['status']): SyncRun => {
    run.status = status; run.finishedAt = env.now().toISOString();
    if (status !== 'skipped') {
      env.store.putConfig(tenantId, RUN + run.runId, run);
      for (const old of env.store.listConfigByPrefix<SyncRun>(tenantId, RUN).sort((a, b) => b.value.startedAt.localeCompare(a.value.startedAt)).slice(KEEP_RUNS)) env.store.deleteConfig(tenantId, old.key);
    }
    if (status === 'succeeded') env.store.putConfig(tenantId, STATE, { lastSuccessAt: run.startedAt });
    return run;
  };
  const reader = s ? env.readerFor(s) : null;
  if (!s || !reader) { run.errors.push(kind === 'scim' ? 'SCIM is pushed by the identity provider; there is nothing to pull.' : 'No directory source is set up.'); return finish('skipped'); }
  if (env.running.has(tenantId)) { run.errors.push('A sync for this organisation is already running.'); return finish('skipped'); }
  env.running.add(tenantId);
  try {
    let read: Awaited<ReturnType<DirectoryReader['read']>>;
    try { read = await reader.read(); }
    catch (e) {
      const msg = (e as Error).message;
      run.errors.push(msg);
      env.audit(auditEvent(tenantId, `identity:${kind}`, 'identity.sync-failed', kind, `Directory sync failed and nothing was changed: ${msg}`.slice(0, 500), env.now()));
      return finish('failed');
    }
    const incoming = new Map(read.people.map((p) => [(p.email ?? p.userName).toLowerCase(), p]));
    const people = [...incoming.values()];
    run.counts.read = people.length; run.counts.guests = read.guests;
    const live = people.filter((p) => p.active);
    const idsOf = (list: typeof people) => new Set(list.flatMap((p) => [p.userName.toLowerCase(), ...(p.email ? [p.email.toLowerCase()] : [])]));
    const seen = idsOf(people); const liveIds = idsOf(live);
    const has = (ids: Set<string>, p: { userName: string; email?: string | undefined }) => ids.has(p.userName.toLowerCase()) || (!!p.email && ids.has(p.email.toLowerCase()));
    const owned = env.people.list(tenantId).filter((p) => p.active && p.sources.includes(kind));
    // Missing from the source, or still there but switched off: both are leavers.
    const absent = owned.filter((p) => !has(seen, p));
    const departing = owned.filter((p) => !has(liveIds, p)).length;
    if (!live.length && owned.length) { run.errors.push(`The directory returned nobody, but ${owned.length} people came from it. Nothing was changed. Check the connection and filters, then run again.`); return finish('held'); }
    if (!opts.force && owned.length >= 4 && departing / owned.length > LEAVER_BRAKE) {
      run.errors.push(`${departing} of ${owned.length} people would lose access. That is more than ${Math.round(LEAVER_BRAKE * 100)}%, so nothing was changed. If this is right, run the sync again and confirm.`);
      return finish('held');
    }
    const leavers: LeaverNote[] = [];
    for (const p of people) {
      const r = env.people.upsert(tenantId, s, { externalId: p.externalId, userName: p.userName, ...(p.email ? { email: p.email } : {}), displayName: p.displayName,
        title: p.title ?? '', manager: p.manager ?? '', department: p.department ?? '', groups: p.groups, active: p.active }, kind);
      if (r.outcome === 'rejected') run.errors.push(r.reason!);
      else if (r.outcome === 'added' || r.outcome === 'reactivated') run.counts.added++;
      else if (r.outcome === 'changed') run.counts.changed++;
      else if (r.outcome === 'left') { run.counts.left++; leavers.push(r.leaver!); }
      else run.counts.unchanged++;
    }
    for (const p of absent) { leavers.push(env.people.deactivate(p, kind)); run.counts.left++; }
    run.leavers = leavers.map((l) => l.name).slice(0, 50);
    env.people.announceLeavers(tenantId, kind, leavers);
    return finish('succeeded');
  } finally { env.running.delete(tenantId); }
}

/** Tenants whose pull sync is due: a source is set, and the last run (of any kind) started more than the interval ago. */
export function dueTenants(store: Store, nowMs: number): string[] {
  return store.tenantsWithConfig('identity-settings').filter((t) => {
    const s = store.getConfig<IdentitySettings>(t, 'identity-settings')!;
    if (s.directory.kind === 'none' || s.directory.kind === 'scim') return false;
    const last = listRuns(store, t)[0];
    return !last || nowMs - Date.parse(last.startedAt) >= s.directory.syncIntervalMinutes * 60_000;
  });
}
