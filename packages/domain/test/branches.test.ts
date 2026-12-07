import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  approve, createApproval, decide, initiate, potentialFor, protect, realized, reject, revoke, unlock, withdraw,
  type Principal, type Role, type StaleRecord, type StaleState,
} from '../src/index.ts';

const NOW = new Date('2026-12-07T10:00:00Z');
const mk = (id: string, role: Role, extra: Partial<Principal> = {}): Principal => ({ id, tenantId: 't1', role, ...extra });
const rec = (state: StaleState, extra: Partial<StaleRecord> = {}): StaleRecord => ({ tenantId: 't1', assetId: 'a1', state, ...extra });
const l1 = mk('l1', 'L1'), l3 = mk('c', 'L3'), l5 = mk('e', 'L5'), l5b = mk('f', 'L5');
const code = (r: { ok: boolean; code?: string }) => (r.ok ? 'ok' : r.code);

test('initiate: denied for L1; bad state; L5 with a second L5 is allowed', () => {
  const a = { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['e', 'f'] };
  assert.equal(code(initiate(rec('CANDIDATE'), l1, a, NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(initiate(rec('APPROVED_STALE'), l3, a, NOW)), 'BAD_STATE');
  assert.equal(code(initiate(rec('UNASSESSED'), l5, a, NOW)), 'ok');
});

test('approve: denied for L3; wrong state; works when the record has no initiator', () => {
  assert.equal(code(approve(rec('PENDING_L5_APPROVAL', { evidenceHash: 'h' }), l3, 'h', NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(approve(rec('CANDIDATE'), l5, 'h', NOW)), 'BAD_STATE');
  assert.equal(code(approve(rec('PENDING_L5_APPROVAL', { evidenceHash: 'h' }), l5, 'h', NOW)), 'ok');
});

test('reject: denied for L3; wrong state; reason required; works without an initiator', () => {
  const pending = rec('PENDING_L5_APPROVAL');
  assert.equal(code(reject(pending, l3, 'x', NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(reject(rec('CANDIDATE'), l5, 'x', NOW)), 'BAD_STATE');
  assert.equal(code(reject(pending, l5, ' ', NOW)), 'REASON_REQUIRED');
  assert.equal(code(reject(pending, l5, 'still used', NOW)), 'ok');
  assert.equal(code(reject({ ...pending, initiatorId: 'e' }, l5, 'x', NOW)), 'SELF_APPROVAL');
});

test('withdraw: only the initiator; only while pending', () => {
  assert.equal(code(withdraw(rec('PENDING_L5_APPROVAL'), l3, NOW)), 'NOT_INITIATOR');
  assert.equal(code(withdraw(rec('CANDIDATE', { initiatorId: 'c' }), l3, NOW)), 'BAD_STATE');
  assert.equal(code(withdraw(rec('PENDING_L5_APPROVAL', { initiatorId: 'c' }), l3, NOW)), 'ok');
});

test('protect, unlock, revoke: permission, state and reason checks', () => {
  assert.equal(code(protect(rec('CANDIDATE'), l1, 'x', NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(protect(rec('PROTECTED_NOT_STALE'), l3, 'x', NOW)), 'BAD_STATE');
  assert.equal(code(unlock(rec('PROTECTED_NOT_STALE'), l3, 'x', NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(unlock(rec('CANDIDATE'), l5, 'x', NOW)), 'BAD_STATE');
  assert.equal(code(unlock(rec('PROTECTED_NOT_STALE'), l5, ' ', NOW)), 'REASON_REQUIRED');
  assert.equal(code(revoke(rec('APPROVED_STALE'), l3, 'x', NOW)), 'ROLE_TOO_LOW');
  assert.equal(code(revoke(rec('CANDIDATE'), l5, 'x', NOW)), 'BAD_STATE');
  assert.equal(code(revoke(rec('APPROVED_STALE'), l5, ' ', NOW)), 'REASON_REQUIRED');
});

test('savings: amounts must be sensible', () => {
  assert.equal(code(potentialFor(rec('APPROVED_STALE'), { monthlyCost: 100, monthlySaving: -1, basis: 'x' })), 'BAD_AMOUNT');
  assert.equal(code(potentialFor(rec('APPROVED_STALE'), { monthlyCost: 100, monthlySaving: 101, basis: 'x' })), 'BAD_AMOUNT');
  assert.equal(code(potentialFor(rec('APPROVED_STALE'), { monthlyCost: 100, monthlySaving: 100, basis: 'x' })), 'ok');
  assert.equal(code(realized({ tenantId: 't1', assetId: 'a', monthly: 0, billingEvidenceRef: 'inv', verifiedAt: 'x' })), 'BAD_AMOUNT');
});

test('approvals: stale and deployment kinds use their own permission; rejection needs a non-blank reason', () => {
  const NOWD = NOW;
  const mkReq = (kind: 'stale' | 'deployment') => createApproval({ id: 'x', tenantId: 't1', kind, targetIds: ['a'], payload: { p: 1 }, evidence: { e: 1 }, initiatorId: 'c', ttlHours: 1 }, NOWD);
  const cur = { payload: { p: 1 }, evidence: { e: 1 } };
  assert.equal(code(decide(mkReq('stale'), l3, 'APPROVED', cur, NOWD)), 'ROLE_TOO_LOW');
  assert.equal(code(decide(mkReq('stale'), l5b, 'APPROVED', cur, NOWD)), 'ok');
  assert.equal(code(decide(mkReq('deployment'), l5, 'APPROVED', cur, NOWD)), 'NOT_RULE_APPROVER');
  const dep = mk('d', 'L2', { deployApprover: true });
  assert.equal(code(decide(mkReq('deployment'), dep, 'APPROVED', cur, NOWD)), 'ok');
  assert.equal(code(decide(mkReq('stale'), l5b, 'REJECTED', { ...cur, reason: '  ' }, NOWD)), 'REASON_REQUIRED');
  assert.equal(code(decide(mkReq('stale'), l5b, 'REJECTED', { ...cur, reason: 'no' }, NOWD)), 'ok');
});
