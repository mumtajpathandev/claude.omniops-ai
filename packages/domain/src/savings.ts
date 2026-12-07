import { fail, okResult, type Result } from './types.ts';
import type { StaleRecord } from './stale.ts';

/**
 * FIN rules: potential and realized savings are different things and are never added together (DAT-003).
 * There is intentionally no function here that returns a combined total.
 */
export interface PotentialSaving { tenantId: string; assetId: string; monthlyCost: number; monthlySaving: number; basis: string }
export interface RealizedEntry { tenantId: string; assetId: string; monthly: number; billingEvidenceRef: string; verifiedAt: string }

/** Potential savings exist only for L5-approved stale assets (GOV, FIN). */
export function potentialFor(rec: StaleRecord, cost: { monthlyCost: number; monthlySaving: number; basis: string }): Result<PotentialSaving> {
  if (rec.state !== 'APPROVED_STALE') return fail('NOT_APPROVED', 'Potential savings come only from L5-approved stale assets.');
  if (rec.needsReview) return fail('NEEDS_REVIEW', 'Evidence changed after approval; review before counting savings.');
  if (cost.monthlySaving < 0 || cost.monthlySaving > cost.monthlyCost) return fail('BAD_AMOUNT', 'Saving must be between zero and the monthly cost.');
  return okResult({ tenantId: rec.tenantId, assetId: rec.assetId, ...cost });
}

/** Realized savings are only recorded with billing evidence. */
export function realized(e: RealizedEntry): Result<RealizedEntry> {
  if (!e.billingEvidenceRef.trim()) return fail('NO_BILLING_EVIDENCE', 'Realized savings need billing evidence.');
  if (e.monthly <= 0) return fail('BAD_AMOUNT', 'Realized savings must be positive.');
  return okResult(e);
}

export interface SavingsSummary { potentialMonthly: number; realizedMonthly: number }
/** Two separate numbers, never one. */
export function summarize(potential: PotentialSaving[], realizedEntries: RealizedEntry[], tenantId: string): SavingsSummary {
  return {
    potentialMonthly: potential.filter((p) => p.tenantId === tenantId).reduce((a, p) => a + p.monthlySaving, 0),
    realizedMonthly: realizedEntries.filter((r) => r.tenantId === tenantId).reduce((a, r) => a + r.monthly, 0),
  };
}
