import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, createApproval, decide, hashOf, type Principal } from '../src/index.ts';

const NOW = new Date('2026-12-07T10:00:00Z');
const later = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
const reviewer: Principal = { id: 'r1', tenantId: 't1', role: 'L2', repoReviewer: true };
const payload = { repo: 'acme/payments-api', branch: 'fix/retire-flag', files: 3 };
const evidence = { checks: 'pass', coverage: 0.91 };
const mkReq = () => createApproval({ id: 'ap1', tenantId: 't1', kind: 'pr', targetIds: ['acme/payments-api'], payload, evidence, initiatorId: 'u9', ttlHours: 24 }, NOW);

test('canonical hashing ignores key order', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] }), canonicalJson({ a: [2, { c: 2, d: 1 }], b: 1 }));
  assert.equal(hashOf({ a: 1, b: 2 }), hashOf({ b: 2, a: 1 }));
});

test('API-003: approves when payload, evidence and time are unchanged', () => {
  const r = decide(mkReq(), reviewer, 'APPROVED', { payload, evidence }, later(1));
  assert.ok(r.ok && r.value.request.status === 'APPROVED');
});

test('expired requests cannot be approved (ACC-014)', () => {
  const r = decide(mkReq(), reviewer, 'APPROVED', { payload, evidence }, later(25));
  assert.ok(r.ok && r.value.request.status === 'EXPIRED');
});

test('a changed payload is refused', () => {
  const r = decide(mkReq(), reviewer, 'APPROVED', { payload: { ...payload, files: 4 }, evidence }, later(1));
  assert.ok(!r.ok && r.code === 'PAYLOAD_CHANGED');
});

test('changed evidence invalidates instead of approving', () => {
  const r = decide(mkReq(), reviewer, 'APPROVED', { payload, evidence: { ...evidence, checks: 'fail' } }, later(1));
  assert.ok(r.ok && r.value.request.status === 'INVALIDATED');
});

test('requester cannot approve their own request; non-reviewers cannot approve', () => {
  const self: Principal = { id: 'u9', tenantId: 't1', role: 'L5', repoReviewer: true };
  assert.ok(!decide(mkReq(), self, 'APPROVED', { payload, evidence }, later(1)).ok);
  const plain: Principal = { id: 'z', tenantId: 't1', role: 'L5' };
  assert.ok(!decide(mkReq(), plain, 'APPROVED', { payload, evidence }, later(1)).ok);
});

test('a decided request cannot be decided again; rejection needs a reason', () => {
  const first = decide(mkReq(), reviewer, 'APPROVED', { payload, evidence }, later(1));
  assert.ok(first.ok);
  if (first.ok) assert.ok(!decide(first.value.request, reviewer, 'APPROVED', { payload, evidence }, later(2)).ok);
  assert.ok(!decide(mkReq(), reviewer, 'REJECTED', { payload, evidence }, later(1)).ok);
});

test('another tenant cannot decide (ARC-011)', () => {
  const other: Principal = { id: 'r1', tenantId: 't2', role: 'L5', repoReviewer: true };
  const r = decide(mkReq(), other, 'APPROVED', { payload, evidence }, later(1));
  assert.ok(!r.ok && r.code === 'TENANT_MISMATCH');
});
