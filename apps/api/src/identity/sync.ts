import { randomUUID } from 'node:crypto';
import { auditEvent, type AuditEvent } from '@omniops/domain';
import type { StorageRouter } from '../storage/router.ts';
import type { TenantStorage } from '../storage/types.ts';
import type { DirectoryReader } from './mappers.ts';
import type { LeaverNote, People } from './people.ts';
import type { IdentitySettings, SyncRun } from './types.ts';

export interface SyncEnv {
  /** This tenant's storage, asked of the router once for the whole run (DBR-004). */
  st: TenantStorage; people: People; now: () => Date; audit: (st: TenantStorage, e: AuditEvent) => Promise<void>;
  readerFor: (s: IdentitySettings) => DirectoryReader | null;
  /** Tenants with a run in progress, so two never overlap. */
  running: Set<string>;
}
const RUN = 'idp-run:';
const STATE = 'identity-sync-state';
/** If more than this share of the people a source gave us would leave in one run, nothing is applied until an administrator confirms. A broken filter must not remove a whole company. */
export const LEAVER_BRAKE = 0.25;
const KEEP_RUNS = 30;

export const listRuns = async (st: TenantStorage): Promise<SyncRun[]> => (await st.listConfigByPrefix<SyncRun>(RUN)).map((r) => r.value).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

/**
 * Reads the tenant's directory and applies adds, changes and leavers (IDN-009, ROL-015). Every run reads everything, so someone missing from the source is a leaver;
 * the run records when the directory was last known good (the watermark, JOB-011 language) and a failed or held run never advances it.
 * Idempotent: running twice on the same data changes nothing the second time.
 */
export async function runDirectorySync(env: SyncEnv, tenantId: string, opts: { force?: boolean; trigger?: 'manual' | 'schedule' } = {}): Promise<SyncRun> {
  const { st } = env;
  const s = await st.getConfig<IdentitySettings>('identity-settings');
  const kind = s?.directory.kind ?? 'none';
  const started = env.now();
  const state = await st.getConfig<{ lastSuccessAt: string }>(STATE);
  const run: SyncRun = {
    runId: `sync-${started.toISOString()}-${randomUUID().slice(0, 6)}`, tenantId, kind, mode: 'full', trigger: opts.trigger ?? 'manual',
    startedAt: started.toISOString(), finishedAt: started.toISOString(), status: 'succeeded', watermark: state?.lastSuccessAt ?? null,
    counts: { read: 0, added: 0, changed: 0, unchanged: 0, left: 0, guests: 0 }, errors: [], leavers: [],
  };
  const finish = async (status: SyncRun['status']): Promise<SyncRun> => {
    run.status = status; run.finishedAt = env.now().toISOString();
    if (status !== 'skipped') {
      await st.putConfig(RUN + run.runId, run);
      for (const old of (await st.listConfigByPrefix<SyncRun>(RUN)).sort((a, b) => b.value.startedAt.localeCompare(a.value.startedAt)).slice(KEEP_RUNS)) await st.deleteConfig(old.key);
    }
    if (status === 'succeeded') await st.putConfig(STATE, { lastSuccessAt: run.startedAt });
    return run;
  };
  const reader = s ? env.readerFor(s) : null;
  if (!s || !reader) { run.errors.push(kind === 'scim' ? 'SCIM is pushed by the identity provider; there is nothing to pull.' : 'No directory source is set up.'); return await finish('skipped'); }
  if (env.running.has(tenantId)) { run.errors.push('A sync for this organisation is already running.'); return await finish('skipped'); }
  env.running.add(tenantId);
  try {
    let read: Awaited<ReturnType<DirectoryReader['read']>>;
    try { read = await reader.read(); }
    catch (e) {
      const msg = (e as Error).message;
      run.errors.push(msg);
      await env.audit(st, auditEvent(tenantId, `identity:${kind}`, 'identity.sync-failed', kind, `Directory sync failed and nothing was changed: ${msg}`.slice(0, 500), env.now()));
      return await finish('failed');
    }
    const incoming = new Map(read.people.map((p) => [(p.email ?? p.userName).toLowerCase(), p]));
    const people = [...incoming.values()];
    run.counts.read = people.length; run.counts.guests = read.guests;
    const live = people.filter((p) => p.active);
    const idsOf = (list: typeof people) => new Set(list.flatMap((p) => [p.userName.toLowerCase(), ...(p.email ? [p.email.toLowerCase()] : [])]));
    const seen = idsOf(people); const liveIds = idsOf(live);
    const has = (ids: Set<string>, p: { userName: string; email?: string | undefined }) => ids.has(p.userName.toLowerCase()) || (!!p.email && ids.has(p.email.toLowerCase()));
    const owned = (await env.people.list(st)).filter((p) => p.active && p.sources.includes(kind));
    // Missing from the source, or still there but switched off: both are leavers.
    const absent = owned.filter((p) => !has(seen, p));
    const departing = owned.filter((p) => !has(liveIds, p)).length;
    if (!live.length && owned.length) { run.errors.push(`The directory returned nobody, but ${owned.length} people came from it. Nothing was changed. Check the connection and filters, then run again.`); return await finish('held'); }
    if (!opts.force && owned.length >= 4 && departing / owned.length > LEAVER_BRAKE) {
      run.errors.push(`${departing} of ${owned.length} people would lose access. That is more than ${Math.round(LEAVER_BRAKE * 100)}%, so nothing was changed. If this is right, run the sync again and confirm.`);
      return await finish('held');
    }
    const leavers: LeaverNote[] = [];
    for (const p of people) {
      const r = await env.people.upsert(st, tenantId, s, { externalId: p.externalId, userName: p.userName, ...(p.email ? { email: p.email } : {}), displayName: p.displayName,
        title: p.title ?? '', manager: p.manager ?? '', department: p.department ?? '', groups: p.groups, active: p.active }, kind);
      if (r.outcome === 'rejected') run.errors.push(r.reason!);
      else if (r.outcome === 'added' || r.outcome === 'reactivated') run.counts.added++;
      else if (r.outcome === 'changed') run.counts.changed++;
      else if (r.outcome === 'left') { run.counts.left++; leavers.push(r.leaver!); }
      else run.counts.unchanged++;
    }
    for (const p of absent) { leavers.push(await env.people.deactivate(st, p, kind)); run.counts.left++; }
    run.leavers = leavers.map((l) => l.name).slice(0, 50);
    await env.people.announceLeavers(st, tenantId, kind, leavers);
    return await finish('succeeded');
  } finally { env.running.delete(tenantId); }
}

/** Tenants whose pull sync is due: a source is set, and the last run (of any kind) started more than the interval ago. Reads each active tenant through the router, in its own context. */
export async function dueTenants(router: StorageRouter, nowMs: number): Promise<string[]> {
  const out: string[] = [];
  for (const t of await router.tenantsWithConfig('identity-settings')) {
    const st = await router.forTenant(t);
    const s = (await st.getConfig<IdentitySettings>('identity-settings'))!;
    if (s.directory.kind === 'none' || s.directory.kind === 'scim') continue;
    const last = (await listRuns(st))[0];
    if (!last || nowMs - Date.parse(last.startedAt) >= s.directory.syncIntervalMinutes * 60_000) out.push(t);
  }
  return out;
}
