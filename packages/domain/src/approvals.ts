import { createHash } from 'node:crypto';
import { authorize } from './authz.ts';
import { auditEvent } from './audit.ts';
import { fail, okResult, type AuditEvent, type Principal, type Result } from './types.ts';

/** Stable JSON with sorted keys, so equal payloads always hash equally. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(o[k])).join(',') + '}';
}
export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
export const hashOf = (v: unknown): string => sha256(canonicalJson(v));

export type ApprovalKind = 'stale' | 'pr' | 'deployment';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'INVALIDATED';

/** API-003: an approval binds to an immutable payload and evidence snapshot, and expires. */
export interface ApprovalRequest {
  id: string;
  tenantId: string;
  kind: ApprovalKind;
  targetIds: string[];
  payloadHash: string;
  evidenceHash: string;
  initiatorId: string;
  expiresAt: string;
  status: ApprovalStatus;
  deciderId?: string;
  decidedAt?: string;
  reason?: string;
}

export function createApproval(
  a: { id: string; tenantId: string; kind: ApprovalKind; targetIds: string[]; payload: unknown; evidence: unknown; initiatorId: string; ttlHours: number },
  now: Date,
): ApprovalRequest {
  return {
    id: a.id, tenantId: a.tenantId, kind: a.kind, targetIds: [...a.targetIds],
    payloadHash: hashOf(a.payload), evidenceHash: hashOf(a.evidence), initiatorId: a.initiatorId,
    expiresAt: new Date(now.getTime() + a.ttlHours * 3_600_000).toISOString(), status: 'PENDING',
  };
}

const actionFor = (k: ApprovalKind): 'stale.approve' | 'pr.approve' | 'dep.approve' => (k === 'stale' ? 'stale.approve' : k === 'pr' ? 'pr.approve' : 'dep.approve');

/**
 * Decide an approval. Fails closed: expired, tampered payload, changed evidence,
 * self-approval and missing rule-based permission all stop it.
 */
export function decide(
  req: ApprovalRequest, actor: Principal, outcome: 'APPROVED' | 'REJECTED',
  current: { payload: unknown; evidence: unknown; reason?: string }, now: Date,
): Result<{ request: ApprovalRequest; event: AuditEvent }> {
  const d = authorize(actor, actionFor(req.kind), { tenantId: req.tenantId, initiatorId: req.initiatorId, requestedById: req.initiatorId });
  if (!d.allowed) return fail(d.code, d.reason);
  if (req.status !== 'PENDING') return fail('NOT_PENDING', `This request is already ${req.status}.`);
  if (now.getTime() >= Date.parse(req.expiresAt)) {
    return okResult(finish(req, actor, 'EXPIRED', 'Expired before a decision', now));
  }
  if (hashOf(current.payload) !== req.payloadHash) return fail('PAYLOAD_CHANGED', 'The request was changed after it was made.');
  if (hashOf(current.evidence) !== req.evidenceHash) {
    return okResult(finish(req, actor, 'INVALIDATED', 'Evidence changed since the request', now));
  }
  if (outcome === 'REJECTED' && !current.reason?.trim()) return fail('REASON_REQUIRED', 'A reason is required to reject.');
  return okResult(finish(req, actor, outcome, current.reason ?? outcome, now));
}

function finish(req: ApprovalRequest, actor: Principal, status: ApprovalStatus, reason: string, now: Date) {
  const request: ApprovalRequest = { ...req, status, deciderId: actor.id, decidedAt: now.toISOString(), reason };
  return { request, event: auditEvent(req.tenantId, actor.id, `approval.${status.toLowerCase()}`, req.id, reason, now) };
}
