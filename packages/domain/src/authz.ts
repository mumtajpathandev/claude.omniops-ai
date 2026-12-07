import { ROLE_RANK, allow, deny, type Decision, type Principal } from './types.ts';

/** One entry per row of the authorization matrix (MASTER-PRD Appendix F). */
export type Action =
  | 'view'
  | 'evidence.request'
  | 'pr.request'
  | 'stale.initiate'
  | 'stale.protect'
  | 'stale.approve'
  | 'stale.reject'
  | 'stale.withdraw'
  | 'stale.unlock'
  | 'stale.revoke'
  | 'pr.approve'
  | 'dep.approve'
  | 'agent.control'
  | 'view.share'
  | 'data.define'
  | 'schedule.edit'
  | 'tenant.config'
  | 'tenant.admins'
  | 'audit.read';

export interface AuthzContext {
  /** Tenant that owns the target record. A principal can never act across tenants (ARC-007). */
  tenantId: string;
  /** Who started the thing being decided (GOV-003). */
  initiatorId?: string;
  /** Who requested a pull request or deployment (separation of duties). */
  requestedById?: string;
}

/**
 * The single place that decides who may do what. API handlers and workflows call this;
 * the UI may hide controls but never decides (ROL-008).
 */
export function authorize(p: Principal, action: Action, ctx: AuthzContext): Decision {
  if (p.tenantId !== ctx.tenantId) {
    return deny('TENANT_MISMATCH', 'This record belongs to another tenant.');
  }
  const r = ROLE_RANK[p.role];
  const needs = (min: number, what: string): Decision =>
    r >= min ? allow() : deny('ROLE_TOO_LOW', `${what} needs L${min} or above. You are ${p.role}.`);

  switch (action) {
    case 'view':
      return allow();
    case 'evidence.request':
    case 'pr.request':
      return needs(2, 'This action');
    case 'stale.initiate':
    case 'stale.protect':
      return needs(3, 'Stale governance');
    case 'stale.approve':
    case 'stale.reject': {
      if (r < 5) return deny('ROLE_TOO_LOW', `Only an L5 can decide stale requests. You are ${p.role}.`);
      if (ctx.initiatorId && ctx.initiatorId === p.id) {
        return deny('SELF_APPROVAL', 'You started this request, so a different L5 must decide it.');
      }
      return allow();
    }
    case 'stale.withdraw':
      return ctx.initiatorId === p.id ? allow() : deny('NOT_INITIATOR', 'Only the person who started the request can withdraw it.');
    case 'stale.unlock':
    case 'stale.revoke':
      return needs(5, 'Unlocking or revoking');
    case 'pr.approve':
    case 'dep.approve': {
      if (ctx.requestedById && ctx.requestedById === p.id) {
        return deny('SELF_APPROVAL', 'You requested this, so someone else must approve it.');
      }
      const has = action === 'pr.approve' ? p.repoReviewer : p.deployApprover;
      return has
        ? allow()
        : deny('NOT_RULE_APPROVER', action === 'pr.approve'
            ? 'Pull request approval follows the repository rule, not your level.'
            : 'Deployment approval follows the CI/CD environment rule, not your level.');
    }
    case 'agent.control':
      return p.agentAdmin ? allow() : deny('NEEDS_AGENT_ADMIN', 'Needs the agent operations administrator permission.');
    case 'view.share':
      return needs(3, 'Sharing a view');
    case 'schedule.edit':
      return needs(4, 'Changing schedules');
    case 'data.define':
      return needs(5, 'This change');
    case 'tenant.config':
      return p.tenantAdmin || p.superAdmin ? allow() : deny('NEEDS_TENANT_ADMIN', 'Changing tenant settings needs the tenant administrator role.');
    case 'tenant.admins':
      return p.superAdmin ? allow() : deny('NEEDS_SUPER_ADMIN', 'Only the tenant super administrator can manage administrators.');
    case 'audit.read':
      return p.auditor ? allow() : deny('NOT_AUDITOR', 'Reading the audit log needs the Auditor role.');
  }
}
