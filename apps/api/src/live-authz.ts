import { ROLE_RANK, authorize, hasRole, type Action, type Decision, type Principal, allow, deny } from '@omniops/domain';

/**
 * The team rules of TEAM-015, which packages/domain's authorize does not hold yet. Editing a team needs L4 or above or a tenant administrator;
 * confirming needs that team's lead, or the same. Everything else goes through authorize, the one place that decides (ROL-008).
 */
export function teamEdit(p: Principal): Decision {
  return ROLE_RANK[p.role] >= 4 || hasRole(p, 'tenant-admin') ? allow() : deny('ROLE_TOO_LOW', `Changing a team record needs L4 or above, or a tenant administrator. You are ${p.role}.`);
}
export function teamConfirm(p: Principal, team?: { leadId: string | null }): Decision {
  if (team && team.leadId === p.id) return allow();
  return ROLE_RANK[p.role] >= 4 || hasRole(p, 'tenant-admin') ? allow() : deny('ROLE_TOO_LOW', `Confirming a team needs that team's lead, L4 or above, or a tenant administrator. You are ${p.role}.`);
}

const SUMMARY: Action[] = [
  'view', 'evidence.request', 'pr.request', 'stale.initiate', 'stale.protect', 'stale.approve', 'stale.reject', 'stale.unlock', 'stale.revoke', 'agent.control', 'view.share',
  'data.define', 'schedule.edit', 'tenant.config', 'tenant.identity', 'tenant.admins', 'import.submit', 'import.approve', 'mcp.submit', 'mcp.review', 'program.delegate', 'program.confirm', 'audit.read',
];
/** What this person may do in general, as booleans, so the screen can hide controls. The server decides every request again. */
export function permissionSummary(p: Principal): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const a of SUMMARY) out[a] = authorize(p, a, { tenantId: p.tenantId }).allowed;
  out['roles.grant'] = authorize(p, 'roles.grant', { tenantId: p.tenantId, role: 'tenant-admin' }).allowed || authorize(p, 'roles.grant', { tenantId: p.tenantId, role: 'auditor' }).allowed;
  out['team.edit'] = teamEdit(p).allowed;
  out['team.confirm'] = teamConfirm(p).allowed;
  out['cost.accept'] = ROLE_RANK[p.role] >= 3;
  return out;
}
