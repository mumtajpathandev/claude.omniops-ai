import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  steadyBaseline, steadyMonthly, familyCoverage, coverageSummary, confidenceFor, breakEvenMonths, recommend, expiringCommitments, daysBetween,
  commitmentSavingsView, decideCostRec, reopenDue, initiativeFromCostRec, costRecIsExpired, openCostRecs,
  type FamilyUsage, type Commitment, type CandidateCommitment, type CommitmentRecommendation, type CostRecommendation, type CostRecKind,
} from '../src/index.ts';

const wavy = (n: number, lo: number, hi: number) => Array.from({ length: n }, (_, i) => (i % 2 ? hi : lo));
const compute: FamilyUsage = { family: 'compute', samples: wavy(100, 100, 200) };      // steady 100 a day = 3000 a month, average 150
const database: FamilyUsage = { family: 'database', samples: wavy(100, 50, 60) };      // steady 1500 a month
const cm = (o: Partial<Commitment> = {}): Commitment => ({ id: 'c1', family: 'compute', kind: 'savings-plan', monthlyCommit: 1000, usedMonthly: 900, endDate: '2027-01-01', ...o });
const cand = (o: Partial<CandidateCommitment> = {}): CandidateCommitment => ({ id: 'k1', family: 'compute', kind: 'savings-plan', termMonths: 12, payment: 'no-upfront', monthlyCommit: 1500, discountPct: 30, ...o });
const rec = (o: Partial<CandidateCommitment> = {}, ex: Commitment[] = [], fall?: number): CommitmentRecommendation => {
  const r = recommend(cand(o), compute, ex, fall);
  assert.equal(r.ok, true);
  return (r as { ok: true; recommendation: CommitmentRecommendation }).recommendation;
};

test('FUT-006: steady baseline is the minimum, ignores bad samples, and is zero with no samples', () => {
  assert.equal(steadyBaseline([120, 90, 200]), 90);
  assert.equal(steadyBaseline([120, NaN, -5, 80]), 80);
  assert.equal(steadyBaseline([]), 0);
  assert.equal(steadyMonthly(compute), 3000);
});

test('FUT-006: coverage is committed over eligible steady spend, per family, with utilization and uncovered spend', () => {
  const rows = familyCoverage([compute, database], [cm(), cm({ id: 'c2', monthlyCommit: 500, usedMonthly: 400 })]);
  assert.deepEqual(rows.map((r) => r.family), ['compute', 'database']);
  const c = rows[0]!, d = rows[1]!;
  assert.equal(c.coveragePct, 50); assert.equal(c.utilizationPct, 86.7); assert.equal(c.uncoveredMonthly, 1500); assert.equal(c.overCommitted, false);
  assert.equal(d.coveragePct, 0); assert.equal(d.utilizationPct, null); assert.equal(d.uncoveredMonthly, 1500);
});

test('FUT-006: over-commitment, no usage and commitment-only families are handled', () => {
  const over = familyCoverage([compute], [cm({ monthlyCommit: 4000, usedMonthly: 2000 })])[0]!;
  assert.equal(over.overCommitted, true); assert.equal(over.uncoveredMonthly, 0); assert.ok(over.coveragePct! > 100);
  const orphan = familyCoverage([], [cm({ family: 'cache' })])[0]!;
  assert.equal(orphan.coveragePct, null); assert.equal(orphan.steadyMonthly, 0); assert.equal(orphan.utilizationPct, 90);
  const none = familyCoverage([{ family: 'cache', samples: [] }], [])[0]!;
  assert.equal(none.coveragePct, null);
});

test('FUT-006: summary rolls families up and reports wasted commitment', () => {
  const s = coverageSummary(familyCoverage([compute, database], [cm()]));
  assert.equal(s.steadyMonthly, 4500); assert.equal(s.committedMonthly, 1000); assert.equal(s.coveragePct, 22.2);
  assert.equal(s.utilizationPct, 90); assert.equal(s.uncoveredMonthly, 3500); assert.equal(s.wastedMonthly, 100);
  const empty = coverageSummary([]);
  assert.equal(empty.coveragePct, null); assert.equal(empty.utilizationPct, null); assert.equal(empty.wastedMonthly, 0);
  assert.equal(coverageSummary(familyCoverage([compute], [cm({ usedMonthly: 2000 })])).wastedMonthly, 0);
});

test('FUT-006: confidence falls with a short history or uneven usage', () => {
  assert.equal(confidenceFor(wavy(100, 150, 160)), 'high');
  assert.equal(confidenceFor(wavy(100, 100, 200)), 'medium');   // steadiness 0.67
  assert.equal(confidenceFor(wavy(40, 150, 160)), 'medium');    // short but steady
  assert.equal(confidenceFor(wavy(100, 10, 200)), 'low');       // uneven
  assert.equal(confidenceFor(wavy(10, 150, 160)), 'low');       // too short
  assert.equal(confidenceFor([]), 'low');
  assert.equal(confidenceFor([0, 0, 0]), 'low');
});

test('FUT-006: break-even months follow the payment option', () => {
  assert.equal(breakEvenMonths('no-upfront', 12, 30), 0);
  assert.equal(breakEvenMonths('all-upfront', 12, 30), 8.4);
  assert.equal(breakEvenMonths('partial-upfront', 12, 30), 6.5);
  assert.equal(breakEvenMonths('all-upfront', 36, 40), 21.6);
  assert.equal(breakEvenMonths('all-upfront', 12, 0), null);
  assert.equal(breakEvenMonths('all-upfront', 12, 100), null);
});

test('FUT-006: a recommendation is an estimate with assumptions, confidence, break-even and risk', () => {
  const r = rec({ monthlyCommit: 1000 });
  assert.equal(r.estimate.isEstimate, true); assert.equal(r.estimate.monthly, 300); assert.equal(r.estimate.annual, 3600);
  assert.equal(r.estimate.confidence, 'medium'); assert.ok(r.estimate.assumptions.length >= 4);
  assert.match(r.estimate.assumptions[0]!, /lowest of 100 daily samples/);
  assert.equal(r.commitMonthly, 1000); assert.equal(r.sized, false); assert.equal(r.breakEvenMonths, 0);
  assert.equal(r.baselineMonthly, 3000); assert.equal(r.sampleCount, 100);
  assert.equal(r.risk.level, 'low'); assert.equal(r.risk.strandedMonthly, 0); assert.equal(r.risk.lockInTotal, 8400); assert.equal(r.risk.breakEvenUtilizationPct, 70);
});

test('FUT-006: sizing never goes above the uncovered steady baseline', () => {
  const r = rec({ monthlyCommit: 5000 }, [cm({ monthlyCommit: 1000 })]);
  assert.equal(r.commitMonthly, 2000); assert.equal(r.sized, true); assert.equal(r.estimate.monthly, 600);
  // existing commitments in other families do not reduce the room
  assert.equal(rec({ monthlyCommit: 5000 }, [cm({ family: 'database' })]).commitMonthly, 3000);
});

test('FUT-006: risk if usage falls is low, medium or high', () => {
  const medium = rec({ monthlyCommit: 3000 });                  // 3000 committed, usage falls to 2400
  assert.equal(medium.risk.strandedMonthly, 600); assert.equal(medium.risk.level, 'medium'); assert.equal(medium.risk.netMonthlyAfterFall, 300);
  const high = rec({ monthlyCommit: 3000, discountPct: 10 });   // saving 300, stranded 600
  assert.equal(high.risk.level, 'high'); assert.equal(high.risk.netMonthlyAfterFall, -300);
  const bigFall = rec({ monthlyCommit: 1000 }, [], 90);
  assert.equal(bigFall.risk.fallPct, 90); assert.equal(bigFall.risk.strandedMonthly, 700);
  assert.equal(rec({ monthlyCommit: 1000 }, [], -5).risk.fallPct, 0);
  assert.equal(rec({ monthlyCommit: 1000 }, [], 500).risk.fallPct, 100);
});

test('FUT-006: refusals explain themselves', () => {
  const code = (c: CandidateCommitment, u: FamilyUsage = compute, e: Commitment[] = []) => { const r = recommend(c, u, e); return r.ok ? 'ok' : r.code; };
  assert.equal(code(cand({ family: 'database' })), 'FAMILY_MISMATCH');
  assert.equal(code(cand({ monthlyCommit: 0 })), 'SIZE_INVALID');
  assert.equal(code(cand({ monthlyCommit: NaN })), 'SIZE_INVALID');
  assert.equal(code(cand({ discountPct: 0 })), 'DISCOUNT_INVALID');
  assert.equal(code(cand({ discountPct: 100 })), 'DISCOUNT_INVALID');
  assert.equal(code(cand(), { family: 'compute', samples: [] }), 'NO_USAGE');
  assert.equal(code(cand(), compute, [cm({ monthlyCommit: 3000 })]), 'ALREADY_COVERED');
  const bad = recommend(cand({ monthlyCommit: 0 }), compute, []);
  assert.equal(bad.ok === false && /above zero/.test(bad.message), true);
});

test('FUT-006: expiring list holds renewals within 90 days, soonest first, and marks lapsed ones', () => {
  const list = [
    cm({ id: 'far', endDate: '2027-06-01' }),
    cm({ id: 'edge', endDate: '2027-03-08', usedMonthly: 500 }),
    cm({ id: 'soon', endDate: '2026-12-20' }),
    cm({ id: 'old', endDate: '2026-12-01', monthlyCommit: 0, usedMonthly: 0 }),
    cm({ id: 'bad', endDate: 'someday' }),
    cm({ id: 'out', endDate: '2027-03-09' }),
  ];
  const e = expiringCommitments(list, '2026-12-08');
  assert.deepEqual(e.map((x) => x.id), ['old', 'soon', 'edge']);
  assert.equal(e[0]!.status, 'lapsed'); assert.equal(e[0]!.utilizationPct, null);
  assert.equal(e[1]!.status, 'expiring'); assert.equal(e[1]!.daysLeft, 12); assert.match(e[1]!.advice, /Renew as it is/);
  assert.equal(e[2]!.daysLeft, 90); assert.match(e[2]!.advice, /below 80%/);
  assert.equal(expiringCommitments(list, '2026-12-08', 400).length, 5);
  assert.equal(daysBetween('2026-12-08', '2026-12-09'), 1);
  assert.ok(Number.isNaN(daysBetween('x', '2026-12-09')));
});

test('PRN-013: estimates are shown beside realized savings and never added to them', () => {
  const v = commitmentSavingsView([rec({ monthlyCommit: 1000 }), rec({ monthlyCommit: 500 })], 12000);
  assert.equal(v.estimatedMonthly, 450); assert.equal(v.realizedMonthly, 12000);
  assert.deepEqual(Object.keys(v).sort(), ['estimatedMonthly', 'label', 'realizedMonthly']);
  assert.equal(commitmentSavingsView([], 0).estimatedMonthly, 0);
});

const costRec = (o: Partial<CostRecommendation> = {}): CostRecommendation => ({
  id: 'cr1', kind: 'commitment', title: 'Cover compute', scope: 'compute', evidence: ['e'], assumptions: ['a'], confidence: 'medium',
  estimate: { isEstimate: true, monthly: 300 }, ownerId: null, status: 'proposed', expiresAt: '2027-01-31', deferredUntil: null, initiativeId: null, log: [], ...o,
});
const base = { by: 'elena', level: 5, at: '2026-12-08' };
const must = (r: ReturnType<typeof decideCostRec>) => { assert.equal(r.ok, true); return (r as { ok: true; rec: CostRecommendation }).rec; };
const why = (r: ReturnType<typeof decideCostRec>) => (r.ok ? 'ok' : r.code);

test('CMT: accepting needs L3, records the owner and a log entry, and is advisory', () => {
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'accept', level: 2 })), 'LEVEL_REQUIRED');
  const a = must(decideCostRec(costRec(), { ...base, action: 'accept' }));
  assert.equal(a.status, 'accepted'); assert.equal(a.ownerId, 'elena'); assert.equal(a.log.length, 1); assert.match(a.log[0]!.note, /Nothing is bought/);
  assert.equal(must(decideCostRec(costRec({ ownerId: 'dara' }), { ...base, action: 'accept', reason: 'Agreed with finance' })).ownerId, 'dara');
  assert.equal(must(decideCostRec(costRec({ status: 'deferred', deferredUntil: '2027-01-01' }), { ...base, action: 'accept' })).deferredUntil, null);
  assert.equal(why(decideCostRec(a, { ...base, action: 'accept' })), 'BAD_STATE');
});

test('CMT: defer needs a later date; reject needs a reason', () => {
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'defer' })), 'DATE_REQUIRED');
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'defer', until: '2026-12-08' })), 'DATE_INVALID');
  const d = must(decideCostRec(costRec(), { ...base, action: 'defer', until: '2027-01-10', reason: 'Wait for the migration' }));
  assert.equal(d.status, 'deferred'); assert.equal(d.deferredUntil, '2027-01-10'); assert.match(d.log[0]!.note, /Wait for the migration until 2027-01-10/);
  assert.match(must(decideCostRec(costRec(), { ...base, action: 'defer', until: '2027-01-10' })).log[0]!.note, /^Deferred until/);
  assert.equal(why(decideCostRec(must(decideCostRec(costRec(), { ...base, action: 'accept' })), { ...base, action: 'defer', until: '2027-01-10' })), 'BAD_STATE');
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'reject', reason: '  ' })), 'REASON_REQUIRED');
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'reject' })), 'REASON_REQUIRED');
  const r = must(decideCostRec(costRec(), { ...base, action: 'reject', reason: 'Usage is moving to serverless' }));
  assert.equal(r.status, 'rejected'); assert.equal(why(decideCostRec(r, { ...base, action: 'accept' })), 'BAD_STATE');
});

test('PRG-002: handing out needs an accepted recommendation, the right to delegate and an initiative', () => {
  const acc = costRec({ status: 'accepted' });
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'hand-out', canDelegate: true, initiativeId: 'ini-9' })), 'BAD_STATE');
  assert.equal(why(decideCostRec(acc, { ...base, action: 'hand-out', initiativeId: 'ini-9' })), 'DELEGATE_REQUIRED');
  assert.equal(why(decideCostRec(acc, { ...base, action: 'hand-out', canDelegate: true })), 'INITIATIVE_REQUIRED');
  const h = must(decideCostRec(acc, { ...base, action: 'hand-out', canDelegate: true, initiativeId: 'ini-9' }));
  assert.equal(h.status, 'handed-out'); assert.equal(h.initiativeId, 'ini-9'); assert.equal(why(decideCostRec(h, { ...base, action: 'reject', reason: 'x' })), 'BAD_STATE');
});

test('CMT: an expired recommendation cannot be decided', () => {
  assert.equal(why(decideCostRec(costRec(), { ...base, action: 'accept', at: '2027-02-01' })), 'EXPIRED');
  assert.equal(costRecIsExpired(costRec(), '2027-02-01'), true); assert.equal(costRecIsExpired(costRec(), '2027-01-31'), false);
});

test('CMT: deferred items return to the queue on their date; the open list is proposed and deferred', () => {
  const list = [costRec({ id: 'a', status: 'deferred', deferredUntil: '2026-12-08' }), costRec({ id: 'b', status: 'deferred', deferredUntil: '2027-01-01' }), costRec({ id: 'c', status: 'accepted' }), costRec({ id: 'd' })];
  const out = reopenDue(list, '2026-12-08');
  assert.deepEqual(out.map((r) => r.status), ['proposed', 'deferred', 'accepted', 'proposed']);
  assert.equal(out[0]!.log[0]!.action, 'reopen'); assert.equal(out[0]!.deferredUntil, null);
  assert.deepEqual(openCostRecs(out).map((r) => r.id), ['a', 'b', 'd']);
});

test('PRG-004: the initiative made from a recommendation is proposed, unowned and unverified, whatever the kind', () => {
  const i = initiativeFromCostRec(costRec(), 'Platform', 'ini-10');
  assert.equal(i.kind, 'commitment'); assert.equal(i.status, 'proposed'); assert.equal(i.ownerId, null); assert.equal(i.verifiedMonthly, null); assert.equal(i.targetMonthly, 300); assert.match(i.note!, /estimate/);
  const kinds: Record<CostRecKind, string> = { commitment: 'commitment', rightsize: 'rightsize', idle: 'stale', 'storage-tier': 'other' };
  for (const [k, want] of Object.entries(kinds)) assert.equal(initiativeFromCostRec(costRec({ kind: k as CostRecKind }), 'T', 'i').kind, want);
});
