import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize, type Action, type Principal, type Role } from '../src/index.ts';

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
  const actions: Action[] = ['view', 'stale.approve', 'data.define', 'tenant.config', 'tenant.admins', 'audit.read', 'pr.request'];
  for (const a of actions) {
    const r = authorize(mk('L5', { auditor: true, agentAdmin: true, repoReviewer: true, tenantAdmin: true, superAdmin: true }), a, { tenantId: 't2' });
    assert.equal(r.allowed, false, a);
    assert.equal(!r.allowed && r.code, 'TENANT_MISMATCH');
  }
});

test('tenant settings need a tenant administrator at any level; administrators are managed by the super administrator only (ROL-009)', () => {
  assert.equal(ok(mk('L5'), 'tenant.config'), false, 'being L5 is not enough');
  assert.equal(ok(mk('L1', { tenantAdmin: true }), 'tenant.config'), true);
  assert.equal(ok(mk('L1', { superAdmin: true }), 'tenant.config'), true);
  assert.equal(ok(mk('L5', { tenantAdmin: true }), 'tenant.admins'), false);
  assert.equal(ok(mk('L1', { superAdmin: true }), 'tenant.admins'), true);
  const r = authorize(mk('L5'), 'tenant.admins', ctx);
  assert.equal(!r.allowed && r.code, 'NEEDS_SUPER_ADMIN');
});
