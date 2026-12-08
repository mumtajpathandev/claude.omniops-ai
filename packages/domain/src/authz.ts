import { ROLE_RANK, allow, deny, hasRole, type Decision, type Principal, type Role, type RoleName } from './types.ts';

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
  | 'tenant.identity'
  | 'tenant.admins'
  | 'roles.grant'
  | 'import.submit'
  | 'import.approve'
  | 'mcp.submit'
  | 'mcp.review'
  | 'program.delegate'
  | 'program.confirm'
  | 'audit.read';

export interface AuthzContext {
  /** Tenant that owns the target record. A principal can never act across tenants (ARC-007). */
  tenantId: string;
  /** Who started the thing being decided (GOV-003). */
  initiatorId?: string;
  /** Level of the person who started the request. A tenant administrator can only decide a request started by an L5 (GOV-004). */
  initiatorRole?: Role;
  /** The role being granted or revoked, for roles.grant. */
  role?: RoleName;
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
      // An L5 decides any request. A tenant administrator can decide a request an L5 started, so a single L5 is never stuck (GOV-004).
      if (r < 5 && !(hasRole(p, 'tenant-admin') && ctx.initiatorRole === 'L5')) {
        return deny('ROLE_TOO_LOW', `Only an L5 can decide stale requests, or a tenant administrator for a request an L5 started. You are ${p.role}.`);
      }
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
      const has = hasRole(p, action === 'pr.approve' ? 'repo-reviewer' : 'deploy-approver');
      return has
        ? allow()
        : deny('NOT_RULE_APPROVER', action === 'pr.approve'
            ? 'Pull request approval follows the repository rule, not your level.'
            : 'Deployment approval follows the CI/CD environment rule, not your level.');
    }
    case 'agent.control':
      return hasRole(p, 'agent-admin') ? allow() : deny('NEEDS_AGENT_ADMIN', 'Needs the agent operations administrator permission.');
    case 'view.share':
      return needs(3, 'Sharing a view');
    case 'schedule.edit':
      return needs(4, 'Changing schedules');
    case 'data.define':
      return needs(5, 'This change');
    case 'tenant.config':
      return hasRole(p, 'tenant-admin') ? allow() : deny('NEEDS_TENANT_ADMIN', 'Changing tenant settings needs the tenant administrator role.');
    case 'tenant.identity':
      return hasRole(p, 'tenant-admin') ? allow() : deny('NEEDS_TENANT_ADMIN', 'Changing sign-in and directory settings needs the tenant administrator role.');
    case 'tenant.admins':
      return hasRole(p, 'tenant-super-admin') ? allow() : deny('NEEDS_SUPER_ADMIN', 'Only the tenant super administrator can manage administrators.');
    case 'roles.grant':
      // Administrator roles are handed out by the super administrator; every other role by a tenant administrator (ROL-012).
      return ctx.role === 'tenant-admin' || ctx.role === 'tenant-super-admin'
        ? (hasRole(p, 'tenant-super-admin') ? allow() : deny('NEEDS_SUPER_ADMIN', 'Only the tenant super administrator can give or remove administrator roles.'))
        : (hasRole(p, 'tenant-admin') ? allow() : deny('NEEDS_TENANT_ADMIN', 'Giving a role needs the tenant administrator role.'));
    case 'import.submit':
      return r >= 4 || hasRole(p, 'data-import-admin') ? allow() : deny('ROLE_TOO_LOW', `Submitting a bulk upload needs L4 or above, or the data import administrator role. You are ${p.role}.`);
    case 'import.approve':
      // Only an L5 or a tenant administrator approves an upload, and never the person who submitted it (DAT-034).
      if (r < 5 && !hasRole(p, 'tenant-admin')) return deny('ROLE_TOO_LOW', `Approving a bulk upload needs L5 or a tenant administrator. You are ${p.role}.`);
      return ctx.initiatorId && ctx.initiatorId === p.id ? deny('SELF_APPROVAL', 'You submitted this upload, so someone else must approve it.') : allow();
    case 'mcp.submit':
      return r >= 4 || hasRole(p, 'mcp-dashboard-admin') ? allow() : deny('ROLE_TOO_LOW', `Registering an MCP needs L4 or above, or the MCP dashboard administrator role. You are ${p.role}.`);
    case 'mcp.review': {
      if (!hasRole(p, 'mcp-dashboard-admin')) return deny('NEEDS_MCP_ADMIN', 'Reviewing an MCP needs the MCP dashboard administrator role.');
      return ctx.initiatorId && ctx.initiatorId === p.id ? deny('SELF_APPROVAL', 'You submitted this MCP, so a different administrator must review it.') : allow();
    }
    case 'program.delegate':
      return r >= 4 || hasRole(p, 'tenant-admin') ? allow() : deny('ROLE_TOO_LOW', `Handing out a cost-reduction initiative needs L4 or above, or a tenant administrator. You are ${p.role}.`);
    case 'program.confirm':
      // A saving counts as realized only when someone other than the person doing the work confirms it against billing (FIN-003, PRG-004).
      if (r < 5) return deny('ROLE_TOO_LOW', `Confirming a verified saving needs an L5. You are ${p.role}.`);
      return ctx.initiatorId && ctx.initiatorId === p.id ? deny('SELF_APPROVAL', 'You own this initiative, so someone else must confirm its saving.') : allow();
    case 'audit.read':
      return hasRole(p, 'auditor') ? allow() : deny('NOT_AUDITOR', 'Reading the audit log needs the Auditor role.');
  }
}
