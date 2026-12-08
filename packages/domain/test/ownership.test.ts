import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REQUIRED_TAGS, hasOwner, coveragePct, ownershipCoverage, missingTags, tagCoverage, unownedSpend, orphanedCritical, monthDelta, trendJudgement, seriesDirection, directionWords } from '../src/index.ts';

test('MET-002: blank and placeholder owners are not owners', () => {
  for (const v of [null, undefined, '', '  ', '—', '-', 'Unassigned', 'UNKNOWN', 'none', 'n/a']) assert.equal(hasOwner(v), false, String(v));
  assert.equal(hasOwner('Priya N.'), true);
  assert.equal(hasOwner(' Platform team '), true);
});

test('coveragePct rounds to one decimal, clamps, and is null for an empty population', () => {
  assert.equal(coveragePct(1, 3), 33.3);
  assert.equal(coveragePct(2, 3), 66.7);
  assert.equal(coveragePct(3, 3), 100);
  assert.equal(coveragePct(0, 5), 0);
  assert.equal(coveragePct(9, 3), 100);
  assert.equal(coveragePct(-2, 3), 0);
  assert.equal(coveragePct(0, 0), null);
  assert.equal(coveragePct(1, -1), null);
});

test('MET-002: ownership coverage counts owners and handles an empty list', () => {
  const c = ownershipCoverage([{ owner: 'A' }, { owner: '' }, {}, { owner: 'B' }]);
  assert.deepEqual(c, { total: 4, covered: 2, pct: 50 });
  assert.deepEqual(ownershipCoverage([]), { total: 0, covered: 0, pct: null });
});

test('required tags: each is checked, in a fixed order, and a blank counts as missing', () => {
  assert.deepEqual([...REQUIRED_TAGS], ['owner', 'team', 'environment', 'costCentre', 'tier']);
  assert.deepEqual(missingTags({ owner: 'A', team: 'T', environment: 'Production', costCentre: 'CC1', tier: '0' }), []);
  assert.deepEqual(missingTags({}), [...REQUIRED_TAGS]);
  assert.deepEqual(missingTags({ owner: 'unassigned', team: ' ', environment: null, costCentre: 'CC1', tier: '1' }), ['owner', 'team', 'environment']);
});

test('tag coverage: complete only with every tag; missing counts per tag', () => {
  const full = { owner: 'A', team: 'T', environment: 'E', costCentre: 'C', tier: '0' };
  const r = tagCoverage([full, { ...full, costCentre: '' }, { ...full, costCentre: undefined, team: '' }]);
  assert.equal(r.total, 3);
  assert.equal(r.covered, 1);
  assert.equal(r.pct, 33.3);
  assert.deepEqual(r.missingByTag, { owner: 0, team: 1, environment: 0, costCentre: 2, tier: 0 });
  assert.equal(tagCoverage([]).pct, null);
});

test('unowned spend sums the cost of items with no owner and its share', () => {
  const r = unownedSpend([{ owner: 'A', cost: 600 }, { owner: '', cost: 300 }, { cost: 100 }]);
  assert.deepEqual(r, { amount: 400, count: 2, total: 1000, pct: 40 });
  assert.deepEqual(unownedSpend([]), { amount: 0, count: 0, total: 0, pct: null });
  assert.equal(unownedSpend([{ owner: 'A', cost: 5 }]).amount, 0);
});

test('TIR-002: orphaned critical keeps Tier 0 and Tier 1 items without an owner only', () => {
  const items = [
    { id: 1, tier: 0, owner: '' }, { id: 2, tier: 1, owner: 'Unassigned' }, { id: 3, tier: 2, owner: '' },
    { id: 4, tier: 0, owner: 'A' }, { id: 5, tier: null, owner: '' }, { id: 6, tier: 1 },
  ];
  assert.deepEqual(orphanedCritical(items).map((i) => i.id), [1, 2, 6]);
});

test('month delta: direction, absolute and percentage change, and no percentage from a zero base', () => {
  assert.deepEqual(monthDelta(110, 100), { abs: 10, pct: 10, direction: 'up' });
  assert.deepEqual(monthDelta(90, 100), { abs: -10, pct: -10, direction: 'down' });
  assert.deepEqual(monthDelta(5, 5), { abs: 0, pct: 0, direction: 'flat' });
  assert.deepEqual(monthDelta(3, 0), { abs: 3, pct: null, direction: 'up' });
  assert.equal(monthDelta(-50, -100).pct, 50);
  assert.equal(monthDelta(0.1 + 0.2, 0.3).direction, 'flat');
});

test('trend judgement: better or worse depends on the measure; small changes are unchanged', () => {
  assert.equal(trendJudgement(2, 'up'), 'better');
  assert.equal(trendJudgement(-2, 'up'), 'worse');
  assert.equal(trendJudgement(2, 'down'), 'worse');
  assert.equal(trendJudgement(-2, 'down'), 'better');
  assert.equal(trendJudgement(0, 'up'), 'unchanged');
  assert.equal(trendJudgement(0.4, 'up', 0.5), 'unchanged');
  assert.equal(trendJudgement(-0.5, 'down', 0.5), 'unchanged');
  assert.equal(trendJudgement(0.6, 'up', 0.5), 'better');
});

test('series direction compares the last value with the first', () => {
  assert.equal(seriesDirection([1, 5, 9]), 'up');
  assert.equal(seriesDirection([9, 5, 1]), 'down');
  assert.equal(seriesDirection([4, 9, 4]), 'flat');
  assert.equal(seriesDirection([4, 4.2], 0.5), 'flat');
  assert.equal(seriesDirection([4, 5], 0.5), 'up');
  assert.equal(seriesDirection([4]), 'flat');
  assert.equal(seriesDirection([]), 'flat');
});

test('CHT-003: direction is always put into words', () => {
  assert.equal(directionWords('flat', 'unchanged'), 'no change');
  assert.equal(directionWords('up', 'better'), 'up, better');
  assert.equal(directionWords('down', 'better'), 'down, better');
  assert.equal(directionWords('up', 'worse'), 'up, worse');
  assert.equal(directionWords('down', 'worse'), 'down, worse');
  assert.equal(directionWords('up', 'unchanged'), 'up, no change in standing');
});
