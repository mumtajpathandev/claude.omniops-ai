import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Principal } from '@omniops/domain';
import { buildExecutiveDigest, disposition, executiveNotification, executiveRecipients, isoWeek, validatePrefs, weekdayOf, type ExecutiveFacts, type Prefs } from '../src/index.ts';

const facts: ExecutiveFacts = {
  asOf: '2026-12-07T10:00:00Z',
  spend: { total: 1_240_000, budget: 1_300_000 }, saving: { verified: 41_500, target: 120_000 },
  tiers: [{ tier: 0, systems: 6, meeting: 3 }, { tier: 1, systems: 6, meeting: 4 }],
  overdue: [{ id: 'i1', title: 'Rightsize search', dueDate: '2026-11-30', owner: 'Chen' }, { id: 'i2', title: 'Delete idle disks', dueDate: '2026-12-01' }],
  decisions: [{ id: 'a', title: 'Stale request for vm-1', kind: 'stale' }],
  changes: [{ at: '2026-12-05T09:00:00Z', text: 'vm-1: stale approve' }],
};
const IDS = ['spend', 'saving', 'tiers', 'overdue', 'decisions', 'changes'];

test('DIG-002: the digest reports every scorecard fact, each with a link', () => {
  const d = buildExecutiveDigest(facts, { baseUrl: 'https://app.test', weekKey: '2026-W50', name: 'dana' });
  assert.deepEqual(d.sections.map((s) => s.id), IDS);
  assert.ok(d.sections.every((s) => s.link.startsWith('https://app.test/#/')));
  assert.equal(d.subject, 'OmniOps weekly executive digest, 2026-W50');
  assert.match(d.body, /^dana, here is your executive summary for 2026-W50\. Figures as of 2026-12-07\./);
  assert.match(d.body, /\$1\.2M|\$1240k/);
  assert.match(d.body, /4\.6% under budget/);
  assert.match(d.body, /\$41\.5k a month is confirmed .* target of \$120k \(35%\)/);
  assert.match(d.body, /Tier 0: 3 of 6 meet the standard\. Tier 1: 4 of 6/);
  assert.match(d.body, /2 initiatives past due: Rightsize search \(due 2026-11-30, Chen\); Delete idle disks \(due 2026-12-01\)/);
  assert.match(d.body, /1 item: Stale request for vm-1/);
  assert.match(d.body, /2026-12-05 vm-1: stale approve/);
  assert.match(d.body, /https:\/\/app\.test\/#\/approvals/);
});

test('DIG-002: over budget, one overdue, no budget, small amounts and relative links', () => {
  const d = buildExecutiveDigest({ ...facts, spend: { total: 1_500, budget: 1_000 }, overdue: [facts.overdue[0]!], saving: { verified: 0, target: 0 }, tiers: [{ tier: 1, systems: 2, meeting: 2 }] }, { weekKey: 'w' });
  assert.match(d.body, /\$1\.5k spent against a budget of \$1k: 50\.0% over budget/);
  assert.match(d.body, /1 initiative past due/);
  assert.match(d.body, /Tier 0: not measured\. Tier 1: 2 of 2/);
  assert.match(d.body, /target of \$0\./);
  assert.ok(d.sections[0]!.link.startsWith('/#/'));
  assert.match(d.body, /^Here is/);
  assert.match(buildExecutiveDigest({ ...facts, spend: { total: 5, budget: 0 } }, { weekKey: 'w' }).body, /\$5 spent against a budget of \$0: 0\.0% under/);
});

test('DIG-002: missing figures are said to be missing, never invented (PRN-002)', () => {
  const d = buildExecutiveDigest({ ...facts, spend: null, saving: null, tiers: [], overdue: [], decisions: [], changes: [] }, { weekKey: 'w' });
  assert.match(d.body, /No spend figure has been reported yet/);
  assert.match(d.body, /No saving figure has been reported yet/);
  assert.match(d.body, /Tier 0: not measured\. Tier 1: not measured/);
  assert.match(d.body, /No initiatives are overdue/);
  assert.match(d.body, /Nothing is waiting for you/);
  assert.match(d.body, /No changes you can see/);
});

test('DIG-002: a long list of changes is cut to ten and says how many more', () => {
  const changes = Array.from({ length: 12 }, (_, i) => ({ at: `2026-12-0${(i % 7) + 1}T00:00:00Z`, text: `c${i}` }));
  const d = buildExecutiveDigest({ ...facts, changes }, { weekKey: 'w' });
  assert.match(d.body, /and 2 more\./);
  assert.ok(!d.body.includes('c10'));
});

test('DIG-005: ISO week numbers, including the year boundary', () => {
  assert.equal(isoWeek(Date.parse('2026-12-07T10:00:00Z')), '2026-W50');
  assert.equal(isoWeek(Date.parse('2026-12-13T23:59:00Z')), '2026-W50', 'Sunday belongs to the week that began on Monday');
  assert.equal(isoWeek(Date.parse('2026-12-14T00:00:00Z')), '2026-W51');
  assert.equal(isoWeek(Date.parse('2026-12-31T12:00:00Z')), '2026-W53');
  assert.equal(isoWeek(Date.parse('2027-01-03T12:00:00Z')), '2026-W53');
  assert.equal(isoWeek(Date.parse('2027-01-04T12:00:00Z')), '2027-W01');
  assert.equal(isoWeek(Date.parse('2024-12-30T12:00:00Z')), '2025-W01', 'late December can belong to next year');
});

test('DIG-003: weekday follows the person\'s offset', () => {
  const t = Date.parse('2026-12-07T22:00:00Z'); // Monday in UTC
  assert.equal(weekdayOf(t), 'mon');
  assert.equal(weekdayOf(t, 330), 'tue');
  assert.equal(weekdayOf(Date.parse('2026-12-13T12:00:00Z')), 'sun');
});

const mk = (id: string, tenantId = 'acme', email: string | null = `${id}@x.co`): Principal => ({ id, tenantId, role: 'L5', ...(email ? { email } : {}) });
test('DIG-004: recipients are people who turned it on, in this tenant, with an email, on their day', () => {
  const prefs: Record<string, Prefs> = {
    a: { executiveDigest: { enabled: true, day: 'mon' } },
    b: { executiveDigest: { enabled: false, day: 'mon' } },
    c: { executiveDigest: { enabled: true, day: 'mon' } },
    d: { executiveDigest: { enabled: true, day: 'fri' } },
    e: { executiveDigest: { enabled: true, day: 'tue' }, quietHours: { start: '22:00', end: '07:00', utcOffsetMinutes: 330 } },
    f: { executiveDigest: { enabled: true, day: 'mon' } },
    g: { digest: 'daily' },
  };
  const members = [mk('a'), mk('b'), mk('c', 'acme', null), mk('d'), mk('e'), mk('f', 'globex'), mk('g'), mk('h')];
  const now = Date.parse('2026-12-07T22:00:00Z');
  const r = executiveRecipients(members, 'acme', (id) => prefs[id] ?? null, now);
  assert.deepEqual(r.recipients.map((m) => m.id), ['a', 'e'], 'off by default, other tenants never, e is already on Tuesday in IST');
  assert.deepEqual(r.skipped, [{ userId: 'c', reason: 'no-email' }, { userId: 'd', reason: 'not-their-day' }]);
  assert.deepEqual(executiveRecipients(members, 'acme', (id) => prefs[id] ?? null, now, true).recipients.map((m) => m.id), ['a', 'd', 'e']);
});

test('DIG-005: the notification id is fixed per tenant, person and week', () => {
  const d = buildExecutiveDigest(facts, { weekKey: '2026-W50' });
  const a = executiveNotification(mk('a'), d, 'now'); const b = executiveNotification(mk('a'), d, 'later');
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, executiveNotification(mk('a'), { ...d, week: '2026-W51' }, 'now').id);
  assert.notEqual(a.id, executiveNotification(mk('a', 'globex'), d, 'now').id);
  assert.notEqual(a.id, executiveNotification(mk('b'), d, 'now').id);
  assert.equal(a.topic, 'executive-digest'); assert.equal(a.email, 'a@x.co'); assert.equal(a.status, 'queued');
});

test('DIG-004: quiet hours and the daily digest never hold the executive digest', () => {
  const n = executiveNotification(mk('a'), buildExecutiveDigest(facts, { weekKey: 'w' }), 'now');
  const p = { quietHours: { start: '00:00', end: '23:59', utcOffsetMinutes: 0 }, digest: 'daily' as const, assetChangeInAppOnly: true };
  assert.equal(disposition(n, p, Date.parse('2026-12-07T10:00:00Z')), 'send');
});

test('DIG-003: the preference is validated and defaults the day to Monday', () => {
  assert.deepEqual(validatePrefs({}), { ok: true, prefs: {} }, 'off by default');
  assert.deepEqual(validatePrefs({ executiveDigest: { enabled: true } }), { ok: true, prefs: { executiveDigest: { enabled: true, day: 'mon' } } });
  assert.deepEqual(validatePrefs({ executiveDigest: { enabled: false, day: 'fri' } }), { ok: true, prefs: { executiveDigest: { enabled: false, day: 'fri' } } });
  assert.deepEqual(validatePrefs({ executiveDigest: null }), { ok: true, prefs: {} });
  for (const bad of [{ enabled: 'yes' }, { enabled: true, day: 'someday' }, {}]) assert.equal(validatePrefs({ executiveDigest: bad }).ok, false);
});
