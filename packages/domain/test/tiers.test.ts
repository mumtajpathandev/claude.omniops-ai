import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize, evaluate, meetsStandard, rollup, runbookCoverage, delegate, advance, verify, programRollup, type SystemFacts, type Initiative, type Principal } from '../src/index.ts';

const good: SystemFacts = { id: 's', name: 'S', tier: 0, team: 'Payments', ownerAssigned: true, onCall: true, monitoring: true, runbookReviewedDays: 30, sloTarget: 99.95, sloActual: 99.97, drTestedDays: 100, drMetRto: true, restoreTestedDays: 30, criticalOverdue: 0, securityReviewDays: 100 };
const st = (s: SystemFacts, id: string) => evaluate(s).find((c) => c.id === id)!.status;

test('TIR-002: a Tier 0 system with all proof meets the standard; each criterion can fail on its own', () => {
  assert.equal(meetsStandard(good), true);
  assert.equal(evaluate(good).length, 9);
  assert.equal(st({ ...good, ownerAssigned: false }, 'owner'), 'fail');
  assert.equal(st({ ...good, monitoring: false }, 'monitoring'), 'fail');
  assert.equal(st({ ...good, onCall: false }, 'oncall'), 'fail');
  assert.equal(st({ ...good, runbookReviewedDays: 91 }, 'runbook'), 'fail');
  assert.equal(st({ ...good, sloActual: 99.9 }, 'slo'), 'fail');
  assert.equal(st({ ...good, restoreTestedDays: 91 }, 'restore'), 'fail');
  assert.equal(st({ ...good, criticalOverdue: 2 }, 'patching'), 'fail');
  assert.equal(st({ ...good, securityReviewDays: 366 }, 'security'), 'fail');
});

test('PRN-002: missing evidence is unknown, never a pass', () => {
  const none: SystemFacts = { ...good, runbookReviewedDays: null, sloTarget: null, sloActual: null, drTestedDays: null, drMetRto: null, restoreTestedDays: null, criticalOverdue: null, securityReviewDays: null };
  for (const id of ['runbook', 'slo', 'dr', 'restore', 'patching', 'security']) assert.equal(st(none, id), 'unknown', id);
  assert.equal(meetsStandard(none), false);
});

test('TIR-003: a recovery test that missed its recovery time fails even when recent', () => {
  assert.equal(st({ ...good, drMetRto: false }, 'dr'), 'fail');
  assert.match(evaluate({ ...good, drMetRto: false }).find((c) => c.id === 'dr')!.detail, /missed/);
  assert.equal(st({ ...good, drTestedDays: 181 }, 'dr'), 'fail');
});

test('TIR-002: lower tiers need less', () => {
  assert.equal(evaluate({ ...good, tier: 3 }).length, 2);
  assert.equal(evaluate({ ...good, tier: 2 }).length, 4);
  assert.equal(evaluate({ ...good, tier: 1 }).length, 8);
  assert.equal(meetsStandard({ ...good, tier: 3, onCall: false, runbookReviewedDays: null }), true);
});

test('TIR-005, TIR-007: roll-up by tier and runbook coverage', () => {
  const list: SystemFacts[] = [good, { ...good, id: 'b', runbookReviewedDays: 200 }, { ...good, id: 'c', runbookReviewedDays: null, drTestedDays: null }, { ...good, id: 'd', tier: 3 }];
  const r = rollup(list);
  assert.deepEqual(r.map((x) => x.systems), [3, 0, 0, 1]);
  assert.equal(r[0]!.meeting, 1); assert.equal(r[0]!.failing, 1); assert.equal(r[0]!.unproven, 1); assert.equal(r[0]!.pct, 33.3);
  assert.equal(r[0]!.gaps.runbook, 2); assert.equal(r[1]!.pct, 0);
  assert.equal(r[3]!.pct, 100);
  const c = runbookCoverage(list);
  assert.deepEqual([c[0]!.systems, c[0]!.withRunbook, c[0]!.inDate], [3, 2, 1]);
  assert.equal(c[3]!.inDate, 1, 'a tier with no runbook limit counts any runbook');
});

const ini: Initiative = { id: 'i', title: 'T', kind: 'rightsize', team: 'Data', ownerId: null, dueDate: null, targetMonthly: 1000, verifiedMonthly: null, status: 'proposed' };
const ok = <T extends { ok: boolean }>(r: T) => { assert.equal(r.ok, true); return (r as any).initiative as Initiative; };
const code = (r: { ok: boolean }) => (r as any).code as string;

test('PRG-002, PRG-003: hand out, work, deliver', () => {
  assert.equal(code(delegate(ini, '', '2026-12-31')), 'OWNER_REQUIRED');
  assert.equal(code(delegate(ini, 'chen', '31/12')), 'DATE_REQUIRED');
  const a = ok(delegate(ini, 'chen', '2026-12-31')); assert.equal(a.status, 'assigned');
  assert.equal(code(delegate({ ...a, status: 'verified' }, 'x', '2026-12-31')), 'BAD_STATE');
  assert.equal(code(advance(ini, 'in-progress')), 'BAD_STATE');
  assert.equal(code(advance({ ...ini, status: 'assigned' }, 'in-progress')), 'OWNER_REQUIRED');
  const w = ok(advance(a, 'in-progress')); assert.equal(code(advance(w, 'in-progress')), 'BAD_STATE');
  assert.equal(ok(advance(w, 'delivered')).status, 'delivered');
  assert.equal(ok(advance(w, 'cancelled')).status, 'cancelled');
});

test('PRG-004: a saving is realized only when someone else confirms it against billing', () => {
  const d = ok(advance(ok(advance(ok(delegate(ini, 'chen', '2026-12-31')), 'in-progress')), 'delivered'));
  assert.equal(code(verify(ini, 'elena', 'Oct bill', 10)), 'BAD_STATE');
  assert.equal(code(verify(d, 'chen', 'Oct bill', 10)), 'SELF_APPROVAL');
  assert.equal(code(verify(d, 'elena', '  ', 10)), 'SOURCE_REQUIRED');
  assert.equal(code(verify(d, 'elena', 'Oct bill', -1)), 'AMOUNT_INVALID');
  assert.equal(code(verify(d, 'elena', 'Oct bill', NaN)), 'AMOUNT_INVALID');
  const v = ok(verify(d, 'elena', ' Oct bill ', 800));
  assert.deepEqual([v.status, v.verifiedMonthly, v.billingSource], ['verified', 800, 'Oct bill']);
});

test('PRG-005, PRN-013: roll-up keeps target and verified apart and counts overdue', () => {
  const list: Initiative[] = [
    { ...ini, id: '1', team: 'Data', status: 'verified', verifiedMonthly: 700, targetMonthly: 1000, ownerId: 'a', dueDate: '2026-11-01' },
    { ...ini, id: '2', team: 'Data', status: 'in-progress', ownerId: 'a', dueDate: '2026-11-15', targetMonthly: 500 },
    { ...ini, id: '3', team: 'ML', status: 'proposed', targetMonthly: 300 },
    { ...ini, id: '4', team: 'ML', status: 'cancelled', targetMonthly: 9999 },
    { ...ini, id: '5', team: 'ML', status: 'delivered', ownerId: 'b', dueDate: '2027-01-01', targetMonthly: 200 },
  ];
  const r = programRollup(list, '2026-12-08');
  assert.deepEqual([r.target, r.verified, r.inFlight, r.open, r.overdue], [2000, 700, 2, 1, 1]);
  assert.deepEqual(r.byTeam.map((t) => [t.team, t.initiatives, t.target, t.verified, t.overdue]), [['Data', 2, 1500, 700, 1], ['ML', 2, 500, 0, 0]]);
});

test('PRG-002, PRG-004: who may hand out and who may confirm', () => {
  const p = (role: any, roles: any[] = [], id = 'u'): Principal => ({ id, tenantId: 't', role, roles });
  const c = { tenantId: 't' };
  assert.equal(authorize(p('L3'), 'program.delegate', c).allowed, false);
  assert.equal(authorize(p('L4'), 'program.delegate', c).allowed, true);
  assert.equal(authorize(p('L2', ['tenant-admin']), 'program.delegate', c).allowed, true);
  assert.equal(authorize(p('L4'), 'program.confirm', c).allowed, false);
  assert.equal(authorize(p('L5'), 'program.confirm', c).allowed, true);
  assert.equal(authorize(p('L5', [], 'chen'), 'program.confirm', { ...c, initiatorId: 'chen' }).allowed, false);
  assert.equal(authorize(p('L5', [], 'elena'), 'program.confirm', { ...c, initiatorId: 'chen' }).allowed, true);
});
