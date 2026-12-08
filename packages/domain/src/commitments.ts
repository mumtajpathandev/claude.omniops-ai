/**
 * Commitment coverage (MASTER-PRD FUT-006, release 1.1) and the cost recommendation record (CMT-001 to CMT-014).
 * Everything here is advisory: OmniOps never buys, changes or cancels a commitment (SCP-001). A person does that in the cloud console.
 * Estimates are estimates. They are never added to realized savings, which only a billing-confirmed initiative produces (FIN-003, PRN-013).
 */
import type { Initiative } from './program.ts';

export type CommitmentKind = 'reservation' | 'savings-plan' | 'committed-use';
export type PaymentOption = 'no-upfront' | 'partial-upfront' | 'all-upfront';
export type Confidence = 'low' | 'medium' | 'high';

/** What a family's eligible spend looked like, one sample per day, at on-demand prices, in dollars. */
export interface FamilyUsage { family: string; samples: number[] }
/** An existing commitment. `monthlyCommit` is the on-demand value it covers each month; `usedMonthly` is the part actually used. */
export interface Commitment { id: string; family: string; kind: CommitmentKind; monthlyCommit: number; usedMonthly: number; endDate: string }

const finite = (xs: number[]) => xs.filter((x) => Number.isFinite(x) && x >= 0);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct1 = (n: number) => Math.round(n * 10) / 10;
const money = (n: number) => Math.round(n * 100) / 100;

/** Steady usage is the lowest level seen in the window, not the average: the average would count peaks that a commitment cannot rely on. */
export function steadyBaseline(samples: number[]): number {
  const s = finite(samples);
  return s.length ? Math.min(...s) : 0;
}
const averageOf = (samples: number[]) => { const s = finite(samples); return s.length ? sum(s) / s.length : 0; };

/** Monthly (30-day) steady spend for a family: the minimum daily sample scaled to a month. */
export const steadyMonthly = (u: FamilyUsage): number => money(steadyBaseline(u.samples) * 30);

export interface FamilyCoverage {
  family: string; steadyMonthly: number; committedMonthly: number; usedMonthly: number;
  /** Committed spend divided by eligible steady spend; null when there is no steady spend to cover. Can pass 100 when over-committed. */
  coveragePct: number | null; utilizationPct: number | null;
  uncoveredMonthly: number; overCommitted: boolean;
}

export function familyCoverage(usage: FamilyUsage[], commitments: Commitment[]): FamilyCoverage[] {
  const families = [...new Set([...usage.map((u) => u.family), ...commitments.map((c) => c.family)])].sort();
  return families.map((family) => {
    const u = usage.find((x) => x.family === family);
    const cs = commitments.filter((c) => c.family === family);
    const steady = u ? steadyMonthly(u) : 0;
    const committed = money(sum(cs.map((c) => c.monthlyCommit)));
    const used = money(sum(cs.map((c) => c.usedMonthly)));
    return {
      family, steadyMonthly: steady, committedMonthly: committed, usedMonthly: used,
      coveragePct: steady > 0 ? pct1((committed / steady) * 100) : null,
      utilizationPct: committed > 0 ? pct1((used / committed) * 100) : null,
      uncoveredMonthly: money(Math.max(0, steady - committed)),
      overCommitted: committed > steady,
    };
  });
}

export interface CoverageSummary { steadyMonthly: number; committedMonthly: number; coveragePct: number | null; utilizationPct: number | null; uncoveredMonthly: number; wastedMonthly: number }

/** Roll the families up. `wastedMonthly` is committed spend that went unused, at the commitment's own (discounted) value. */
export function coverageSummary(rows: FamilyCoverage[]): CoverageSummary {
  const steady = sum(rows.map((r) => r.steadyMonthly)), committed = sum(rows.map((r) => r.committedMonthly)), used = sum(rows.map((r) => r.usedMonthly));
  return {
    steadyMonthly: money(steady), committedMonthly: money(committed),
    coveragePct: steady > 0 ? pct1((committed / steady) * 100) : null,
    utilizationPct: committed > 0 ? pct1((used / committed) * 100) : null,
    uncoveredMonthly: money(sum(rows.map((r) => r.uncoveredMonthly))),
    wastedMonthly: money(Math.max(0, committed - used)),
  };
}

/** A purchase someone could make. `discountPct` is the quoted discount against on-demand, which OmniOps has not confirmed against a contract. */
export interface CandidateCommitment {
  id: string; family: string; kind: CommitmentKind; termMonths: 12 | 36; payment: PaymentOption;
  /** On-demand value the purchase would cover each month. It is cut back to the uncovered steady baseline. */
  monthlyCommit: number; discountPct: number;
}

export interface SavingEstimate { isEstimate: true; monthly: number; annual: number; confidence: Confidence; assumptions: string[] }
export interface CommitmentRisk {
  level: 'low' | 'medium' | 'high'; fallPct: number;
  /** On-demand value of the commitment left unused if steady usage fell by `fallPct`. */
  strandedMonthly: number; netMonthlyAfterFall: number;
  /** What the buyer is bound to pay over the whole term. */
  lockInTotal: number; breakEvenUtilizationPct: number;
}
export interface CommitmentRecommendation {
  candidateId: string; family: string; kind: CommitmentKind; termMonths: 12 | 36; payment: PaymentOption;
  /** What would change: the on-demand value to commit, after sizing to the uncovered steady baseline. */
  commitMonthly: number; sized: boolean; discountPct: number;
  estimate: SavingEstimate;
  /** Months until cash paid on this commitment drops below what on-demand would have cost; 0 with no upfront payment, null when there is no saving. */
  breakEvenMonths: number | null;
  risk: CommitmentRisk; baselineMonthly: number; sampleCount: number;
}
export type CommitmentResult = { ok: true; recommendation: CommitmentRecommendation } | { ok: false; code: string; message: string };
const fail = (code: string, message: string): CommitmentResult => ({ ok: false, code, message });

const UPFRONT: Record<PaymentOption, number> = { 'no-upfront': 0, 'partial-upfront': 0.5, 'all-upfront': 1 };
export const DEFAULT_FALL_PCT = 20;

export function confidenceFor(samples: number[]): Confidence {
  const s = finite(samples), avg = averageOf(s), steadiness = avg > 0 ? steadyBaseline(s) / avg : 0;
  if (s.length >= 90 && steadiness >= 0.8) return 'high';
  if (s.length >= 30 && steadiness >= 0.5) return 'medium';
  return 'low';
}

/** Months until cumulative cash paid on the commitment falls below what on-demand would have cost for the same usage. */
export function breakEvenMonths(payment: PaymentOption, termMonths: number, discountPct: number): number | null {
  if (!(discountPct > 0) || discountPct >= 100) return null;
  const pay = 1 - discountPct / 100, share = UPFRONT[payment];
  const upfront = share * termMonths * pay, monthlyAfter = (1 - share) * pay;
  return Math.round((upfront / (1 - monthlyAfter)) * 10) / 10;
}

/**
 * Estimate one purchase against the family's steady usage. The result is an estimate with its assumptions, never a saving
 * (PRN-013). Sizing never goes above the uncovered steady baseline.
 */
export function recommend(c: CandidateCommitment, usage: FamilyUsage, existing: Commitment[], fallPct = DEFAULT_FALL_PCT): CommitmentResult {
  if (usage.family !== c.family) return fail('FAMILY_MISMATCH', 'The usage history is for a different family than the purchase.');
  if (!(c.monthlyCommit > 0)) return fail('SIZE_INVALID', 'Enter a monthly commitment above zero.');
  if (!(c.discountPct > 0 && c.discountPct < 100)) return fail('DISCOUNT_INVALID', 'Enter the quoted discount, above 0 and below 100 percent.');
  const samples = finite(usage.samples);
  if (!samples.length) return fail('NO_USAGE', 'There is no usage history to size a commitment from.');
  const baseline = steadyMonthly(usage);
  const already = sum(existing.filter((e) => e.family === c.family).map((e) => e.monthlyCommit));
  const uncovered = Math.max(0, baseline - already);
  if (uncovered <= 0) return fail('ALREADY_COVERED', 'Steady usage is already fully covered, so there is nothing safe to add.');
  const commit = money(Math.min(c.monthlyCommit, uncovered)), d = c.discountPct / 100;
  const monthly = money(commit * d);
  const fall = Math.max(0, Math.min(100, fallPct));
  const usageAfter = baseline * (1 - fall / 100);
  const stranded = money(Math.min(commit, Math.max(0, already + commit - usageAfter)));
  const net = money(monthly - stranded);
  const confidence = confidenceFor(usage.samples);
  const assumptions = [
    `Steady usage is the lowest of ${samples.length} daily samples (${money(baseline)} a month), not the average.`,
    `The quoted discount of ${c.discountPct}% against on-demand is taken as given. It is not checked against a contract.`,
    `Usage stays at or above the steady level for the ${c.termMonths}-month term.`,
    'Sized to the uncovered steady baseline only, so peaks stay on-demand.',
    `Payment option: ${c.payment}. Taxes and credits are not modelled.`,
  ];
  return {
    ok: true,
    recommendation: {
      candidateId: c.id, family: c.family, kind: c.kind, termMonths: c.termMonths, payment: c.payment,
      commitMonthly: commit, sized: commit < c.monthlyCommit, discountPct: c.discountPct,
      estimate: { isEstimate: true, monthly: monthly, annual: money(monthly * 12), confidence, assumptions },
      breakEvenMonths: breakEvenMonths(c.payment, c.termMonths, c.discountPct),
      risk: {
        level: net < 0 ? 'high' : stranded > 0 ? 'medium' : 'low', fallPct: fall,
        strandedMonthly: stranded, netMonthlyAfterFall: net,
        lockInTotal: money(commit * (1 - d) * c.termMonths), breakEvenUtilizationPct: pct1((1 - d) * 100),
      },
      baselineMonthly: baseline, sampleCount: samples.length,
    },
  };
}

export interface ExpiringCommitment { id: string; family: string; kind: CommitmentKind; endDate: string; daysLeft: number; status: 'expiring' | 'lapsed'; utilizationPct: number | null; advice: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = (iso: string): number => (ISO.test(iso) ? Date.parse(iso + 'T00:00:00Z') / 864e5 : NaN);
export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** Commitments ending within `withinDays` (default 90), soonest first. Ones already past their end date are kept and marked lapsed. */
export function expiringCommitments(list: Commitment[], today: string, withinDays = 90): ExpiringCommitment[] {
  const out: ExpiringCommitment[] = [];
  for (const c of list) {
    const daysLeft = daysBetween(today, c.endDate);
    if (!Number.isFinite(daysLeft) || daysLeft > withinDays) continue;
    const util = c.monthlyCommit > 0 ? pct1((c.usedMonthly / c.monthlyCommit) * 100) : null;
    const low = util !== null && util < 80;
    out.push({
      id: c.id, family: c.family, kind: c.kind, endDate: c.endDate, daysLeft, status: daysLeft < 0 ? 'lapsed' : 'expiring', utilizationPct: util,
      advice: low ? 'Used below 80%. Check the size before renewing, then renew or let it end in the cloud console.' : 'Renew as it is, or let it end, in the cloud console. OmniOps does not do it.',
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Estimates and realized savings are returned side by side and never summed (PRN-013). */
export function commitmentSavingsView(recs: CommitmentRecommendation[], realizedMonthly: number): { estimatedMonthly: number; realizedMonthly: number; label: string } {
  return { estimatedMonthly: money(sum(recs.map((r) => r.estimate.monthly))), realizedMonthly, label: 'Estimated and realized savings are separate measures and are never added together.' };
}

/* ---------- cost recommendation record (CMT-008 to CMT-014): generic, separate from engineering recommendations (ENG-002) ---------- */
export type CostRecKind = 'commitment' | 'rightsize' | 'idle' | 'storage-tier';
export type CostRecStatus = 'proposed' | 'accepted' | 'deferred' | 'rejected' | 'handed-out';
export type CostRecAction = 'accept' | 'defer' | 'reject' | 'hand-out';
export interface CostRecLogEntry { at: string; by: string; action: CostRecAction | 'reopen'; note: string }
export interface CostRecommendation {
  id: string; kind: CostRecKind; title: string; scope: string;
  evidence: string[]; assumptions: string[]; confidence: Confidence;
  estimate: { isEstimate: true; monthly: number };
  ownerId: string | null; status: CostRecStatus; expiresAt: string;
  deferredUntil: string | null; initiativeId: string | null; log: CostRecLogEntry[];
}
export type CostRecResult = { ok: true; rec: CostRecommendation } | { ok: false; code: string; message: string };
const recFail = (code: string, message: string): CostRecResult => ({ ok: false, code, message });

export interface DecideInput { action: CostRecAction; by: string; level: number; at: string; reason?: string; until?: string; ownerId?: string; initiativeId?: string; canDelegate?: boolean }

/**
 * Move a cost recommendation. Accepting needs L3 or above; handing out needs the right to hand out cost work (PRG-002).
 * A decision is a record only: it never changes cloud resources (SCP-001).
 */
export function decideCostRec(r: CostRecommendation, i: DecideInput): CostRecResult {
  const reason = (i.reason ?? '').trim();
  const log = (action: CostRecLogEntry['action'], note: string): CostRecLogEntry[] => [{ at: i.at, by: i.by, action, note }, ...r.log];
  if (r.status === 'rejected' || r.status === 'handed-out') return recFail('BAD_STATE', `A recommendation that is ${r.status} is closed.`);
  if (i.at > r.expiresAt) return recFail('EXPIRED', 'This recommendation has expired. Ask for a fresh one from current usage.');
  switch (i.action) {
    case 'accept':
      if (i.level < 3) return recFail('LEVEL_REQUIRED', 'Accepting a cost recommendation needs L3 or above.');
      if (r.status === 'accepted') return recFail('BAD_STATE', 'It is already accepted.');
      return { ok: true, rec: { ...r, status: 'accepted', ownerId: r.ownerId ?? i.by, deferredUntil: null, log: log('accept', reason || 'Accepted as advice. Nothing is bought by OmniOps.') } };
    case 'defer':
      if (r.status === 'accepted') return recFail('BAD_STATE', 'An accepted recommendation cannot be deferred.');
      if (!ISO.test(i.until ?? '')) return recFail('DATE_REQUIRED', 'Choose the date to look at it again.');
      if ((i.until as string) <= i.at) return recFail('DATE_INVALID', 'The date to look again must be after today.');
      return { ok: true, rec: { ...r, status: 'deferred', deferredUntil: i.until as string, log: log('defer', `${reason || 'Deferred'} until ${i.until}.`) } };
    case 'reject':
      if (!reason) return recFail('REASON_REQUIRED', 'Say why it is being rejected.');
      return { ok: true, rec: { ...r, status: 'rejected', deferredUntil: null, log: log('reject', reason) } };
    case 'hand-out':
      if (r.status !== 'accepted') return recFail('BAD_STATE', 'Only an accepted recommendation can be handed out as an initiative.');
      if (!i.canDelegate) return recFail('DELEGATE_REQUIRED', 'Handing out cost work needs L4 or above, or a tenant administrator.');
      if (!i.initiativeId) return recFail('INITIATIVE_REQUIRED', 'Create the initiative first.');
      return { ok: true, rec: { ...r, status: 'handed-out', initiativeId: i.initiativeId, log: log('hand-out', `Initiative ${i.initiativeId} created.`) } };
  }
}

/** A deferred recommendation returns to the queue once its date has come. */
export function reopenDue(list: CostRecommendation[], today: string): CostRecommendation[] {
  return list.map((r) => (r.status === 'deferred' && r.deferredUntil !== null && r.deferredUntil <= today
    ? { ...r, status: 'proposed' as const, deferredUntil: null, log: [{ at: today, by: 'System', action: 'reopen' as const, note: 'The deferral date has passed.' }, ...r.log] } : r));
}

const INITIATIVE_KIND: Record<CostRecKind, Initiative['kind']> = { commitment: 'commitment', rightsize: 'rightsize', idle: 'stale', 'storage-tier': 'other' };
/** The initiative a handed-out recommendation becomes. Its target comes from an estimate, so it stays unverified until billing confirms it (PRG-004). */
export function initiativeFromCostRec(r: CostRecommendation, team: string, id: string): Initiative {
  return { id, title: r.title, kind: INITIATIVE_KIND[r.kind], team, ownerId: null, dueDate: null, targetMonthly: r.estimate.monthly, verifiedMonthly: null, status: 'proposed', note: `From cost recommendation ${r.id}. The target is an estimate.` };
}

export const costRecIsExpired = (r: CostRecommendation, today: string): boolean => today > r.expiresAt;
export const openCostRecs = (list: CostRecommendation[]): CostRecommendation[] => list.filter((r) => r.status === 'proposed' || r.status === 'deferred');
