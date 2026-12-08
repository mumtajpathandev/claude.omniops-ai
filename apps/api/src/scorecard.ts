import { programRollup, rollup as tierRollup, type Initiative, type InitiativeStatus, type SystemFacts, type Tier } from '@omniops/domain';
import type { TypeDefinition } from '@omniops/catalog';
import type { ExecutiveFacts } from '@omniops/notify';
import type { Store } from './store.ts';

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

function readers(store: Store, tenantId: string, t: TypeDefinition | undefined): Reader[] {
  if (!t) return [];
  const rows: Rows = store.listManaged(tenantId, t.id);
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
export function computeScorecard(store: Store, tenantId: string, nowMs: number): { scorecard: Scorecard; detail: ScorecardDetail } | null {
  const types = store.listTypes(tenantId);
  const of = (family: string) => types.find((t) => t.family === family);
  const sysType = of(FAMILY.systems), costType = of(FAMILY.costs), initType = of(FAMILY.initiatives);
  if (!sysType && !costType && !initType) return null;
  const today = new Date(nowMs).toISOString().slice(0, 10);

  const systems: SystemFacts[] = [];
  for (const r of readers(store, tenantId, sysType)) {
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
  const tiers = tierRollup(systems);

  // Spend is the most recent month that has cost lines, against that month's budget.
  const lines = readers(store, tenantId, costType);
  const latest = lines.reduce((m, r) => (r('Month') > m ? r('Month') : m), '');
  const thisMonth = lines.filter((r) => r('Month') === latest);
  const spend = thisMonth.length
    ? { total: thisMonth.reduce((a, r) => a + (num(r('Monthly cost')) ?? 0), 0), budget: thisMonth.reduce((a, r) => a + (num(r('Monthly budget')) ?? 0), 0) }
    : null;

  const initiatives: Initiative[] = readers(store, tenantId, initType).map((r) => {
    const kind = KINDS.find((k) => k === r('Kind').toLowerCase()) ?? 'other';
    const status = STATUSES.find((s) => s === r('Status').toLowerCase()) ?? 'proposed';
    return {
      id: r('Initiative ID'), title: r('Title'), kind, team: r('Team'), ownerId: r('Owner') || null, dueDate: r('Due date') || null,
      targetMonthly: num(r('Target monthly saving')) ?? 0, verifiedMonthly: num(r('Verified monthly saving')), status,
    };
  });
  const program = initType ? programRollup(initiatives, today) : null;
  // programRollup counts what is overdue; asking it about one initiative at a time says which ones, without a second definition of "overdue".
  const overdue = initiatives.filter((i) => programRollup([i], today).overdue > 0)
    .map((i) => ({ id: i.id, title: i.title, dueDate: i.dueDate!, ...(i.ownerId ? { owner: i.ownerId } : {}) }));

  const scorecard: Scorecard = {
    spend,
    saving: program ? { verified: program.verified, target: program.target } : null,
    tiers: tiers.filter((t) => t.tier <= 1 && t.systems > 0).map((t) => ({ tier: t.tier as 0 | 1, systems: t.systems, meeting: t.meeting })),
    overdue,
  };
  return { scorecard, detail: { asOf: new Date(nowMs).toISOString(), systems: systems.length, tiers, program } };
}

/** Recomputes the scorecard and stores it for the executive digest. A tenant with none of the data keeps what it had. Returns whether it wrote. */
export function refreshScorecard(store: Store, tenantId: string, nowMs: number): boolean {
  const c = computeScorecard(store, tenantId, nowMs);
  if (!c) return false;
  store.putScorecard(tenantId, c.scorecard);
  return true;
}

/** What GET /v1/scorecard returns: the stored figures the digest uses, plus the detail behind them. */
export function scorecardView(store: Store, tenantId: string, nowMs: number): Scorecard & { detail: ScorecardDetail | null } {
  const c = computeScorecard(store, tenantId, nowMs);
  const stored = store.getScorecard(tenantId) ?? c?.scorecard ?? { spend: null, saving: null, tiers: [], overdue: [] };
  return { ...stored, detail: c?.detail ?? null };
}
