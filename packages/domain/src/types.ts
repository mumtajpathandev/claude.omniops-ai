/** Shared domain types. Requirement IDs refer to docs/prd/MASTER-PRD.md. */
export type Role = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export const ROLE_RANK: Record<Role, number> = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5 };

/**
 * Named permission roles. A person has one level (L1 to L5) and any number of these (ROL-012).
 * Roles are separate from levels: holding one never raises a level, and no role bypasses separation of duties.
 */
export const ROLE_NAMES = [
  'tenant-super-admin', 'tenant-admin', 'mcp-dashboard-admin', 'data-import-admin',
  'agent-admin', 'auditor', 'repo-reviewer', 'deploy-approver',
] as const;
export type RoleName = (typeof ROLE_NAMES)[number];
/** A role that includes others, so one grant is enough (ROL-013). */
export const IMPLIES: Partial<Record<RoleName, RoleName[]>> = {
  'tenant-super-admin': ['tenant-admin'],
  'tenant-admin': ['mcp-dashboard-admin', 'data-import-admin'],
};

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
  /** Named permission roles this person holds (ROL-012). */
  roles?: RoleName[];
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

const LEGACY: [keyof Principal, RoleName][] = [['agentAdmin', 'agent-admin'], ['auditor', 'auditor'], ['repoReviewer', 'repo-reviewer'], ['deployApprover', 'deploy-approver']];

/** The roles a person was given directly, with no implied ones added. */
export function directRolesOf(p: Principal): RoleName[] {
  return [...new Set([...(p.roles ?? []), ...LEGACY.filter(([k]) => p[k]).map(([, r]) => r)])];
}
/** Every role a person holds, including the ones a role includes. */
export function rolesOf(p: Principal): Set<RoleName> {
  const all = new Set<RoleName>(directRolesOf(p));
  for (const r of [...all]) for (const i of IMPLIES[r] ?? []) all.add(i);
  for (const r of [...all]) for (const i of IMPLIES[r] ?? []) all.add(i); // two levels deep is enough: super admin to admin to the rest
  return all;
}
export const hasRole = (p: Principal, r: RoleName): boolean => rolesOf(p).has(r);
