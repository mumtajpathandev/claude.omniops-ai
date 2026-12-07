import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approve, initiate, onEvidenceChanged, protect, reject, revoke, unlock, withdraw, potentialFor, realized, summarize, type Principal, type Role, type StaleRecord } from '../src/index.ts';

const NOW = new Date('2026-12-07T10:00:00Z');
const mk = (id: string, role: Role): Principal => ({ id, tenantId: 't1', role });
const rec = (state: StaleRecord['state'] = 'CANDIDATE'): StaleRecord => ({ tenantId: 't1', assetId: 'a1', state });
const l3 = mk('c', 'L3'), l5a = mk('e', 'L5'), l5b = mk('f', 'L5');

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; reason: string }): T {
  if (!r.ok) throw new Error(`${r.code}: ${r.reason}`);
  return r.value;
}

test('GOV-001: L3 initiates; L1 and L2 are denied (ACC-006)', () => {
  const a = { reason: 'No traffic for 90 days', evidenceHash: 'h1', eligibleApproverIds: ['e', 'f'] };
  assert.equal(must(initiate(rec(), l3, a, NOW)).record.state, 'PENDING_L5_APPROVAL');
  for (const role of ['L1', 'L2'] as Role[]) {
    const r = initiate(rec(), mk('x', role), a, NOW);
    assert.equal(r.ok, false);
  }
});

test('GOV-001: a reason is mandatory', () => {
  const r = initiate(rec(), l3, { reason: '  ', evidenceHash: 'h', eligibleApproverIds: ['e'] }, NOW);
  assert.equal(!r.ok && r.code, 'REASON_REQUIRED');
});

test('GOV-002/003: a different L5 approves; the initiator cannot', () => {
  const pending = must(initiate(rec(), l5a, { reason: 'r', evidenceHash: 'h1', eligibleApproverIds: ['e', 'f'] }, NOW)).record;
  const self = approve(pending, l5a, 'h1', NOW);
  assert.equal(!self.ok && self.code, 'SELF_APPROVAL');
  const other = must(approve(pending, l5b, 'h1', NOW));
  assert.equal(other.record.state, 'APPROVED_STALE');
  assert.equal(other.event.actor, 'f');
});

test('GOV-004: an L5 cannot initiate when no other L5 exists, even with a justification', () => {
  const r = initiate(rec(), l5a, { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['e'] }, NOW);
  assert.equal(!r.ok && r.code, 'NO_APPROVER');
});

test('DAT-022: approval fails if evidence changed since the request', () => {
  const pending = must(initiate(rec(), l3, { reason: 'r', evidenceHash: 'h1', eligibleApproverIds: ['e'] }, NOW)).record;
  const r = approve(pending, l5a, 'h2', NOW);
  assert.equal(!r.ok && r.code, 'EVIDENCE_CHANGED');
});

test('DAT-022: evidence change invalidates pending, flags approved, ignores identical', () => {
  const pending = { ...rec('PENDING_L5_APPROVAL'), evidenceHash: 'h1' };
  assert.equal(onEvidenceChanged(pending, 'h1', NOW), null);
  assert.equal(onEvidenceChanged(pending, 'h2', NOW)?.record.state, 'CANDIDATE');
  const approved = { ...rec('APPROVED_STALE'), evidenceHash: 'h1' };
  const t = onEvidenceChanged(approved, 'h2', NOW);
  assert.equal(t?.record.state, 'APPROVED_STALE');
  assert.equal(t?.record.needsReview, true);
  assert.equal(onEvidenceChanged(rec('PROTECTED_NOT_STALE'), 'h2', NOW), null);
});

test('GOV-005/006: protect needs justification; unlock is L5 only', () => {
  assert.equal(protect(rec(), l3, '', NOW).ok, false);
  const p = must(protect(rec('APPROVED_STALE'), l3, 'Quarterly DR drill', NOW)).record;
  assert.equal(p.state, 'PROTECTED_NOT_STALE');
  assert.equal(unlock(p, l3, 'x', NOW).ok, false);
  assert.equal(must(unlock(p, l5a, 'Drill finished', NOW)).record.state, 'UNASSESSED');
});

test('reject, withdraw and revoke follow their rules', () => {
  const pending = must(initiate(rec(), l3, { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['e'] }, NOW)).record;
  assert.equal(withdraw(pending, l5a, NOW).ok, false);
  assert.equal(must(withdraw(pending, l3, NOW)).record.state, 'CANDIDATE');
  assert.equal(reject(pending, l5a, '', NOW).ok, false);
  assert.equal(must(reject(pending, l5a, 'Still used by month-end', NOW)).record.state, 'CANDIDATE');
  assert.equal(revoke(rec('APPROVED_STALE'), l3, 'x', NOW).ok, false);
  assert.equal(must(revoke(rec('APPROVED_STALE'), l5a, 'Owner objected', NOW)).record.state, 'CANDIDATE');
});

test('every transition emits an audit event naming the actor (SEC-006)', () => {
  const t = must(protect(rec(), l3, 'why', NOW));
  assert.equal(t.event.actor, 'c');
  assert.equal(t.event.tenantId, 't1');
  assert.equal(t.event.action, 'stale.protect');
});

test('FIN: potential savings only from approved, unchanged evidence; realized needs billing proof; never combined', () => {
  const cost = { monthlyCost: 1000, monthlySaving: 900, basis: 'idle' };
  assert.equal(potentialFor(rec('PENDING_L5_APPROVAL'), cost).ok, false);
  assert.equal(potentialFor({ ...rec('APPROVED_STALE'), needsReview: true }, cost).ok, false);
  const p = must(potentialFor(rec('APPROVED_STALE'), cost));
  assert.equal(realized({ tenantId: 't1', assetId: 'a1', monthly: 500, billingEvidenceRef: '', verifiedAt: 'x' }).ok, false);
  const re = must(realized({ tenantId: 't1', assetId: 'a2', monthly: 500, billingEvidenceRef: 'inv-77', verifiedAt: NOW.toISOString() }));
  const s = summarize([p], [re], 't1');
  assert.deepEqual(s, { potentialMonthly: 900, realizedMonthly: 500 });
  assert.equal(summarize([p], [re], 't2').potentialMonthly, 0, 'other tenant sees nothing');
});


test('GOV-004: a lone L5 can start a request; another L5 or a tenant administrator decides it, never the initiator', () => {
  const lone = { id: 'solo', tenantId: 't1', role: 'L5' as const };
  const admin = { id: 'adm', tenantId: 't1', role: 'L2' as const, roles: ['tenant-admin' as const] };
  const l3 = { id: 'c', tenantId: 't1', role: 'L3' as const };
  const none = initiate(rec(), lone, { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['solo'] }, NOW);
  assert.equal(!none.ok && none.code, 'NO_APPROVER', 'nobody else could decide it');
  const started = must(initiate(rec(), lone, { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['solo', 'adm'] }, NOW)).record;
  assert.equal(started.initiatorRole, 'L5');
  const self = approve(started, { ...lone, roles: ['tenant-admin' as const] }, 'h', NOW);
  assert.equal(!self.ok && self.code, 'SELF_APPROVAL', 'being an administrator does not let the initiator approve');
  assert.equal(approve(started, l3, 'h', NOW).ok, false);
  assert.equal(approve(started, admin, 'h', NOW).ok, true, 'a tenant administrator decides an L5 request');
  assert.equal(reject(started, admin, 'not needed', NOW).ok, true);
  const byL5 = approve(started, { id: 'other', tenantId: 't1', role: 'L5' }, 'h', NOW);
  assert.equal(byL5.ok, true);

  const fromL3 = must(initiate(rec(), l3, { reason: 'r', evidenceHash: 'h', eligibleApproverIds: ['e'] }, NOW)).record;
  const denied = approve(fromL3, admin, 'h', NOW);
  assert.equal(!denied.ok && denied.code, 'ROLE_TOO_LOW', 'a tenant administrator below L5 cannot decide a request an L3 started');
});
