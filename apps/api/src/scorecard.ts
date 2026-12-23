import { programRollup, rollup as tierRollup, type Initiative, type InitiativeStatus, type SystemFacts, type Tier } from '@omniops/domain';
import type { TypeDefinition } from '@omniops/catalog';
import type { ExecutiveFacts } from '@omniops/notify';
import type { TenantStorage } from './storage/types.ts';
import { KEYS, type InitiativeRecord, type SystemRecord } from './live-sample.ts';

/**
 * The executive scorecard, computed on the server from what the tenant has imported (SMP-004, SMP-005).
 * Nothing here decides a tier, a pass or an overdue date: it reads the imported values and hands them to the
 * domain functions (tierRollup, programRollup), the same ones the screens use (TIR-005, PRG-004, EXE-001).
 *
 * Which imported type is which is decided by its family: `systems`, `costs` and `initiatives`. Columns are found by name.
 */
export type Scorecard = Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'>;

export const FAMILY = { systems: 'systems', costs: 'costs', initiatives: 'initiatives' } as const;

/** Criticality sets the tier a system is held to (TIR-001). */
export const CRITICALITY_TIER: Record<string, Tier> = { critical: 0, high: 1, medium: 2, low: 3 };
const STATUSES: readonly InitiativeStatus[] = ['proposed', 'assigned', 'in-progress', 'delivered', 'verified', 'cancelled'];
const KINDS: readonly Initiative['kind'][] = ['stale', 'rightsize', 'commitment', 'other'];

type Rows = { key: string; values: Record<string, string> }[];
/** One imported row, read by column name. A blank or missing value is an empty string. */
type Reader = (name: string) => string;

async function readers(st: TenantStorage, t: TypeDefinition | undefined): Promise<Reader[]> {
  if (!t) return [];
  const rows: Rows = await st.listManaged(t.id);
  const idOf = new Map(t.fields.map((f) => [f.name.toLowerCase(), f.id]));
  // The identity column is the row's key, not one of its values.
  return rows.map((r) => (name: string) => { const id = idOf.get(name.toLowerCase()) ?? ''; return id === t.identityKey[0] ? r.key : (r.values[id] ?? ''); });
}
/** Blank is "not measured", never zero (PRN-002). */
const num = (s: string): number | null => (s === '' || !Number.isFinite(Number(s)) ? null : Number(s));

export interface ScorecardDetail {
  asOf: string;
  systems: number;
  tiers: ReturnType<typeof tierRollup>;
  program: ReturnType<typeof programRollup> | null;
}

/** The scorecard and its detail, or null when the tenant has imported none of the three kinds of data. */
export async function computeScorecard(st: TenantStorage, nowMs: number): Promise<{ scorecard: Scorecard; detail: ScorecardDetail } | null> {
  const types = await st.listTypes();
  const of = (family: string) => types.find((t) => t.family === family);
  const sysType = of(FAMILY.systems), costType = of(FAMILY.costs), initType = of(FAMILY.initiatives);
  // The signed-in app keeps its own live records (APP-015, APP-016); they stand in when nothing of that kind was imported.
  const liveSystems = sysType ? [] : (await st.listConfigByPrefix<SystemRecord>(KEYS.system)).map((r) => r.value);
  const liveInitiatives = initType ? [] : (await st.listConfigByPrefix<InitiativeRecord>(KEYS.initiative)).map((r) => r.value);
  if (!sysType && !costType && !initType && !liveSystems.length && !liveInitiatives.length) return null;
  const today = new Date(nowMs).toISOString().slice(0, 10);

  const systems: SystemFacts[] = [];
  for (const r of await readers(st, sysType)) {
    const tier = CRITICALITY_TIER[r('Criticality').toLowerCase()];
    if (tier === undefined) continue; // not tiered, so no standard to measure against
    const rto = r('DR met RTO');
    systems.push({
      id: r('System ID'), name: r('Name'), tier, team: r('Team'),
      ownerAssigned: r('Owner') !== '', onCall: r('On-call') === 'yes', monitoring: r('Monitoring') === 'yes',
      runbookReviewedDays: num(r('Runbook age days')), sloTarget: num(r('SLO target')), sloActual: num(r('SLO actual')),
      drTestedDays: num(r('DR test age days')), drMetRto: rto === '' ? null : rto === 'yes', restoreTestedDays: num(r('Restore test age days')),
      criticalOverdue: num(r('Overdue critical fixes')), securityReviewDays: num(r('Security review age days')),
    });
  }
  for (const l of liveSystems) systems.push({ id: l.id, name: l.name, tier: l.tier, team: l.team, ...l.facts });
  const tiers = tierRollup(systems);

  // Spend is the most recent month that has cost lines, against that month's budget.
  const lines = await readers(st, costType);
  const latest = lines.reduce((m, r) => (r('Month') > m ? r('Month') : m), '');
  const thisMonth = lines.filter((r) => r('Month') === latest);
  const spend = thisMonth.length
    ? { total: thisMonth.reduce((a, r) => a + (num(r('Monthly cost')) ?? 0), 0), budget: thisMonth.reduce((a, r) => a + (num(r('Monthly budget')) ?? 0), 0) }
    : null;

  const initiatives: Initiative[] = (await readers(st, initType)).map((r) => {
    const kind = KINDS.find((k) => k === r('Kind').toLowerCase()) ?? 'other';
    const status = STATUSES.find((s) => s === r('Status').toLowerCase()) ?? 'proposed';
    return {
      id: r('Initiative ID'), title: r('Title'), kind, team: r('Team'), ownerId: r('Owner') || null, dueDate: r('Due date') || null,
      targetMonthly: num(r('Target monthly saving')) ?? 0, verifiedMonthly: num(r('Verified monthly saving')), status,
    };
  });
  for (const l of liveInitiatives) initiatives.push(l);
  const program = initType || liveInitiatives.length ? programRollup(initiatives, today) : null;
  // programRollup counts what is overdue; asking it about one initiative at a time says which ones, without a second definition of "overdue".
  const overdue = initiatives.filter((i) => programRollup([i], today).overdue > 0)
    .map((i) => ({ id: i.id, title: i.title, dueDate: i.dueDate!, ...(i.ownerId ? { owner: i.ownerId } : {}) }));

  const scorecard: Scorecard = {
    spend,
    saving: program ? { verified: program.verified, target: program.target } : null,
    tiers: tiers.filter((t) => t.tier <= 1 && t.systems > 0).map((t) => ({ tier: t.tier as 0 | 1, systems: t.systems, meeting: t.meeting })),
    overdue,
  };
  // Spend stays unknown (null) without cost lines: a system's monthly cost is not spend against a budget, so none is invented.
  return { scorecard, detail: { asOf: new Date(nowMs).toISOString(), systems: systems.length, tiers, program } };
}

/** Recomputes the scorecard and stores it for the executive digest. A tenant with none of the data keeps what it had. Returns whether it wrote. */
export async function refreshScorecard(st: TenantStorage, nowMs: number): Promise<boolean> {
  const c = await computeScorecard(st, nowMs);
  if (!c) return false;
  await st.putScorecard(c.scorecard);
  return true;
}

/** What GET /v1/scorecard returns: the stored figures the digest uses, plus the detail behind them. */
export async function scorecardView(st: TenantStorage, nowMs: number): Promise<Scorecard & { detail: ScorecardDetail | null }> {
  const c = await computeScorecard(st, nowMs);
  const stored = (await st.getScorecard()) ?? c?.scorecard ?? { spend: null, saving: null, tiers: [], overdue: [] };
  return { ...stored, detail: c?.detail ?? null };
}
