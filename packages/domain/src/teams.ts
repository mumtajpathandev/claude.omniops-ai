/**
 * People and Teams: team records, team data health, proposed merged records and the monthly confirmation
 * (release 1.1 requirements PPL-001 to PPL-014 and TEAM-001 to TEAM-016 in docs/prd/_fragment-people-teams.md).
 * Pure functions only: no clock, no I/O, nothing is applied. Work facts only: a person is a name, email, title,
 * manager, team, city and status, never anything personal (PPL-002).
 * Missing evidence is unknown, never a finding of its own (PRN-002): a source that returned no teams is not a source that lacks a team.
 */
import { daysBetween } from './commitments.ts';

/** A value and where it was seen. `observedAt` is an ISO date or timestamp. */
export interface FieldProvenance { source: string; observedAt: string }

/** The team fields OmniOps reconciles. */
export const TEAM_FIELDS = ['name', 'leadId', 'memberIds', 'costCentre', 'parentTeamId'] as const;
export type TeamField = (typeof TEAM_FIELDS)[number];

export interface TeamRecord {
  id: string;
  name: string;
  leadId: string | null;
  memberIds: string[];
  costCentre: string | null;
  parentTeamId: string | null;
  /** Where each field came from. A field with no entry has no known source. */
  sources: Partial<Record<TeamField, FieldProvenance>>;
}

export type PersonStatus = 'active' | 'on-leave' | 'left';

/** Work facts about a person, read from the identity provider. Nothing else is held (PPL-002). */
export interface DirectoryPerson {
  id: string;
  name: string;
  email: string;
  title: string | null;
  managerId: string | null;
  team: string | null;
  city: string | null;
  status: PersonStatus;
}

/** A system for the purposes of team health. `onCall` is null when it is not known. */
export interface TeamSystem { id: string; name: string; teamId: string; onCall: boolean | null }

/** One team as one source reports it. A field the source does not provide is left out (undefined), which is not the same as null. */
export interface SourceTeam {
  teamId?: string;
  name: string;
  leadId?: string | null;
  memberIds?: string[];
  costCentre?: string | null;
  parentTeamId?: string | null;
}

/** Everything one source (directory group, Microsoft Teams, GitHub team, service catalog) says about teams. */
export interface TeamSourceSnapshot { source: string; observedAt: string; teams: SourceTeam[] }

export type TeamFindingKind =
  | 'team-without-lead'
  | 'single-member-team'
  | 'member-left'
  | 'member-not-in-directory'
  | 'duplicate-teams'
  | 'person-on-many-teams'
  | 'no-on-call'
  | 'team-without-systems'
  | 'team-missing-in-source'
  | 'field-disagreement';

export const TEAM_FINDING_KINDS: readonly TeamFindingKind[] = [
  'team-without-lead', 'single-member-team', 'member-left', 'member-not-in-directory', 'duplicate-teams',
  'person-on-many-teams', 'no-on-call', 'team-without-systems', 'team-missing-in-source', 'field-disagreement'
];

export interface TeamFinding {
  /** Stable key: kind plus what it is about. */
  id: string;
  kind: TeamFindingKind;
  /** The teams it affects, sorted. Empty only when the finding is about a source team OmniOps does not hold. */
  teamIds: string[];
  personId?: string;
  field?: TeamField;
  sources?: string[];
  detail: string;
}

/** Two teams look like duplicates when at least this share of their combined members is shared. */
export const DUPLICATE_OVERLAP = 0.8;
/** A person on this many teams or more is flagged. */
export const MANY_TEAMS = 3;

const norm = (s: string): string => s.trim().toLowerCase();
const uniq = (a: readonly string[]): string[] => [...new Set(a)];
const sortedSet = (a: readonly string[]): string[] => uniq(a).sort();
const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
  const x = sortedSet(a), y = sortedSet(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};
const allPeople = (t: TeamRecord): string[] => uniq(t.leadId ? [t.leadId, ...t.memberIds] : t.memberIds);

/** The share of two member lists that is shared: size of the overlap over size of the union. Zero when either is empty. */
export function memberOverlap(a: readonly string[], b: readonly string[]): number {
  const x = new Set(a), y = new Set(b);
  if (x.size === 0 || y.size === 0) return 0;
  let both = 0;
  for (const v of x) if (y.has(v)) both++;
  return both / (x.size + y.size - both);
}

const show = (v: unknown): string => (v == null || v === '' ? 'Unknown' : Array.isArray(v) ? `${v.length} members` : String(v));

/**
 * Check team data and return typed findings, ordered by kind then by what they are about (TEAM-005 to TEAM-009).
 * Each finding is a fact about the data, not a judgement about a person (PPL-002).
 */
export function teamHealth(
  teams: readonly TeamRecord[],
  people: readonly DirectoryPerson[],
  systems: readonly TeamSystem[],
  sources: readonly TeamSourceSnapshot[]
): TeamFinding[] {
  const out: TeamFinding[] = [];
  const byId = new Map(people.map((p) => [p.id, p]));
  const nameOf = (t: TeamRecord): string => t.name;
  const add = (f: Omit<TeamFinding, 'id'>, key: string): void => { out.push({ ...f, id: `${f.kind}:${key}` }); };

  for (const t of teams) {
    if (!t.leadId) add({ kind: 'team-without-lead', teamIds: [t.id], detail: `${nameOf(t)} has no lead.` }, t.id);
    if (t.memberIds.length === 1) add({ kind: 'single-member-team', teamIds: [t.id], detail: `${nameOf(t)} has one member, so nobody can cover for them.` }, t.id);
    for (const pid of allPeople(t)) {
      const p = byId.get(pid);
      if (!p) add({ kind: 'member-not-in-directory', teamIds: [t.id], personId: pid, detail: `${pid} is on ${nameOf(t)} but is not in the directory.` }, `${t.id}:${pid}`);
      else if (p.status === 'left') add({ kind: 'member-left', teamIds: [t.id], personId: pid, detail: `${p.name} has left the directory but is still on ${nameOf(t)}.` }, `${t.id}:${pid}`);
    }
    const mine = systems.filter((s) => s.teamId === t.id);
    if (mine.length === 0) add({ kind: 'team-without-systems', teamIds: [t.id], detail: `${nameOf(t)} owns no systems.` }, t.id);
    else if (!mine.some((s) => s.onCall === true) && mine.some((s) => s.onCall === false)) {
      add({ kind: 'no-on-call', teamIds: [t.id], detail: `${nameOf(t)} owns ${mine.length} system${mine.length === 1 ? '' : 's'} and none has on-call cover.` }, t.id);
    }
  }

  const sorted = [...teams].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!, b = sorted[j]!, o = memberOverlap(allPeople(a), allPeople(b));
      if (o >= DUPLICATE_OVERLAP) add({ kind: 'duplicate-teams', teamIds: [a.id, b.id], detail: `${nameOf(a)} and ${nameOf(b)} share ${Math.round(o * 100)}% of their members.` }, `${a.id}:${b.id}`);
    }
  }

  const count = new Map<string, string[]>();
  for (const t of teams) for (const pid of allPeople(t)) count.set(pid, [...(count.get(pid) ?? []), t.id]);
  for (const [pid, ids] of [...count].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (ids.length >= MANY_TEAMS) {
      const who = byId.get(pid)?.name ?? pid;
      add({ kind: 'person-on-many-teams', teamIds: ids.slice().sort(), personId: pid, detail: `${who} is on ${ids.length} teams.` }, pid);
    }
  }

  /* Sources. A source that returned no teams tells us nothing, so it never counts as "missing" a team (PRN-002). */
  const live = sources.filter((s) => s.teams.length > 0);
  const keys = new Map<string, { label: string; teamId: string | null; seen: Map<string, SourceTeam> }>();
  const keyOf = (st: SourceTeam): string => {
    const t = teams.find((x) => (st.teamId !== undefined && x.id === st.teamId) || norm(x.name) === norm(st.name));
    return t ? `t:${t.id}` : `n:${norm(st.name)}`;
  };
  for (const s of live) {
    for (const st of s.teams) {
      const k = keyOf(st);
      const hit = teams.find((x) => `t:${x.id}` === k);
      const e = keys.get(k) ?? { label: hit ? hit.name : st.name, teamId: hit ? hit.id : null, seen: new Map<string, SourceTeam>() };
      e.seen.set(s.source, st);
      keys.set(k, e);
    }
  }
  for (const [k, e] of [...keys].sort((a, b) => a[0].localeCompare(b[0]))) {
    const absent = live.filter((s) => !e.seen.has(s.source)).map((s) => s.source);
    const present = [...e.seen.keys()];
    if (absent.length > 0) {
      add({ kind: 'team-missing-in-source', teamIds: e.teamId ? [e.teamId] : [], sources: absent, detail: `${e.label} is in ${present.join(', ')} but missing from ${absent.join(', ')}.` }, k);
    }
    const vals = (f: 'leadId' | 'memberIds' | 'costCentre'): { source: string; value: string | string[] | null }[] =>
      [...e.seen].filter(([, st]) => st[f] !== undefined).map(([source, st]) => ({ source, value: st[f] as string | string[] | null }));
    for (const f of ['leadId', 'memberIds', 'costCentre'] as const) {
      const v = vals(f);
      if (v.length < 2) continue;
      const first = v[0]!.value;
      const differs = v.some((x) => (f === 'memberIds' ? !sameSet(first as string[], x.value as string[]) : (x.value ?? null) !== (first ?? null)));
      if (differs) {
        add({ kind: 'field-disagreement', teamIds: e.teamId ? [e.teamId] : [], field: f, sources: v.map((x) => x.source), detail: `${e.label}: ${f === 'memberIds' ? 'members' : f === 'leadId' ? 'lead' : 'cost centre'} differs. ${v.map((x) => `${x.source} says ${show(x.value)}`).join('; ')}.` }, `${k}:${f}`);
      }
    }
  }

  const order = new Map(TEAM_FINDING_KINDS.map((k, i) => [k, i]));
  return out.sort((a, b) => (order.get(a.kind)! - order.get(b.kind)!) || a.id.localeCompare(b.id));
}

export interface TeamHealthSummary { problems: number; teams: number; byKind: Record<TeamFindingKind, number> }

/** The answer-first figures: how many problems across how many teams (TEAM-010). */
export function summariseTeamHealth(findings: readonly TeamFinding[]): TeamHealthSummary {
  const byKind = Object.fromEntries(TEAM_FINDING_KINDS.map((k) => [k, 0])) as Record<TeamFindingKind, number>;
  for (const f of findings) byKind[f.kind]++;
  return { problems: findings.length, teams: new Set(findings.flatMap((f) => f.teamIds)).size, byKind };
}

/** What one source says about one team. */
export type TeamObservation = Partial<Omit<SourceTeam, 'teamId'>> & { source: string; observedAt: string };

export interface TeamDifference {
  field: TeamField;
  /** Every value seen, including the current record's, with where it came from. */
  values: { source: string; value: string | string[] | null }[];
  chosen: string | string[] | null;
  chosenFrom: string | null;
  /** True when the proposal changes the record on file. */
  changes: boolean;
}

export interface TeamProposal { record: TeamRecord; differences: TeamDifference[]; changedFields: TeamField[] }

/**
 * Which source wins each field when sources disagree, first to last. Directory groups decide who is on a team,
 * the service catalog decides cost centre and structure, the identity provider decides who leads. A source that is
 * not listed ranks last; a tie goes to the most recent observation (TEAM-012).
 */
export const TEAM_FIELD_PRECEDENCE: Record<TeamField, readonly string[]> = {
  name: ['Service catalog', 'Directory group', 'Microsoft Teams', 'GitHub'],
  leadId: ['Directory group', 'Service catalog', 'Microsoft Teams', 'GitHub'],
  memberIds: ['Directory group', 'Microsoft Teams', 'GitHub', 'Service catalog'],
  costCentre: ['Service catalog', 'Directory group'],
  parentTeamId: ['Service catalog', 'Directory group']
};

const sameVal = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? sameSet(a as string[], b as string[]) : (a ?? null) === (b ?? null));
const clone = (v: string | string[] | null): string | string[] | null => (Array.isArray(v) ? [...v].sort() : v);

/**
 * Merge what the sources say into one proposed record and list every difference. Pure: nothing is applied;
 * a person with the right to edit approves it later (TEAM-011). A field no source provides keeps its current value and provenance.
 */
export function proposeTeam(current: TeamRecord, observations: readonly TeamObservation[], precedence: Record<TeamField, readonly string[]> = TEAM_FIELD_PRECEDENCE): TeamProposal {
  const record: TeamRecord = { ...current, memberIds: [...current.memberIds], sources: { ...current.sources } };
  const differences: TeamDifference[] = [];
  const changedFields: TeamField[] = [];
  for (const f of TEAM_FIELDS) {
    const seen = observations.filter((o) => o[f] !== undefined);
    if (seen.length === 0) continue;
    const rank = (s: string): number => { const i = precedence[f].indexOf(s); return i < 0 ? precedence[f].length : i; };
    const best = [...seen].sort((a, b) => rank(a.source) - rank(b.source) || b.observedAt.localeCompare(a.observedAt) || a.source.localeCompare(b.source))[0]!;
    const chosen = clone(best[f] as string | string[] | null);
    const cur = clone(current[f]);
    const values = [{ source: 'OmniOps record', value: cur }, ...seen.map((o) => ({ source: o.source, value: clone(o[f] as string | string[] | null) }))];
    const distinct = values.some((v) => !sameVal(v.value, values[0]!.value));
    const changes = !sameVal(chosen, cur);
    if (distinct) differences.push({ field: f, values, chosen, chosenFrom: best.source, changes });
    if (changes) {
      changedFields.push(f);
      (record as unknown as Record<string, unknown>)[f] = chosen;
    }
    if (changes || !current.sources[f]) record.sources[f] = { source: best.source, observedAt: best.observedAt };
  }
  return { record, differences, changedFields };
}

export interface ConfirmationStatus {
  teamId: string;
  due: boolean;
  overdue: boolean;
  /** Whole days since the last confirmation; null when never confirmed or the date cannot be read. */
  daysSince: number | null;
  daysOverdue: number;
}

/**
 * Whether a team lead's monthly confirmation is due (TEAM-013). A team never confirmed, or with a date that cannot be read,
 * is due and has no day count. It is due on the last day of the window and overdue after it.
 */
export function confirmationDue(team: Pick<TeamRecord, 'id'>, lastConfirmedAt: string | null, today: string, days = 30): ConfirmationStatus {
  const since = lastConfirmedAt == null ? NaN : daysBetween(lastConfirmedAt.slice(0, 10), today);
  if (!Number.isFinite(since)) return { teamId: team.id, due: true, overdue: true, daysSince: null, daysOverdue: 0 };
  return { teamId: team.id, due: since >= days, overdue: since > days, daysSince: since, daysOverdue: Math.max(0, since - days) };
}
