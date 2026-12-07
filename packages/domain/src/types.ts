/** Shared domain types. Requirement IDs refer to docs/prd/MASTER-PRD.md. */
export type Role = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export const ROLE_RANK: Record<Role, number> = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5 };

export interface Principal {
  id: string;
  tenantId: string;
  role: Role;
  /** Where notifications are sent (NTF-004). */
  email?: string;
  /** Customer repository rule: may approve pull requests (DEC-03). */
  repoReviewer?: boolean;
  /** Customer CI/CD environment rule: may approve deployments (DEC-03). */
  deployApprover?: boolean;
  /** Agent operations administrator permission, independent of level (Appendix F). */
  agentAdmin?: boolean;
  /** Tenant administrator: one of many per tenant; manages tenant settings (ROL-009). */
  tenantAdmin?: boolean;
  /** Tenant super administrator: exactly one per tenant; also manages the administrators (ROL-009). */
  superAdmin?: boolean;
  /** Auditor role: read-only over audit and decisions (ROL-005). */
  auditor?: boolean;
}

export type Decision = { allowed: true } | { allowed: false; code: string; reason: string };
export const allow = (): Decision => ({ allowed: true });
export const deny = (code: string, reason: string): Decision => ({ allowed: false, code, reason });

export type Result<T> = { ok: true; value: T } | { ok: false; code: string; reason: string };
export const okResult = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (code: string, reason: string): Result<never> => ({ ok: false, code, reason });

export interface AuditEvent {
  id: string;
  tenantId: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}
