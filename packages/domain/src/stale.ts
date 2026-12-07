import { authorize } from './authz.ts';
import { auditEvent } from './audit.ts';
import { ROLE_RANK, fail, okResult, type AuditEvent, type Principal, type Result, type Role } from './types.ts';

/** MASTER-PRD 5.2. Stale is a governance label only; no resource is ever touched (GOV-002). */
export type StaleState = 'UNASSESSED' | 'CANDIDATE' | 'PENDING_L5_APPROVAL' | 'APPROVED_STALE' | 'PROTECTED_NOT_STALE';

export interface StaleRecord {
  tenantId: string;
  assetId: string;
  state: StaleState;
  initiatorId?: string;
  /** Level of the person who started it. A tenant administrator may decide an L5's request (GOV-004). */
  initiatorRole?: Role;
  deciderId?: string;
  reason?: string;
  /** Hash of the evidence the current request or approval is bound to (DAT-022). */
  evidenceHash?: string;
  /** Set when approved evidence later changed: needs review, not silently stale (DAT-022). */
  needsReview?: boolean;
}

export interface Transition { record: StaleRecord; event: AuditEvent }

const done = (r: StaleRecord, p: Principal, action: string, detail: string, now: Date): Result<Transition> =>
  okResult({ record: r, event: auditEvent(r.tenantId, p.id, action, r.assetId, detail, now) });

/** GOV-001, GOV-003, GOV-004. */
export function initiate(
  rec: StaleRecord, actor: Principal, a: { reason: string; evidenceHash: string; eligibleApproverIds: string[] }, now: Date,
): Result<Transition> {
  const d = authorize(actor, 'stale.initiate', { tenantId: rec.tenantId });
  if (!d.allowed) return fail(d.code, d.reason);
  if (!a.reason.trim()) return fail('REASON_REQUIRED', 'A reason is required.');
  if (rec.state !== 'CANDIDATE' && rec.state !== 'UNASSESSED') {
    return fail('BAD_STATE', `A request cannot start from ${rec.state}.`);
  }
  if (ROLE_RANK[actor.role] === 5) {
    const others = a.eligibleApproverIds.filter((id) => id !== actor.id);
    if (others.length < 1) {
      return fail('NO_APPROVER', 'Nobody else can approve this: it needs another L5 or a tenant administrator. A single L5 may start a request, but someone else must decide it.');
    }
  }
  return done({ ...rec, state: 'PENDING_L5_APPROVAL', initiatorId: actor.id, initiatorRole: actor.role, reason: a.reason, evidenceHash: a.evidenceHash, deciderId: undefined, needsReview: false }, actor, 'stale.initiate', a.reason, now);
}

/** GOV-002. The evidence must be unchanged since the request (DAT-022). */
export function approve(rec: StaleRecord, actor: Principal, currentEvidenceHash: string, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.approve', { tenantId: rec.tenantId, ...(rec.initiatorId ? { initiatorId: rec.initiatorId } : {}), ...(rec.initiatorRole ? { initiatorRole: rec.initiatorRole } : {}) });
  if (!d.allowed) return fail(d.code, d.reason);
  if (rec.state !== 'PENDING_L5_APPROVAL') return fail('BAD_STATE', `Nothing to approve in state ${rec.state}.`);
  if (rec.evidenceHash !== currentEvidenceHash) {
    return fail('EVIDENCE_CHANGED', 'The evidence changed since this request was made. It must be started again.');
  }
  return done({ ...rec, state: 'APPROVED_STALE', deciderId: actor.id }, actor, 'stale.approve', 'Approved as stale', now);
}

export function reject(rec: StaleRecord, actor: Principal, reason: string, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.reject', { tenantId: rec.tenantId, ...(rec.initiatorId ? { initiatorId: rec.initiatorId } : {}), ...(rec.initiatorRole ? { initiatorRole: rec.initiatorRole } : {}) });
  if (!d.allowed) return fail(d.code, d.reason);
  if (rec.state !== 'PENDING_L5_APPROVAL') return fail('BAD_STATE', `Nothing to reject in state ${rec.state}.`);
  if (!reason.trim()) return fail('REASON_REQUIRED', 'A reason is required.');
  return done({ ...rec, state: 'CANDIDATE', deciderId: actor.id, reason }, actor, 'stale.reject', reason, now);
}

export function withdraw(rec: StaleRecord, actor: Principal, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.withdraw', { tenantId: rec.tenantId, ...(rec.initiatorId ? { initiatorId: rec.initiatorId } : {}), ...(rec.initiatorRole ? { initiatorRole: rec.initiatorRole } : {}) });
  if (!d.allowed) return fail(d.code, d.reason);
  if (rec.state !== 'PENDING_L5_APPROVAL') return fail('BAD_STATE', `Nothing to withdraw in state ${rec.state}.`);
  return done({ ...rec, state: 'CANDIDATE' }, actor, 'stale.withdraw', 'Withdrawn by initiator', now);
}

/** GOV-005. Removes the asset from candidates and from potential savings. */
export function protect(rec: StaleRecord, actor: Principal, justification: string, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.protect', { tenantId: rec.tenantId });
  if (!d.allowed) return fail(d.code, d.reason);
  if (!justification.trim()) return fail('REASON_REQUIRED', 'A justification is required.');
  if (rec.state === 'PROTECTED_NOT_STALE') return fail('BAD_STATE', 'Already protected.');
  return done({ ...rec, state: 'PROTECTED_NOT_STALE', reason: justification, deciderId: actor.id, needsReview: false }, actor, 'stale.protect', justification, now);
}

/** GOV-006, DEC-01. */
export function unlock(rec: StaleRecord, actor: Principal, justification: string, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.unlock', { tenantId: rec.tenantId });
  if (!d.allowed) return fail(d.code, d.reason);
  if (rec.state !== 'PROTECTED_NOT_STALE') return fail('BAD_STATE', 'Only a protected asset can be unlocked.');
  if (!justification.trim()) return fail('REASON_REQUIRED', 'A justification is required.');
  return done({ ...rec, state: 'UNASSESSED', reason: justification, deciderId: actor.id }, actor, 'stale.unlock', justification, now);
}

export function revoke(rec: StaleRecord, actor: Principal, reason: string, now: Date): Result<Transition> {
  const d = authorize(actor, 'stale.revoke', { tenantId: rec.tenantId });
  if (!d.allowed) return fail(d.code, d.reason);
  if (rec.state !== 'APPROVED_STALE') return fail('BAD_STATE', 'Only an approved stale asset can be revoked.');
  if (!reason.trim()) return fail('REASON_REQUIRED', 'A reason is required.');
  return done({ ...rec, state: 'CANDIDATE', reason, deciderId: actor.id }, actor, 'stale.revoke', reason, now);
}

/**
 * DAT-022. Called by the platform when evidence behind a record changes.
 * Pending requests are invalidated; approved ones are flagged for review, never silently kept or dropped.
 */
export function onEvidenceChanged(rec: StaleRecord, newEvidenceHash: string, now: Date): Transition | null {
  if (rec.evidenceHash === newEvidenceHash) return null;
  if (rec.state === 'PENDING_L5_APPROVAL') {
    const next: StaleRecord = { ...rec, state: 'CANDIDATE', evidenceHash: newEvidenceHash, reason: 'Evidence changed; request invalidated' };
    return { record: next, event: auditEvent(rec.tenantId, 'system', 'stale.invalidate', rec.assetId, 'Evidence changed', now) };
  }
  if (rec.state === 'APPROVED_STALE') {
    const next: StaleRecord = { ...rec, needsReview: true, evidenceHash: newEvidenceHash };
    return { record: next, event: auditEvent(rec.tenantId, 'system', 'stale.review-needed', rec.assetId, 'Evidence changed after approval', now) };
  }
  return null;
}
