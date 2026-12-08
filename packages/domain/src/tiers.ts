/**
 * Service tiers and the standard each tier must meet (MASTER-PRD TIR-001 to TIR-010).
 * Tier 0 is the most critical. A system meets its tier's standard only when every criterion passes.
 * Missing evidence is "unknown", never a pass (PRN-002).
 */
export type Tier = 0 | 1 | 2 | 3;
export const TIERS: readonly Tier[] = [0, 1, 2, 3];

export interface SystemFacts {
  id: string; name: string; tier: Tier; team: string;
  ownerAssigned: boolean; onCall: boolean; monitoring: boolean;
  /** Days since the runbook was last reviewed; null when there is no runbook. */
  runbookReviewedDays: number | null;
  /** Availability target and measured availability over the SLO window, in percent. Null when not measured. */
  sloTarget: number | null; sloActual: number | null;
  /** Days since the last disaster recovery test, and whether it met the recovery time target. Null when never tested. */
  drTestedDays: number | null; drMetRto: boolean | null;
  /** Days since a backup was last restored in a test; null when never. */
  restoreTestedDays: number | null;
  /** Critical vulnerabilities past their fix deadline. Null when not scanned. */
  criticalOverdue: number | null;
  /** Days since the last security review; null when never. */
  securityReviewDays: number | null;
}

export type CriterionId = 'owner' | 'monitoring' | 'oncall' | 'runbook' | 'slo' | 'dr' | 'restore' | 'patching' | 'security';
export type Status = 'pass' | 'fail' | 'unknown';
export interface CheckResult { id: CriterionId; label: string; status: Status; detail: string }

/** What each tier must show, and how fresh the proof must be (days). */
export const STANDARD: Record<Tier, Partial<Record<CriterionId, number | true>>> = {
  0: { owner: true, monitoring: true, oncall: true, runbook: 90, slo: true, dr: 180, restore: 90, patching: true, security: 365 },
  1: { owner: true, monitoring: true, oncall: true, runbook: 180, slo: true, dr: 365, restore: 180, patching: true },
  2: { owner: true, monitoring: true, runbook: 365, restore: 365 },
  3: { owner: true, monitoring: true },
};

const LABELS: Record<CriterionId, string> = {
  owner: 'Has an owner', monitoring: 'Monitored', oncall: 'Has on-call cover', runbook: 'Runbook reviewed in time', slo: 'Meets its availability target',
  dr: 'Disaster recovery tested in time and met its recovery time', restore: 'Backup restore tested in time', patching: 'No critical fixes overdue', security: 'Security review in time',
};

const fresh = (days: number | null, limit: number, what: string): { status: Status; detail: string } =>
  days === null ? { status: 'unknown', detail: `No ${what} on record.` }
    : days <= limit ? { status: 'pass', detail: `${days} days ago, limit ${limit}.` }
      : { status: 'fail', detail: `${days} days ago, limit ${limit}.` };

export function evaluate(s: SystemFacts): CheckResult[] {
  const std = STANDARD[s.tier];
  const out: CheckResult[] = [];
  for (const id of Object.keys(std) as CriterionId[]) {
    const limit = std[id]!;
    let r: { status: Status; detail: string };
    switch (id) {
      case 'owner': r = s.ownerAssigned ? { status: 'pass', detail: 'An owner is assigned.' } : { status: 'fail', detail: 'No owner is assigned.' }; break;
      case 'monitoring': r = s.monitoring ? { status: 'pass', detail: 'Monitoring is in place.' } : { status: 'fail', detail: 'No monitoring.' }; break;
      case 'oncall': r = s.onCall ? { status: 'pass', detail: 'On-call rota exists.' } : { status: 'fail', detail: 'No on-call rota.' }; break;
      case 'runbook': r = fresh(s.runbookReviewedDays, limit as number, 'runbook'); break;
      case 'slo':
        r = s.sloActual === null || s.sloTarget === null ? { status: 'unknown', detail: 'Availability is not measured.' }
          : s.sloActual >= s.sloTarget ? { status: 'pass', detail: `${s.sloActual}% against a target of ${s.sloTarget}%.` }
            : { status: 'fail', detail: `${s.sloActual}% against a target of ${s.sloTarget}%.` };
        break;
      case 'dr': {
        const f = fresh(s.drTestedDays, limit as number, 'disaster recovery test');
        r = f.status === 'pass' && s.drMetRto === false ? { status: 'fail', detail: `Tested ${s.drTestedDays} days ago but missed the recovery time target.` } : f;
        break;
      }
      case 'restore': r = fresh(s.restoreTestedDays, limit as number, 'restore test'); break;
      case 'patching':
        r = s.criticalOverdue === null ? { status: 'unknown', detail: 'Not scanned.' }
          : s.criticalOverdue === 0 ? { status: 'pass', detail: 'None overdue.' } : { status: 'fail', detail: `${s.criticalOverdue} past the fix deadline.` };
        break;
      case 'security': r = fresh(s.securityReviewDays, limit as number, 'security review'); break;
    }
    out.push({ id, label: LABELS[id], ...r });
  }
  return out;
}

export const meetsStandard = (s: SystemFacts): boolean => evaluate(s).every((c) => c.status === 'pass');

export interface TierRollup {
  tier: Tier; systems: number; meeting: number; pct: number;
  /** Systems failing at least one criterion, and systems with only unknowns as the gap. */
  failing: number; unproven: number;
  /** How many systems fail each criterion. */
  gaps: Partial<Record<CriterionId, number>>;
}

export function rollup(systems: SystemFacts[]): TierRollup[] {
  return TIERS.map((tier) => {
    const mine = systems.filter((s) => s.tier === tier);
    const r: TierRollup = { tier, systems: mine.length, meeting: 0, pct: 0, failing: 0, unproven: 0, gaps: {} };
    for (const s of mine) {
      const res = evaluate(s);
      if (res.every((c) => c.status === 'pass')) r.meeting++;
      else if (res.some((c) => c.status === 'fail')) r.failing++;
      else r.unproven++;
      for (const c of res) if (c.status !== 'pass') r.gaps[c.id] = (r.gaps[c.id] ?? 0) + 1;
    }
    r.pct = mine.length ? Math.round((r.meeting / mine.length) * 1000) / 10 : 0;
    return r;
  });
}

/** Share of systems at a tier that have a runbook reviewed within its limit; the CXO's runbook coverage figure (TIR-007). */
export function runbookCoverage(systems: SystemFacts[]): { tier: Tier; withRunbook: number; inDate: number; systems: number }[] {
  return TIERS.map((tier) => {
    const mine = systems.filter((s) => s.tier === tier);
    const limit = STANDARD[tier].runbook;
    return {
      tier, systems: mine.length, withRunbook: mine.filter((s) => s.runbookReviewedDays !== null).length,
      inDate: mine.filter((s) => s.runbookReviewedDays !== null && (limit === undefined || s.runbookReviewedDays <= (limit as number))).length,
    };
  });
}
