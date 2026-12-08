import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEAM_FIELDS, TEAM_FINDING_KINDS, TEAM_FIELD_PRECEDENCE, memberOverlap, teamHealth, summariseTeamHealth, proposeTeam, confirmationDue
} from '../src/index.ts';
import type { TeamRecord, DirectoryPerson, TeamSystem, TeamSourceSnapshot, TeamObservation } from '../src/index.ts';

const person = (id: string, over: Partial<DirectoryPerson> = {}): DirectoryPerson => ({ id, name: id.toUpperCase(), email: `${id}@example.test`, title: 'Engineer', managerId: null, team: null, city: 'Leeds', status: 'active', ...over });
const team = (id: string, over: Partial<TeamRecord> = {}): TeamRecord => ({ id, name: id, leadId: 'l1', memberIds: ['a', 'b'], costCentre: 'CC-1', parentTeamId: null, sources: {}, ...over });
const sys = (id: string, teamId: string, onCall: boolean | null): TeamSystem => ({ id, name: id, teamId, onCall });
const crowd = ['l1', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'x1', 'x2', 'x3', 'x4', 'x5'].map((i) => person(i));
const kinds = (f: { kind: string }[]): string[] => f.map((x) => x.kind);

test('PPL-002: the record holds work facts only', () => {
  const p = person('z');
  assert.deepEqual(Object.keys(p).sort(), ['city', 'email', 'id', 'managerId', 'name', 'status', 'team', 'title']);
  assert.deepEqual([...TEAM_FIELDS], ['name', 'leadId', 'memberIds', 'costCentre', 'parentTeamId']);
});

test('memberOverlap is shared over combined and zero when either is empty', () => {
  assert.equal(memberOverlap(['a', 'b'], ['a', 'b']), 1);
  assert.equal(memberOverlap(['a', 'b', 'c'], ['b', 'c', 'd']), 0.5);
  assert.equal(memberOverlap(['a', 'a'], ['b']), 0);
  assert.equal(memberOverlap([], ['a']), 0);
  assert.equal(memberOverlap(['a'], []), 0);
});

test('TEAM-005: a healthy team has no findings', () => {
  const f = teamHealth([team('t1')], crowd, [sys('s1', 't1', true)], []);
  assert.deepEqual(f, []);
  assert.deepEqual(summariseTeamHealth(f).problems, 0);
});

test('TEAM-005: no lead, one member, no systems', () => {
  const f = teamHealth([team('t1', { leadId: null, memberIds: ['a'] })], crowd, [], []);
  assert.deepEqual(kinds(f), ['team-without-lead', 'single-member-team', 'team-without-systems']);
  assert.match(f[1]!.detail, /one member/);
  assert.equal(f[0]!.id, 'team-without-lead:t1');
});

test('TEAM-006: a leaver, and a member the directory does not know, are different findings', () => {
  const people = [...crowd.filter((p) => p.id !== 'b'), person('b', { status: 'left' })];
  const f = teamHealth([team('t1', { memberIds: ['a', 'b', 'ghost'], leadId: 'l1' })], people, [sys('s', 't1', true)], []);
  assert.deepEqual(kinds(f), ['member-left', 'member-not-in-directory']);
  assert.equal(f[0]!.personId, 'b');
  assert.match(f[0]!.detail, /B has left/);
  assert.equal(f[1]!.personId, 'ghost');
  // a lead who has left is caught too
  const g = teamHealth([team('t1', { leadId: 'b' })], people, [sys('s', 't1', true)], []);
  assert.deepEqual(kinds(g), ['member-left']);
});

test('TEAM-007: duplicate-looking teams need 80% overlap, and the pair is reported once', () => {
  const a = team('t1', { leadId: null, memberIds: ['a', 'b', 'c', 'd', 'e'] });
  const b = team('t2', { leadId: null, memberIds: ['a', 'b', 'c', 'd', 'e'] });
  const c = team('t3', { leadId: null, memberIds: ['a', 'b', 'c', 'd', 'f'] }); // 4 of 6 shared: not 80%
  const sy = [sys('s1', 't1', true), sys('s2', 't2', true), sys('s3', 't3', true)];
  const f = teamHealth([b, c, a], crowd, sy, []).filter((x) => x.kind === 'duplicate-teams');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0]!.teamIds, ['t1', 't2']);
  assert.match(f[0]!.detail, /100%/);
});

test('TEAM-007: a person on 3 or more teams is flagged once, and an unknown id keeps its id', () => {
  const ts = [team('t1', { memberIds: ['a', 'q'] }), team('t2', { memberIds: ['a', 'x1'] }), team('t3', { memberIds: ['a', 'x2'] }), team('t4', { memberIds: ['q', 'x3'] })];
  const sy = ts.map((t) => sys('s' + t.id, t.id, true));
  const g = teamHealth(ts, crowd, sy, []).filter((x) => x.kind === 'person-on-many-teams');
  // 'l1' leads all four teams and 'a' is on three; 'q' is on two and is not flagged.
  assert.deepEqual(g.map((x) => x.personId), ['a', 'l1']);
  assert.deepEqual(g[0]!.teamIds, ['t1', 't2', 't3']);
  assert.equal(g[1]!.teamIds.length, 4);
  const h = teamHealth(ts.map((t) => ({ ...t, leadId: null })), crowd, sy, []).filter((x) => x.kind === 'person-on-many-teams');
  assert.deepEqual(h.map((x) => x.personId), ['a']);
  const unk = ['t1', 't2', 't3'].map((id) => team(id, { leadId: 'nobody' }));
  const k = teamHealth(unk, [], unk.map((t) => sys('s' + t.id, t.id, true)), []).filter((x) => x.kind === 'person-on-many-teams');
  assert.match(k.find((x) => x.personId === 'nobody')!.detail, /nobody is on 3 teams/);
});

test('TEAM-008: no on-call is flagged only when it is known to be missing (unknown is not negative)', () => {
  const t = [team('t1'), team('t2'), team('t3'), team('t4')];
  const sy = [sys('a', 't1', false), sys('b', 't1', false), sys('c', 't2', null), sys('d', 't3', false), sys('e', 't3', true), sys('f', 't4', false)];
  const f = teamHealth(t, crowd, sy, []).filter((x) => x.kind === 'no-on-call');
  assert.deepEqual(f.map((x) => x.teamIds[0]), ['t1', 't4']);
  assert.match(f[0]!.detail, /2 systems/);
  assert.match(f[1]!.detail, /1 system and/);
});

test('TEAM-009: a team in one source and not another; an empty source is unknown, not missing', () => {
  const t = [team('t1', { name: 'Platform' })];
  const sy = [sys('s', 't1', true)];
  const src: TeamSourceSnapshot[] = [
    { source: 'Directory group', observedAt: '2026-12-01', teams: [{ name: 'platform' }, { name: 'Orphans' }] },
    { source: 'GitHub', observedAt: '2026-12-01', teams: [{ teamId: 't1', name: 'plat' }] },
    { source: 'Service catalog', observedAt: '2026-12-01', teams: [{ name: 'Other' }] },
    { source: 'Microsoft Teams', observedAt: '2026-12-01', teams: [] }
  ];
  const f = teamHealth(t, crowd, sy, src).filter((x) => x.kind === 'team-missing-in-source');
  const plat = f.find((x) => x.teamIds[0] === 't1')!;
  assert.deepEqual(plat.sources, ['Service catalog']);
  assert.ok(!plat.sources!.includes('Microsoft Teams'));
  const orphan = f.find((x) => /Orphans/.test(x.detail))!;
  assert.deepEqual(orphan.teamIds, []);
  assert.deepEqual(orphan.sources, ['GitHub', 'Service catalog']);
  assert.equal(f.length, 3);
});

test('TEAM-009: sources that agree, or do not provide a field, raise nothing', () => {
  const t = [team('t1', { name: 'Platform' })];
  const same: TeamSourceSnapshot[] = [
    { source: 'Directory group', observedAt: 'd', teams: [{ name: 'Platform', leadId: 'l1', memberIds: ['b', 'a'], costCentre: null }] },
    { source: 'GitHub', observedAt: 'd', teams: [{ name: 'Platform', leadId: 'l1', memberIds: ['a', 'b', 'a'], costCentre: null }] }
  ];
  assert.deepEqual(teamHealth(t, crowd, [sys('s', 't1', true)], same), []);
  const partial: TeamSourceSnapshot[] = [
    { source: 'Directory group', observedAt: 'd', teams: [{ name: 'Platform', leadId: 'l1' }] },
    { source: 'GitHub', observedAt: 'd', teams: [{ name: 'Platform', memberIds: ['a'] }] }
  ];
  assert.deepEqual(teamHealth(t, crowd, [sys('s', 't1', true)], partial), []);
});

test('TEAM-009: lead, members and cost centre disagreement between sources', () => {
  const t = [team('t1', { name: 'Platform' })];
  const src: TeamSourceSnapshot[] = [
    { source: 'Directory group', observedAt: 'd', teams: [{ name: 'Platform', leadId: 'l1', memberIds: ['a', 'b'], costCentre: 'CC-1' }] },
    { source: 'GitHub', observedAt: 'd', teams: [{ name: 'Platform', leadId: 'a', memberIds: ['a', 'b', 'c'], costCentre: null }] },
    { source: 'Service catalog', observedAt: 'd', teams: [{ name: 'Platform', leadId: null, costCentre: 'CC-9' }] }
  ];
  const f = teamHealth(t, crowd, [sys('s', 't1', true)], src);
  assert.deepEqual(f.map((x) => x.field), ['costCentre', 'leadId', 'memberIds']);
  assert.match(f[0]!.detail, /Directory group says CC-1; GitHub says Unknown; Service catalog says CC-9/);
  assert.match(f[1]!.detail, /Service catalog says Unknown/);
  assert.match(f[2]!.detail, /GitHub says 3 members/);
  assert.deepEqual(f[2]!.sources, ['Directory group', 'GitHub']);
  // a disagreement about a team OmniOps does not hold has no team id
  const stray: TeamSourceSnapshot[] = [
    { source: 'Directory group', observedAt: 'd', teams: [{ name: 'Stray', costCentre: 'A' }] },
    { source: 'GitHub', observedAt: 'd', teams: [{ name: 'Stray', costCentre: 'B' }] }
  ];
  const g = teamHealth([], crowd, [], stray);
  assert.deepEqual(g[0]!.teamIds, []);
  assert.match(g[0]!.detail, /Stray: cost centre differs/);
});

test('findings are ordered by kind and summarised as problems across teams', () => {
  const t = [team('t2', { leadId: null }), team('t1', { leadId: null, memberIds: ['a'] })];
  const f = teamHealth(t, crowd, [], []);
  assert.deepEqual(kinds(f), ['team-without-lead', 'team-without-lead', 'single-member-team', 'team-without-systems', 'team-without-systems']);
  assert.deepEqual(f.map((x) => x.id).slice(0, 2), ['team-without-lead:t1', 'team-without-lead:t2']);
  const s = summariseTeamHealth(f);
  assert.equal(s.problems, 5);
  assert.equal(s.teams, 2);
  assert.equal(s.byKind['team-without-lead'], 2);
  assert.equal(s.byKind['field-disagreement'], 0);
  assert.equal(TEAM_FINDING_KINDS.length, Object.keys(s.byKind).length);
  assert.equal(summariseTeamHealth([]).teams, 0);
});

const cur: TeamRecord = team('t1', { name: 'Platform', leadId: 'l1', memberIds: ['b', 'a'], costCentre: 'CC-1', parentTeamId: null, sources: { leadId: { source: 'Directory group', observedAt: '2026-11-01' } } });

test('TEAM-011: nothing to propose when no source provides anything', () => {
  const p = proposeTeam(cur, []);
  assert.deepEqual(p.differences, []);
  assert.deepEqual(p.changedFields, []);
  assert.deepEqual(p.record, { ...cur, memberIds: ['b', 'a'] });
});

test('TEAM-011: agreeing sources change nothing but fill in a missing provenance', () => {
  const o: TeamObservation[] = [
    { source: 'Directory group', observedAt: '2026-12-01', name: 'Platform', leadId: 'l1', memberIds: ['a', 'b'], costCentre: 'CC-1', parentTeamId: null }
  ];
  const p = proposeTeam(cur, o);
  assert.deepEqual(p.differences, []);
  assert.deepEqual(p.changedFields, []);
  assert.equal(p.record.sources.leadId!.observedAt, '2026-11-01'); // kept: nothing changed and it already had one
  assert.deepEqual(p.record.sources.costCentre, { source: 'Directory group', observedAt: '2026-12-01' });
});

test('TEAM-011/012: merge by precedence, list every difference, do not touch the input', () => {
  const before = JSON.stringify(cur);
  const o: TeamObservation[] = [
    { source: 'GitHub', observedAt: '2026-12-05', leadId: 'a', memberIds: ['a', 'b', 'c'], costCentre: 'CC-7' },
    { source: 'Directory group', observedAt: '2026-12-01', leadId: 'l1', memberIds: ['a', 'b', 'd'], costCentre: 'CC-1' },
    { source: 'Service catalog', observedAt: '2026-12-02', costCentre: 'CC-9', parentTeamId: 'eng', name: 'Platform engineering' }
  ];
  const p = proposeTeam(cur, o);
  assert.equal(JSON.stringify(cur), before);
  assert.equal(p.record.leadId, 'l1');
  assert.deepEqual(p.record.memberIds, ['a', 'b', 'd']);
  assert.equal(p.record.costCentre, 'CC-9');
  assert.equal(p.record.parentTeamId, 'eng');
  assert.equal(p.record.name, 'Platform engineering');
  assert.deepEqual(p.changedFields, ['name', 'memberIds', 'costCentre', 'parentTeamId']);
  assert.deepEqual(p.record.sources.costCentre, { source: 'Service catalog', observedAt: '2026-12-02' });
  const lead = p.differences.find((d) => d.field === 'leadId')!;
  assert.equal(lead.changes, false);
  assert.equal(lead.chosenFrom, 'Directory group');
  assert.deepEqual(lead.values.map((v) => v.source), ['OmniOps record', 'GitHub', 'Directory group']);
  const mem = p.differences.find((d) => d.field === 'memberIds')!;
  assert.equal(mem.changes, true);
  assert.deepEqual(mem.values[0]!.value, ['a', 'b']);
  assert.deepEqual(p.differences.map((d) => d.field), ['name', 'leadId', 'memberIds', 'costCentre', 'parentTeamId']);
});

test('TEAM-012: unlisted sources rank last, ties go to the newer observation, then to the name', () => {
  const o: TeamObservation[] = [
    { source: 'Zed', observedAt: '2026-12-01', costCentre: 'Z-OLD' },
    { source: 'Alpha', observedAt: '2026-12-03', costCentre: 'A-NEW' },
    { source: 'Mid', observedAt: '2026-12-03', costCentre: 'M-NEW' }
  ];
  assert.equal(proposeTeam(cur, o).record.costCentre, 'A-NEW');
  const o2: TeamObservation[] = [{ source: 'Zed', observedAt: '2026-12-01', costCentre: 'Z' }, { source: 'Directory group', observedAt: '2026-01-01', costCentre: 'D' }];
  assert.equal(proposeTeam(cur, o2).record.costCentre, 'D');
  const custom = proposeTeam(cur, o2, { ...TEAM_FIELD_PRECEDENCE, costCentre: ['Zed'] });
  assert.equal(custom.record.costCentre, 'Z');
  // a source may clear a field
  assert.equal(proposeTeam(cur, [{ source: 'Directory group', observedAt: 'x', leadId: null }]).record.leadId, null);
});

test('TEAM-013: confirmation is due on day 30 and overdue after it', () => {
  const t = { id: 't1' };
  assert.deepEqual(confirmationDue(t, '2026-11-20', '2026-12-08'), { teamId: 't1', due: false, overdue: false, daysSince: 18, daysOverdue: 0 });
  assert.deepEqual(confirmationDue(t, '2026-11-08', '2026-12-08'), { teamId: 't1', due: true, overdue: false, daysSince: 30, daysOverdue: 0 });
  assert.deepEqual(confirmationDue(t, '2026-11-01T09:30:00Z', '2026-12-08'), { teamId: 't1', due: true, overdue: true, daysSince: 37, daysOverdue: 7 });
  assert.equal(confirmationDue(t, '2026-11-20', '2026-12-08', 14).due, true);
});

test('TEAM-013: never confirmed, or an unreadable date, is due with no day count', () => {
  for (const v of [null, 'last week', '']) {
    const c = confirmationDue({ id: 't9' }, v, '2026-12-08');
    assert.deepEqual(c, { teamId: 't9', due: true, overdue: true, daysSince: null, daysOverdue: 0 });
  }
});
