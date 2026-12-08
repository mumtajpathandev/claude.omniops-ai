import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize, directRolesOf, rolesOf, type Action, type Principal, type Role } from '../src/index.ts';

const mk = (role: Role, extra: Partial<Principal> = {}): Principal => ({ id: `u-${role}`, tenantId: 't1', role, ...extra });
const ctx = { tenantId: 't1' };
const ok = (p: Principal, a: Action, c = ctx) => authorize(p, a, c).allowed;

// Appendix F, row by row (ACC-014, ROL-008).
test('Appendix F: level-based rows', () => {
  const rows: Array<[Action, boolean[]]> = [
    ['view', [true, true, true, true, true]],
    ['evidence.request', [false, true, true, true, true]],
    ['pr.request', [false, true, true, true, true]],
    ['stale.initiate', [false, false, true, true, true]],
    ['stale.protect', [false, false, true, true, true]],
    ['stale.approve', [false, false, false, false, true]],
    ['stale.unlock', [false, false, false, false, true]],
    ['stale.revoke', [false, false, false, false, true]],
    ['view.share', [false, false, true, true, true]],
    ['schedule.edit', [false, false, false, true, true]],
    ['data.define', [false, false, false, false, true]],
  ];
  const roles: Role[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
  for (const [action, expected] of rows) {
    roles.forEach((r, i) => assert.equal(ok(mk(r), action), expected[i], `${action} for ${r}`));
  }
});

test('rule-based approvals ignore level (DEC-03)', () => {
  assert.equal(ok(mk('L5'), 'pr.approve'), false);
  assert.equal(ok(mk('L1', { repoReviewer: true }), 'pr.approve'), true);
  assert.equal(ok(mk('L5'), 'dep.approve'), false);
  assert.equal(ok(mk('L2', { deployApprover: true }), 'dep.approve'), true);
});

test('requester cannot approve their own PR or deployment', () => {
  const p = mk('L3', { repoReviewer: true, deployApprover: true });
  assert.equal(authorize(p, 'pr.approve', { tenantId: 't1', requestedById: p.id }).allowed, false);
  assert.equal(authorize(p, 'dep.approve', { tenantId: 't1', requestedById: p.id }).allowed, false);
});

test('agent control needs the administrator permission at any level', () => {
  assert.equal(ok(mk('L5'), 'agent.control'), false);
  assert.equal(ok(mk('L1', { agentAdmin: true }), 'agent.control'), true);
});

test('audit read needs the Auditor role (ROL-005)', () => {
  assert.equal(ok(mk('L5'), 'audit.read'), false);
  assert.equal(ok(mk('L1', { auditor: true }), 'audit.read'), true);
});

test('self-approval of stale requests is denied (GOV-003)', () => {
  const l5 = mk('L5');
  const r = authorize(l5, 'stale.approve', { tenantId: 't1', initiatorId: l5.id });
  assert.equal(r.allowed, false);
  assert.equal(!r.allowed && r.code, 'SELF_APPROVAL');
});

test('a principal can never act on another tenant (ARC-007, ARC-011)', () => {
  const actions: Action[] = ['view', 'stale.approve', 'data.define', 'tenant.config', 'tenant.identity', 'tenant.admins', 'mcp.submit', 'mcp.review', 'audit.read', 'pr.request'];
  for (const a of actions) {
    const r = authorize(mk('L5', { auditor: true, agentAdmin: true, repoReviewer: true, roles: ['tenant-super-admin'] }), a, { tenantId: 't2' });
    assert.equal(r.allowed, false, a);
    assert.equal(!r.allowed && r.code, 'TENANT_MISMATCH');
  }
});

test('tenant settings need a tenant administrator at any level; administrators are managed by the super administrator only (ROL-009)', () => {
  assert.equal(ok(mk('L5'), 'tenant.config'), false, 'being L5 is not enough');
  assert.equal(ok(mk('L1', { roles: ['tenant-admin'] }), 'tenant.config'), true);
  assert.equal(ok(mk('L1', { roles: ['tenant-super-admin'] }), 'tenant.config'), true);
  assert.equal(ok(mk('L5', { roles: ['tenant-admin'] }), 'tenant.admins'), false);
  assert.equal(ok(mk('L1', { roles: ['tenant-super-admin'] }), 'tenant.admins'), true);
  const r = authorize(mk('L5'), 'tenant.admins', ctx);
  assert.equal(!r.allowed && r.code, 'NEEDS_SUPER_ADMIN');
});

test('MCP registry: L4+ or the MCP dashboard administrator submits; only a different administrator reviews (MCP-005, MCP-006)', () => {
  assert.equal(ok(mk('L3'), 'mcp.submit'), false);
  assert.equal(ok(mk('L4'), 'mcp.submit'), true);
  assert.equal(ok(mk('L1', { roles: ['tenant-admin'] }), 'mcp.submit'), true);
  assert.equal(ok(mk('L1', { roles: ['tenant-super-admin'] }), 'mcp.submit'), true);
  assert.equal(ok(mk('L5'), 'mcp.review'), false, 'level alone is not enough');
  assert.equal(ok(mk('L1', { roles: ['data-import-admin'] }), 'mcp.review'), false, 'another admin role does not help');
  assert.equal(ok(mk('L1', { roles: ['mcp-dashboard-admin'] }), 'mcp.review'), true);
  const admin = mk('L2', { roles: ['tenant-admin'] });
  assert.equal(ok(admin, 'mcp.review'), true);
  const self = authorize(admin, 'mcp.review', { tenantId: 't1', initiatorId: admin.id });
  assert.equal(!self.allowed && self.code, 'SELF_APPROVAL');
});

test('ROL-012: a person can hold several roles; each opens only its own door', () => {
  const p = mk('L2', { roles: ['mcp-dashboard-admin', 'data-import-admin'] });
  assert.equal(ok(p, 'mcp.review'), true);
  assert.equal(ok(p, 'import.submit'), true);
  assert.equal(ok(p, 'tenant.config'), false, 'neither includes tenant administration');
  assert.equal(ok(p, 'agent.control'), false);
  assert.equal(ok(p, 'stale.approve'), false, 'roles never raise the level');
  assert.equal(ok(mk('L3'), 'import.submit'), false);
  assert.equal(ok(mk('L4'), 'import.submit'), true);
});

test('ROL-013: a tenant administrator includes the MCP and data-import administrator roles; the super administrator includes the tenant administrator', () => {
  const admin = mk('L1', { roles: ['tenant-admin'] });
  for (const a of ['mcp.review', 'import.submit', 'tenant.config'] as Action[]) assert.equal(ok(admin, a), true, a);
  assert.equal(ok(admin, 'tenant.admins'), false);
  assert.equal(ok(admin, 'agent.control'), false, 'agent operations stay separate');
  const sup = mk('L1', { roles: ['tenant-super-admin'] });
  assert.deepEqual([...rolesOf(sup)].sort(), ['data-import-admin', 'mcp-dashboard-admin', 'tenant-admin', 'tenant-super-admin']);
  assert.equal(ok(sup, 'tenant.config'), true);
  assert.deepEqual(directRolesOf(mk('L1', { roles: ['auditor'], auditor: true, agentAdmin: true })).sort(), ['agent-admin', 'auditor']);
});

test('ROL-012: administrator roles are granted by the super administrator; other roles by a tenant administrator', () => {
  const grant = (p: Principal, role: Parameters<typeof authorize>[2]['role']) => authorize(p, 'roles.grant', { tenantId: 't1', ...(role ? { role } : {}) });
  const admin = mk('L1', { roles: ['tenant-admin'] });
  const sup = mk('L1', { roles: ['tenant-super-admin'] });
  assert.equal(grant(admin, 'mcp-dashboard-admin').allowed, true);
  assert.equal(grant(admin, 'auditor').allowed, true);
  assert.equal(grant(admin, 'tenant-admin').allowed, false);
  const r = grant(admin, 'tenant-super-admin'); assert.equal(!r.allowed && r.code, 'NEEDS_SUPER_ADMIN');
  assert.equal(grant(sup, 'tenant-admin').allowed, true);
  assert.equal(grant(sup, 'tenant-super-admin').allowed, true);
  const n = grant(mk('L5'), 'auditor'); assert.equal(!n.allowed && n.code, 'NEEDS_TENANT_ADMIN');
  assert.equal(grant(admin, undefined).allowed, true, 'no role named means an ordinary one');
});

test('IDN-001: sign-in and directory settings need a tenant administrator at any level (DEC-22)', () => {
  assert.equal(ok(mk('L5'), 'tenant.identity'), false, 'being L5 is not enough');
  assert.equal(ok(mk('L5', { auditor: true, agentAdmin: true }), 'tenant.identity'), false);
  assert.equal(ok(mk('L1', { roles: ['tenant-admin'] }), 'tenant.identity'), true);
  assert.equal(ok(mk('L1', { roles: ['tenant-super-admin'] }), 'tenant.identity'), true);
  const r = authorize(mk('L5'), 'tenant.identity', ctx);
  assert.equal(!r.allowed && r.code, 'NEEDS_TENANT_ADMIN');
});
