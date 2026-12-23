import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { Browser, P, START, T, signedIn, startApp, testDbFor, type Running } from './web-helpers.ts';

let r: Running;
let aisha: Browser, chen: Browser, hugo: Browser, lena: Browser, ruth: Browser, dara: Browser, elena: Browser, omar: Browser;
before(async () => {
  r = await startApp();
  const who = async (id: string): Promise<Browser> => signedIn(r, T(id));
  aisha = await who('aisha'); chen = await who('chen'); hugo = await who('hugo'); lena = await who('lena');
  ruth = await who('ruth'); dara = await who('dara'); elena = await who('elena'); omar = await who('omar');
});
after(async () => { await r.close(); });

const code = (x: { body: any }): string => x.body.error.code;

test('APP-015: systems come with their checks and verdict from the domain tier rules; the standard is readable by everyone', async () => {
  const x = await aisha.get('/v1/systems');
  assert.equal(x.status, 200); assert.equal(x.body.sample, true); assert.equal(x.body.dataLabel, 'SAMPLE DATA');
  assert.equal(x.body.systems.length, 18);
  const pay = x.body.systems.find((s: any) => s.name === 'Payments gateway');
  assert.equal(pay.tier, 0); assert.equal(pay.tierName, 'Tier 0'); assert.equal(pay.verdict, 'meets'); assert.equal(pay.checks.length, 9); assert.ok(pay.checks.every((c: any) => c.status === 'pass'));
  const checkout = x.body.systems.find((s: any) => s.name === 'Checkout API');
  assert.equal(checkout.verdict, 'fails'); assert.deepEqual(checkout.checks.filter((c: any) => c.status === 'fail').map((c: any) => c.id), ['oncall', 'dr']);
  assert.equal(x.body.systems.find((s: any) => s.name === 'Order events (Kafka)').checks.find((c: any) => c.id === 'dr').status, 'unknown');
  assert.equal(x.body.systems.find((s: any) => s.name === 'Sandbox clusters').verdict, 'fails');
  assert.equal(x.body.systems.find((s: any) => s.name === 'Demo environment').verdict, 'meets');
  assert.deepEqual(x.body.rollup.map((t: any) => [t.tier, t.systems]), [[0, 6], [1, 6], [2, 4], [3, 2]]);
  assert.equal(x.body.rollup[0].meeting, 2); assert.equal(x.body.rollup[3].meeting, 1); assert.equal(x.body.runbookCoverage.length, 4);
  const one = await aisha.get('/v1/systems/sys-1');
  assert.equal(one.body.name, 'Payments gateway'); assert.equal((await aisha.get('/v1/systems/nope')).status, 404);
  const std = (await aisha.get('/v1/tiers/standard')).body.tiers;
  assert.equal(std.length, 4); assert.equal(std[0].name, 'Tier 0'); assert.equal(std[0].criteria.length, 9);
  assert.deepEqual(std[0].criteria.find((c: any) => c.id === 'runbook'), { id: 'runbook', label: 'Runbook reviewed in time', maxDays: 90 });
  assert.equal(std[3].criteria.find((c: any) => c.id === 'owner').maxDays, null);
  assert.equal((await new Browser(r.base).get('/v1/systems')).status, 401);
});

test('APP-016: initiatives are listed with overdue flags and the program roll-up matches the domain', async () => {
  const list = (await aisha.get('/v1/initiatives')).body;
  assert.equal(list.sample, true); assert.equal(list.initiatives.length, 9);
  assert.deepEqual(list.initiatives.filter((i: any) => i.overdue).map((i: any) => i.id), ['ini-2']);
  const roll = (await aisha.get('/v1/program/rollup')).body;
  assert.equal(roll.verified, 13000); assert.equal(roll.target, 9200 + 18000 + 24000 + 15500 + 4100 + 12000 + 7000 + 11000);
  assert.equal(roll.overdue, 1); assert.equal(roll.open, 2); assert.equal(roll.inFlight, 4); assert.ok(roll.byTeam.length >= 7);
});

test('APP-016: who may create, hand out, advance and verify an initiative, both ways', async () => {
  const body = { title: 'Archive cold logs', kind: 'other', team: 'Data', targetMonthly: 5000, note: 'from review' };
  assert.equal(code(await aisha.post('/v1/initiatives', body)), 'ROLE_TOO_LOW');
  assert.equal(code(await chen.post('/v1/initiatives', body)), 'ROLE_TOO_LOW', 'L3 cannot hand out cost work');
  for (const bad of [{ ...body, title: '' }, { ...body, kind: 'x' }, { ...body, team: '' }, { ...body, targetMonthly: 0 }, { ...body, targetMonthly: 'a' }]) assert.equal(code(await dara.post('/v1/initiatives', bad)), 'INITIATIVE_INVALID');
  const made = await dara.post('/v1/initiatives', body);
  assert.equal(made.status, 201); assert.equal(made.body.id, 'ini-10'); assert.equal(made.body.status, 'proposed'); assert.equal(made.body.note, 'from review');
  assert.equal((await hugo.post('/v1/initiatives', { ...body, note: '' })).body.id, 'ini-11', 'ids go on counting');
  const id = made.body.id;
  // delegate
  assert.equal(code(await chen.post(`/v1/initiatives/${id}/delegate`, { ownerId: 'lena', dueDate: '2027-01-31' })), 'ROLE_TOO_LOW');
  assert.equal(code(await hugo.post(`/v1/initiatives/${id}/delegate`, { ownerId: '', dueDate: '2027-01-31' })), 'OWNER_REQUIRED');
  assert.equal(code(await hugo.post(`/v1/initiatives/${id}/delegate`, { ownerId: 'lena', dueDate: 'soon' })), 'DATE_REQUIRED');
  assert.equal((await hugo.post('/v1/initiatives/ini-1/delegate', { ownerId: 'lena', dueDate: '2027-01-31' })).status, 409, 'a verified initiative cannot be handed out');
  assert.equal((await hugo.post('/v1/initiatives/nope/delegate', { ownerId: 'lena', dueDate: '2027-01-31' })).status, 404);
  const handed = await hugo.post(`/v1/initiatives/${id}/delegate`, { ownerId: 'lena', dueDate: '2027-01-31' });
  assert.equal(handed.body.status, 'assigned'); assert.equal(handed.body.ownerId, 'lena'); assert.equal(handed.body.overdue, false);
  // advance: the owner or someone who may hand out
  assert.equal(code(await aisha.post(`/v1/initiatives/${id}/advance`, { to: 'in-progress' })), 'ROLE_TOO_LOW');
  assert.equal(code(await chen.post(`/v1/initiatives/${id}/advance`, { to: 'in-progress' })), 'ROLE_TOO_LOW', 'L3 who is not the owner');
  assert.equal(code(await hugo.post(`/v1/initiatives/${id}/advance`, { to: 'verified' })), 'BAD_REQUEST');
  assert.equal(code(await hugo.post(`/v1/initiatives/${id}/advance`, { to: 'delivered' })), 'BAD_STATE');
  assert.equal((await lena.post(`/v1/initiatives/${id}/advance`, { to: 'in-progress' })).body.status, 'in-progress', 'the owner moves their own work');
  assert.equal((await hugo.post(`/v1/initiatives/${id}/advance`, { to: 'delivered' })).body.status, 'delivered');
  assert.equal(code(await hugo.post('/v1/initiatives/ini-6/advance', { to: 'cancelled' })), 'OWNER_REQUIRED', 'hand it to an owner first');
  assert.equal(code(await hugo.post('/v1/initiatives/ini-7/advance', { to: 'in-progress' })), 'BAD_STATE');
  // verify: L5 only and never the owner
  const v = { billingSource: 'Cloud billing export, December', measuredMonthly: 4800 };
  assert.equal(code(await chen.post(`/v1/initiatives/${id}/verify`, v)), 'ROLE_TOO_LOW');
  assert.equal(code(await hugo.post(`/v1/initiatives/${id}/verify`, v)), 'ROLE_TOO_LOW', 'L4 cannot confirm a saving');
  assert.equal(code(await lena.post(`/v1/initiatives/${id}/verify`, v)), 'SELF_APPROVAL');
  assert.equal((await ruth.post(`/v1/initiatives/${id}/verify`, v)).status === 200, true);
  assert.equal(code(await ruth.post(`/v1/initiatives/${id}/verify`, v)), 'BAD_STATE', 'verified once');
  assert.equal(code(await ruth.post('/v1/initiatives/ini-4/verify', { billingSource: ' ', measuredMonthly: 1 })), 'SOURCE_REQUIRED');
  assert.equal(code(await ruth.post('/v1/initiatives/ini-4/verify', { billingSource: 'x', measuredMonthly: -1 })), 'AMOUNT_INVALID');
  assert.equal(code(await ruth.post('/v1/initiatives/ini-4/verify', { billingSource: 'x' })), 'AMOUNT_INVALID');
  const ok = await elena.post('/v1/initiatives/ini-4/verify', v);
  assert.equal(ok.body.verifiedMonthly, 4800); assert.equal(ok.body.billingSource, 'Cloud billing export, December'); assert.ok(ok.body.verifiedAt);
  assert.equal((await elena.post('/v1/initiatives/ini-8/verify', v)).body.error.code, 'BAD_STATE');
  assert.equal((await elena.post('/v1/initiatives/ini-6/verify', v)).status, 409);
  assert.equal((await elena.post('/v1/initiatives/zzz/verify', v)).status, 404);
  assert.equal((await elena.post('/v1/initiatives/ini-1/unknown', {})).status, 404);
  const roll = (await aisha.get('/v1/program/rollup')).body;
  assert.equal(roll.verified, 13000 + 4800 + 4800);
  // every change was audited with who and what
  const audit = (await omar.get('/v1/audit')).body as { action: string; actor: string; target: string }[];
  for (const a of ['initiative.create', 'initiative.delegate', 'initiative.advance', 'initiative.verify']) assert.ok(audit.some((e) => e.action === a), a);
  assert.ok(audit.some((e) => e.action === 'initiative.verify' && e.actor === 'ruth' && e.target === id));
  assert.equal((await aisha.get('/v1/audit')).status, 403, 'only an auditor reads the audit log');
});

test('APP-017: teams list with confirmation status and findings; people are work facts with levels', async () => {
  const x = (await aisha.get('/v1/teams')).body;
  assert.equal(x.teams.length, 10); assert.ok(x.findings.length > 5); assert.equal(x.summary.problems, x.findings.length); assert.equal(x.sources.length, 3);
  const platform = x.teams.find((t: any) => t.name === 'Platform');
  assert.equal(platform.systems, 5); assert.equal(platform.monthlyCost, 88000 + 72000 + 54000 + 31000 + 3000);
  assert.equal(platform.confirmation.due, false); assert.equal(platform.confirmation.last.by, 'chen'); assert.equal(platform.confirmation.daysSince, 12);
  const payments = x.teams.find((t: any) => t.name === 'Payments');
  assert.equal(payments.confirmation.overdue, true);
  assert.equal(x.teams.find((t: any) => t.name === 'Analytics').confirmation.last, null);
  assert.ok(x.findings.some((f: any) => f.kind === 'team-without-lead'));
  const people = (await aisha.get('/v1/people')).body;
  assert.equal(people.sample, true); assert.equal(people.people.length, 32);
  assert.equal(people.people.find((p: any) => p.id === 'chen').level, 'L3'); assert.equal(people.people.find((p: any) => p.id === 'maya').level, null);
  assert.deepEqual(Object.keys(people.people[0]).sort(), ['city', 'email', 'id', 'level', 'managerId', 'name', 'status', 'team', 'title']);
  const gita = people.people.find((p: any) => p.id === 'gita');
  assert.equal(gita.name, 'Gita Rao'); assert.equal(gita.team, null, 'an account holder with no directory entry is listed with unknown facts');
});

test('APP-017: editing, merging and confirming teams follow team.edit and team.confirm', async () => {
  const edit = (who: Browser, body: unknown) => who.post('/v1/teams', body);
  assert.equal(code(await edit(aisha, { teamId: 'tm-ml', fields: { costCentre: 'CC-9' } })), 'ROLE_TOO_LOW');
  assert.equal(code(await edit(chen, { teamId: 'tm-ml', fields: { costCentre: 'CC-9' } })), 'ROLE_TOO_LOW', 'a lead of another team cannot edit');
  assert.equal(code(await edit(hugo, { teamId: 'nope', fields: {} })), 'NOT_FOUND');
  for (const f of [null, [], { name: '' }, { leadId: 5 }, { leadId: ' ' }, { parentTeamId: 'tm-ml' }, { parentTeamId: 'tm-none' }, { memberIds: 'x' }, { memberIds: [''] }]) assert.equal(code(await edit(hugo, { teamId: 'tm-ml', fields: f })), 'TEAM_INVALID', JSON.stringify(f));
  const done = await edit(hugo, { teamId: 'tm-ml', fields: { name: 'Machine Learning', costCentre: 'CC-2061', leadId: null, memberIds: ['yuki', 'yuki', 'leo'], parentTeamId: 'tm-data' } });
  assert.equal(done.status, 200); assert.equal(done.body.name, 'Machine Learning'); assert.deepEqual(done.body.memberIds, ['yuki', 'leo']); assert.equal(done.body.leadId, null);
  assert.equal(done.body.sources.costCentre.source, 'OmniOps edit');
  // merge: the preview applies nothing, applying takes the preferred source for each field
  const before = (await edit(dara, { teamId: 'tm-analytics', merge: true, preview: true })).body.proposal;
  assert.ok(before.changedFields.includes('leadId')); assert.equal(before.record.leadId, 'raj');
  assert.equal((await aisha.get('/v1/teams')).body.teams.find((t: any) => t.id === 'tm-analytics').leadId, null, 'a preview changes nothing');
  const merged = await edit(dara, { teamId: 'tm-analytics', merge: true });
  assert.equal(merged.body.leadId, 'raj'); assert.equal(merged.body.sources.leadId.source, 'Directory group');
  assert.equal((await edit(dara, { teamId: 'tm-governance', merge: true })).status, 200, 'a team no source reports changes nothing');
  // confirm: that team's lead, or L4 and above
  const confirm = (who: Browser, id: string, body: unknown) => who.post(`/v1/teams/${id}/confirm`, body);
  assert.equal(code(await confirm(aisha, 'tm-platform', { result: 'confirmed' })), 'ROLE_TOO_LOW');
  assert.equal(code(await confirm(chen, 'tm-payments', { result: 'confirmed' })), 'ROLE_TOO_LOW', 'chen leads Platform, not Payments');
  assert.equal(code(await confirm(chen, 'nope', { result: 'confirmed' })), 'NOT_FOUND');
  assert.equal(code(await confirm(chen, 'tm-platform', { result: 'maybe' })), 'BAD_REQUEST');
  assert.equal(code(await confirm(chen, 'tm-platform', { result: 'corrected' })), 'NOTE_REQUIRED');
  const lead = await confirm(chen, 'tm-platform', { result: 'confirmed' });
  assert.equal(lead.status, 200); assert.equal(lead.body.confirmation.last.by, 'chen'); assert.equal(lead.body.confirmation.daysSince, 0); assert.equal(lead.body.confirmation.due, false);
  const fixed = await confirm(hugo, 'tm-payments', { result: 'corrected', note: 'Marco moved to Data.', fields: { memberIds: ['ben', 'priya', 'ines'] } });
  assert.deepEqual(fixed.body.memberIds, ['ben', 'priya', 'ines']); assert.equal(fixed.body.confirmation.last.result, 'corrected'); assert.equal(fixed.body.confirmation.overdue, false);
  assert.equal(code(await confirm(hugo, 'tm-payments', { result: 'corrected', note: 'x', fields: { name: '' } })), 'TEAM_INVALID');
  const audit = (await omar.get('/v1/audit')).body as { action: string }[];
  for (const a of ['team.edit', 'team.merge', 'team.confirm']) assert.ok(audit.some((e) => e.action === a), a);
});

test('APP-018: ownership status, coverage, and who may confirm or assign an owner', async () => {
  const o = (await aisha.get('/v1/ownership')).body;
  assert.equal(o.items.length, 18); assert.equal(o.coverage.total, 18); assert.equal(o.coverage.covered, 17);
  assert.equal(o.items.find((i: any) => i.id === 'sys-17').ownerStatus, 'unowned'); assert.equal(o.items.find((i: any) => i.id === 'sys-1').ownerStatus, 'unconfirmed');
  assert.equal(o.unownedSpend.amount, 6000); assert.equal(o.unownedSpend.count, 1); assert.deepEqual(o.orphanedCritical, []);
  assert.equal(o.tags.total, 18); assert.ok(o.tags.covered < 18, 'the unowned system is missing its owner tag');
  const confirm = (who: Browser, id: string) => who.post(`/v1/ownership/${id}/confirm`, {});
  assert.equal(code(await confirm(aisha, 'sys-1')), 'ROLE_TOO_LOW');
  assert.equal(code(await confirm(chen, 'sys-1')), 'ROLE_TOO_LOW', 'sys-1 belongs to Payments, which chen does not lead');
  assert.equal(code(await confirm(hugo, 'nope')), 'NOT_FOUND');
  assert.equal(code(await confirm(hugo, 'sys-17')), 'NOT_OWNED');
  const lead = await confirm(chen, 'sys-4');
  assert.equal(lead.body.ownerStatus, 'confirmed'); assert.equal(lead.body.confirmedBy, 'chen'); assert.ok(lead.body.confirmedAt);
  const assign = (who: Browser, id: string, body: unknown) => who.post(`/v1/ownership/${id}/assign`, body);
  assert.equal(code(await assign(chen, 'sys-17', { owner: 'Hugo B.' })), 'ROLE_TOO_LOW');
  assert.equal(code(await assign(hugo, 'sys-17', { owner: ' ' })), 'OWNER_REQUIRED');
  assert.equal(code(await assign(hugo, 'nope', { owner: 'x' })), 'NOT_FOUND');
  const assigned = await assign(hugo, 'sys-17', { owner: 'Hugo B.' });
  assert.equal(assigned.body.owner, 'Hugo B.'); assert.equal(assigned.body.ownerStatus, 'unconfirmed');
  assert.equal((await confirm(dara, 'sys-17')).body.ownerStatus, 'confirmed');
  await assign(dara, 'sys-17', { owner: 'Someone Else' });
  assert.equal((await aisha.get('/v1/ownership')).body.items.find((i: any) => i.id === 'sys-17').ownerStatus, 'unconfirmed', 'a changed owner has to be confirmed again');
  assert.equal((await aisha.get('/v1/ownership')).body.coverage.covered, 18);
  assert.equal((await aisha.get('/v1/systems/sys-17')).body.facts.ownerAssigned, true, 'the tier checks see the new owner');
});

test('APP-019: commitment coverage and expiring commitments come from the domain', async () => {
  const x = (await aisha.get('/v1/commitments')).body;
  assert.equal(x.sample, true); assert.equal(x.families.length, 4); assert.equal(x.commitments.length, 4);
  assert.equal(x.summary.committedMonthly, 63000);
  assert.deepEqual(x.expiring.map((e: any) => e.id), ['HLD-3', 'HLD-1']); assert.match(x.expiring[0].advice, /below 80%/);
  assert.match(x.note, /never buys/);
  assert.ok(x.families.find((f: any) => f.family === 'cache').coveragePct === 0);
});

test('APP-019: cost recommendations: decisions, the level rule, expiry, deferral and hand-out as an initiative', async () => {
  const list = (await aisha.get('/v1/cost-recommendations')).body;
  assert.equal(list.recommendations.length, 3); assert.ok(list.estimatedMonthly > 0); assert.match(list.label, /never added/);
  assert.equal(list.recommendations[0].status, 'proposed'); assert.equal(list.recommendations[0].estimate.isEstimate, true); assert.equal(list.recommendations[0].expired, false);
  const act = (who: Browser, id: string, op: string, body: unknown = {}) => who.post(`/v1/cost-recommendations/${id}/${op}`, body);
  assert.equal(code(await act(aisha, 'CRC-001', 'accept')), 'LEVEL_REQUIRED');
  assert.equal(code(await act(chen, 'nope', 'accept')), 'NOT_FOUND');
  const acc = await act(chen, 'CRC-001', 'accept', { reason: 'agreed with finance' });
  assert.equal(acc.body.status, 'accepted'); assert.equal(acc.body.ownerId, 'chen'); assert.match(acc.body.log[0].note, /agreed with finance/);
  assert.equal(code(await act(chen, 'CRC-001', 'accept')), 'BAD_STATE');
  assert.equal(code(await act(chen, 'CRC-001', 'defer', { until: '2027-01-10' })), 'BAD_STATE', 'an accepted one cannot be deferred');
  assert.equal(code(await act(chen, 'CRC-002', 'defer', {})), 'DATE_REQUIRED');
  assert.equal(code(await act(chen, 'CRC-002', 'defer', { until: '2026-12-01' })), 'DATE_INVALID');
  assert.equal((await act(chen, 'CRC-002', 'defer', { until: '2026-12-20', reason: 'wait for the contract' })).body.status, 'deferred');
  assert.equal(code(await act(chen, 'CRC-003', 'reject')), 'REASON_REQUIRED');
  assert.equal((await act(chen, 'CRC-003', 'reject', { reason: 'cache is moving to another service' })).body.status, 'rejected');
  assert.equal(code(await act(chen, 'CRC-003', 'accept')), 'BAD_STATE', 'a rejected one is closed');
  // hand out as an initiative
  assert.equal(code(await act(chen, 'CRC-001', 'create-initiative', { team: 'Data' })), 'ROLE_TOO_LOW', 'L3 cannot hand out');
  assert.equal(code(await act(hugo, 'CRC-001', 'create-initiative', {})), 'TEAM_REQUIRED');
  assert.equal(code(await act(hugo, 'CRC-002', 'create-initiative', { team: 'Data' })), 'BAD_STATE', 'only an accepted one can be handed out');
  const out = await act(hugo, 'CRC-001', 'create-initiative', { team: 'Platform' });
  assert.equal(out.status, 201); assert.equal(out.body.recommendation.status, 'handed-out'); assert.equal(out.body.recommendation.initiativeId, out.body.initiative.id);
  assert.equal(out.body.initiative.kind, 'commitment'); assert.equal(out.body.initiative.status, 'proposed'); assert.equal(out.body.initiative.verifiedMonthly, null);
  assert.ok((await aisha.get('/v1/initiatives')).body.initiatives.some((i: any) => i.id === out.body.initiative.id));
  // a deferral ends on its date
  r.clock.t = Date.parse('2026-12-21T09:00:00Z');
  aisha = await signedIn(r, T('aisha')); chen = await signedIn(r, T('chen'));
  const again = (await aisha.get('/v1/cost-recommendations')).body.recommendations.find((x: any) => x.id === 'CRC-002');
  assert.equal(again.status, 'proposed'); assert.equal(again.log[0].action, 'reopen');
  // raise one by hand
  const cand = { family: 'storage', kind: 'committed-use', termMonths: 12, payment: 'no-upfront', monthlyCommit: 4000, discountPct: 20, why: 'storage floor is steady' };
  assert.equal(code(await aisha.post('/v1/cost-recommendations', cand)), 'LEVEL_REQUIRED');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, family: 'gpu' })), 'NO_USAGE');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, kind: 'x' })), 'COMMIT_INVALID');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, termMonths: 24 })), 'COMMIT_INVALID');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, payment: 'x' })), 'COMMIT_INVALID');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, monthlyCommit: 0 })), 'COMMIT_INVALID');
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, discountPct: 120 })), 'COMMIT_INVALID');
  await r.db.putConfig('acme', 'usage:gpu', { family: 'gpu', samples: [] });
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, family: 'gpu' })), 'NO_USAGE');
  await r.db.putConfig('acme', 'commitment:HLD-9', { id: 'HLD-9', family: 'cache', kind: 'reservation', monthlyCommit: 99999, usedMonthly: 1, endDate: '2027-12-01' });
  assert.equal(code(await chen.post('/v1/cost-recommendations', { ...cand, family: 'cache' })), 'ALREADY_COVERED');
  const made = await chen.post('/v1/cost-recommendations', cand);
  assert.equal(made.status, 201); assert.equal(made.body.id, 'CRC-004'); assert.equal(made.body.calc.commitMonthly, 4000); assert.equal(made.body.why, 'storage floor is steady'); assert.match(made.body.title, /Committed use: commit \$4,000 a month of storage for 1 year/);
  assert.equal((await chen.post('/v1/cost-recommendations', { ...cand, why: '' })).body.why, 'Raised by hand from usage history.');
  // expiry
  r.clock.t = Date.parse('2027-02-01T09:00:00Z');
  aisha = await signedIn(r, T('aisha')); chen = await signedIn(r, T('chen')); omar = await signedIn(r, T('omar'));
  const exp = (await aisha.get('/v1/cost-recommendations')).body;
  assert.ok(exp.recommendations.every((x: any) => x.expired)); assert.equal(exp.estimatedMonthly, 0);
  assert.equal(code(await act(chen, 'CRC-004', 'accept')), 'EXPIRED');
  const audit = (await omar.get('/v1/audit')).body as { action: string }[];
  for (const a of ['cost-recommendation.accept', 'cost-recommendation.defer', 'cost-recommendation.reject', 'cost-recommendation.create-initiative', 'cost-recommendation.create']) assert.ok(audit.some((e) => e.action === a), a);
  r.clock.t = START;
});

test('APP-020: trends are computed from the tenant records and are empty with no history', async () => {
  const x = (await aisha.get('/v1/trends')).body;
  assert.equal(x.sample, true); assert.match(x.note, /own records/);
  const saving = x.series.find((s: any) => s.id === 'verified-saving');
  assert.equal(saving.unit, 'usd-month'); assert.equal(saving.goodWhen, 'up');
  assert.ok(saving.points.length >= 1); assert.equal(saving.points[saving.points.length - 1].value, 8700 + 4300 + 4800 + 4800);
  assert.ok(x.series.some((s: any) => s.id === 'initiatives-created') && x.series.some((s: any) => s.id === 'changes-recorded'));
  assert.ok(saving.points.every((p: any) => /^\d{4}-\d{2}$/.test(p.month)));
  assert.equal(saving.direction, saving.points.length > 1 ? 'up' : 'flat');
});

test('APP-022: another tenant sees none of this data and cannot reach it by id', async () => {
  const admin = await signedIn(r, P('platform-admin'), 'platform');
  const c = await admin.post('/v1/platform/tenants', { id: 'beta-co', name: 'Beta Co', superAdminEmail: 'boss@beta.example' });
  const anon = new Browser(r.base);
  await anon.post('/v1/auth/accept-invitation', { token: c.body.invitation.token, name: 'Bea Boss', password: 'a long enough phrase 1' });
  const beta = new Browser(r.base);
  await beta.raw('POST', '/v1/auth/login', { email: 'boss@beta.example', password: 'a long enough phrase 1', realm: 'tenant' });
  for (const path of ['/v1/systems', '/v1/initiatives', '/v1/teams', '/v1/ownership', '/v1/commitments', '/v1/cost-recommendations', '/v1/trends']) {
    const x = (await beta.get(path)).body;
    assert.equal(x.sample, false, path);
    const rows = x.systems ?? x.initiatives ?? x.teams ?? x.items ?? x.commitments ?? x.recommendations ?? x.series;
    assert.deepEqual(rows, [], path);
  }
  for (const [method, path] of [['POST', '/v1/initiatives/ini-3/delegate'], ['POST', '/v1/teams/tm-platform/confirm'], ['POST', '/v1/ownership/sys-1/confirm'], ['POST', '/v1/cost-recommendations/CRC-004/accept']] as const) {
    assert.equal((await beta.raw(method, path, { ownerId: 'x', dueDate: '2027-01-01', result: 'confirmed' })).status, 404, path);
  }
  const mine = await beta.post('/v1/initiatives', { title: 'Beta only', kind: 'other', team: 'T', targetMonthly: 1 });
  assert.equal(mine.body.id, 'ini-1');
  assert.equal((await aisha.get('/v1/initiatives')).body.initiatives.find((i: any) => i.id === 'ini-1').title, 'Decommission approved stale Kafka clusters');
  assert.equal((await beta.get('/v1/people')).body.people.length, 1);
  assert.equal((await beta.get('/v1/teams')).body.teams.length, 0);
});

test('the header login still works for the live routes, and /v1/me describes a header person', async () => {
  const { router, db } = testDbFor();
  const app = createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector() });
  await new Promise<void>((res) => app.server.listen(0, () => res()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  try {
    const get = async (who: string, path: string) => { const x = await fetch(base + path, { headers: { 'x-principal': who } }); return { status: x.status, body: await x.json() as any }; };
    const me = await get('elena', '/v1/me');
    assert.equal(me.body.id, 'elena'); assert.equal(me.body.level, 'L5'); assert.equal(me.body.csrfToken, null); assert.equal(me.body.session, null); assert.equal(me.body.tenant.name, 'acme'); assert.ok(me.body.roles.includes('tenant-super-admin'));
    assert.equal((await get('elena', '/v1/systems')).body.systems.length, 0, 'a tenant with no sample data has empty lists');
    assert.equal((await get('elena', '/v1/platform/tenants')).body.error.code, 'REALM_MISMATCH');
    assert.equal((await fetch(base + '/v1/platform/tenants')).status, 401);
  } finally { await app.idle(); app.server.close(); await db.close(); }
});

test('the executive scorecard is computed from the live records, with spend unknown rather than invented', async () => {
  const x = (await aisha.get('/v1/scorecard')).body;
  assert.equal(x.spend, null);
  assert.deepEqual(x.tiers.map((t: any) => [t.tier, t.systems]), [[0, 6], [1, 6]]);
  assert.ok(x.saving.verified >= 13000); assert.ok(x.saving.target > x.saving.verified);
  assert.ok(x.overdue.some((o: any) => o.id === 'ini-2'));
  assert.equal(x.detail.systems, 18); assert.ok(x.detail.program.byTeam.length > 5);
});

test('people the directory sync knows are listed too, as work facts', async () => {
  await r.db.putConfig('acme', 'idp-person:new.hire', { id: 'acme:new.hire', tenantId: 'acme', key: 'new.hire', userName: 'new.hire', displayName: 'New Hire', title: 'Engineer', manager: 'dara', department: 'Platform', active: true, level: 'L1' });
  await r.db.putConfig('acme', 'idp-person:gone', { id: 'acme:gone', tenantId: 'acme', key: 'gone', userName: 'gone@acme.example', email: 'gone@acme.example', displayName: 'Gone', active: false, level: 'L2' });
  const people = (await aisha.get('/v1/people')).body.people;
  const hire = people.find((p: any) => p.id === 'acme:new.hire');
  assert.equal(hire.email, 'new.hire'); assert.equal(hire.team, 'Platform'); assert.equal(hire.status, 'active'); assert.equal(hire.level, 'L1');
  assert.equal(people.find((p: any) => p.id === 'acme:gone').status, 'left');
});
