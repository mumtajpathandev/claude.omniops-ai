import {
  ROLE_RANK, STANDARD, advance, auditEvent, authorize, confirmationDue, coverageSummary, coveragePct, decideCostRec, delegate, evaluate, expiringCommitments, familyCoverage, hasOwner,
  initiativeFromCostRec, orphanedCritical, ownershipCoverage, programRollup, proposeTeam, reopenDue, rollup, runbookCoverage, seriesDirection, summariseTeamHealth, tagCoverage,
  teamHealth, unownedSpend, verify, type Action, type AuditEvent, type Commitment, type CostRecAction, type CriterionId, type DirectoryPerson, type FamilyUsage, type Initiative,
  type Principal, type ProgramResult, type SystemFacts, type TeamField, type TeamObservation, type TeamRecord, type TeamSourceSnapshot, type Tier,
} from '@omniops/domain';
import { ACCOUNT_PREFIX, type Account } from './accounts.ts';
import { HttpError } from './http-error.ts';
import {
  FAMILY_WORDS, KEYS, buildCostRec, isoDay, teamIdOf, type CostRecRecord, type InitiativeRecord, type SystemRecord, type TeamConfirmation,
} from './live-sample.ts';
import { teamConfirm, teamEdit } from './live-authz.ts';
import type { PersonRecord } from './identity/types.ts';
import type { TenantStorage } from './storage/types.ts';

/**
 * The live tenant routes the signed-in app uses (APP-015 to APP-022). Each one reads or changes the tenant's own records through TenantStorage and
 * calls the domain function that owns the rule: tiers, the program, teams, ownership, commitments. Nothing here repeats a rule.
 */
export interface LiveCtx {
  p: Principal; st: TenantStorage; seg: string[]; method: string; body: any; query: URLSearchParams; now: () => Date;
  audit: (e: AuditEvent) => Promise<void>;
  need: (action: Action, extra?: { initiatorId?: string }) => void;
}
export interface LiveReply { status: number; json: unknown }

const ok = (json: unknown, status = 200): LiveReply => ({ status, json });
const sortById = <T extends { id: string }>(l: T[]): T[] => l.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
async function all<T extends { id: string }>(st: TenantStorage, prefix: string): Promise<T[]> { return sortById((await st.listConfigByPrefix<T>(prefix)).map((r) => r.value)); }
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number => (typeof v === 'number' ? v : Number.NaN);
const refuse = (c: LiveCtx, d: { allowed: boolean; code?: string; reason?: string }): void => { if (!d.allowed) throw new HttpError(403, d.code!, d.reason!); };

const PROGRAM_STATUS: Record<string, number> = { BAD_STATE: 409, SELF_APPROVAL: 403 };
const program = (r: ProgramResult): Initiative => { if (!r.ok) throw new HttpError(PROGRAM_STATUS[r.code] ?? 422, r.code, r.message); return r.initiative; };
const REC_STATUS: Record<string, number> = { LEVEL_REQUIRED: 403, DELEGATE_REQUIRED: 403, BAD_STATE: 409, EXPIRED: 409 };

const TIER_NAME = ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3'];
const TIER_MEANING = ['If it is down, the business stops.', 'Major customer or revenue impact.', 'An important internal or supporting service.', 'Low impact.'];

async function profile(st: TenantStorage): Promise<{ name: string | null; sample: boolean }> {
  const p = await st.getConfig<{ name?: string; sample?: boolean }>('profile');
  return { name: p?.name ?? null, sample: p?.sample === true };
}

// ---- systems and tiers ----------------------------------------------------------------------------------------------------------------
const factsOf = (s: SystemRecord): SystemFacts => ({ id: s.id, name: s.name, tier: s.tier, team: s.team, ...s.facts });
function systemView(s: SystemRecord) {
  const checks = evaluate(factsOf(s));
  return { id: s.id, name: s.name, tier: s.tier, tierName: TIER_NAME[s.tier], team: s.team, teamId: s.teamId, owner: s.owner, cost: s.cost, runbook: s.runbook, facts: s.facts, checks,
    verdict: checks.every((c) => c.status === 'pass') ? 'meets' : checks.some((c) => c.status === 'fail') ? 'fails' : 'unproven' };
}

// ---- initiatives -----------------------------------------------------------------------------------------------------------------------
const late = (i: Initiative, today: string): boolean => i.status !== 'verified' && i.status !== 'cancelled' && i.dueDate !== null && i.dueDate < today;
const iniView = (i: InitiativeRecord, today: string) => ({ ...i, overdue: late(i, today) });
const KINDS = ['stale', 'rightsize', 'commitment', 'other'];
/** The next id of a kind: one more than the highest number in use. Records are never deleted, so an id is never reused. */
function nextId(prefix: string, existing: string[], pad = 0): string {
  const top = Math.max(0, ...existing.map((id) => Number(id.replace(/\D+/g, '')) || 0));
  return `${prefix}${String(top + 1).padStart(pad, '0')}`;
}

// ---- teams -----------------------------------------------------------------------------------------------------------------------------
async function peopleOf(st: TenantStorage): Promise<(DirectoryPerson & { level: string | null })[]> {
  const dir = await all<DirectoryPerson>(st, KEYS.person);
  const accounts = (await st.listConfigByPrefix<Account>(ACCOUNT_PREFIX)).map((r) => r.value).filter((a) => a.realm === 'tenant');
  const levelOf = new Map(accounts.map((a) => [a.id, a.level] as const));
  const out: (DirectoryPerson & { level: string | null })[] = dir.map((d) => ({ ...d, level: levelOf.get(d.id) ?? null }));
  const known = new Set(dir.map((d) => d.id));
  for (const a of accounts) if (!known.has(a.id)) out.push({ id: a.id, name: a.name, email: a.email, title: null, managerId: null, team: null, city: null, status: 'active', level: a.level });
  for (const r of await st.listConfigByPrefix<PersonRecord>('idp-person:')) {
    const x = r.value;
    if (known.has(x.id) || levelOf.has(x.id)) continue;
    out.push({ id: x.id, name: x.displayName, email: x.email ?? x.userName, title: x.title ?? null, managerId: x.manager ?? null, team: x.department ?? null, city: null, status: x.active ? 'active' : 'left', level: x.level });
  }
  return out;
}

async function loadTeams(st: TenantStorage) {
  const teams = await all<TeamRecord>(st, KEYS.team);
  const sources = (await st.listConfigByPrefix<TeamSourceSnapshot>(KEYS.teamSource)).map((r) => r.value);
  const systems = await all<SystemRecord>(st, KEYS.system);
  return { teams, sources, systems };
}
async function lastConfirmation(st: TenantStorage, teamId: string): Promise<TeamConfirmation | null> {
  return ((await st.getConfig<TeamConfirmation[]>(KEYS.teamConfirm + teamId)) ?? [])[0] ?? null;
}
async function teamView(st: TenantStorage, t: TeamRecord, systems: SystemRecord[], today: string) {
  const mine = systems.filter((s) => s.teamId === t.id);
  const last = await lastConfirmation(st, t.id);
  return { ...t, systems: mine.length, monthlyCost: mine.reduce((a, s) => a + s.cost, 0), confirmation: { ...confirmationDue(t, last?.at ?? null, today), last } };
}
const TEAM_STRING_FIELDS: TeamField[] = ['leadId', 'costCentre', 'parentTeamId'];
function cleanTeamFields(raw: unknown, self: TeamRecord, teams: TeamRecord[]): Partial<TeamRecord> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(422, 'TEAM_INVALID', 'Send the fields to change as an object.');
  const f = raw as Record<string, unknown>;
  const out: Partial<TeamRecord> = {};
  if ('name' in f) { const n = str(f['name']); if (!n || n.length > 120) throw new HttpError(422, 'TEAM_INVALID', 'A team needs a name of up to 120 characters.'); out.name = n; }
  for (const k of TEAM_STRING_FIELDS) if (k in f) {
    const v = f[k];
    if (v !== null && (typeof v !== 'string' || !v.trim())) throw new HttpError(422, 'TEAM_INVALID', `${k} must be text or null.`);
    (out as Record<string, unknown>)[k] = v === null ? null : (v as string).trim();
  }
  if (out.parentTeamId && (out.parentTeamId === self.id || !teams.some((t) => t.id === out.parentTeamId))) throw new HttpError(422, 'TEAM_INVALID', 'The parent team must be another existing team.');
  if ('memberIds' in f) {
    if (!Array.isArray(f['memberIds']) || f['memberIds'].some((m) => typeof m !== 'string' || !m)) throw new HttpError(422, 'TEAM_INVALID', 'memberIds must be a list of person ids.');
    out.memberIds = [...new Set(f['memberIds'] as string[])];
  }
  return out;
}
function applyFields(t: TeamRecord, fields: Partial<TeamRecord>, source: string, today: string): TeamRecord {
  const next: TeamRecord = { ...t, memberIds: [...t.memberIds], sources: { ...t.sources } };
  for (const [k, v] of Object.entries(fields)) { (next as unknown as Record<string, unknown>)[k] = v; next.sources[k as TeamField] = { source, observedAt: today }; }
  return next;
}
const teamOr404 = async (st: TenantStorage, id: string): Promise<TeamRecord> => {
  const t = await st.getConfig<TeamRecord>(KEYS.team + id);
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'No such team.');
  return t;
};

// ---- ownership -------------------------------------------------------------------------------------------------------------------------
interface OwnershipMark { owner: string; by: string; at: string }
async function ownershipItems(st: TenantStorage) {
  const systems = await all<SystemRecord>(st, KEYS.system);
  const marks = new Map((await st.listConfigByPrefix<OwnershipMark>(KEYS.ownership)).map((r) => [r.key.slice(KEYS.ownership.length), r.value] as const));
  return systems.map((s) => {
    const m = marks.get(s.id);
    const confirmed = hasOwner(s.owner) && m !== undefined && m.owner === s.owner;
    return { id: s.id, name: s.name, tier: s.tier, team: s.team, owner: s.owner, ownerStatus: !hasOwner(s.owner) ? 'unowned' : confirmed ? 'confirmed' : 'unconfirmed',
      confirmedBy: confirmed ? m!.by : null, confirmedAt: confirmed ? m!.at : null, cost: s.cost };
  });
}

// ---- cost recommendations and commitments ----------------------------------------------------------------------------------------------
const PAYMENTS = ['no-upfront', 'partial-upfront', 'all-upfront'];
const COMMIT_KINDS = ['reservation', 'savings-plan', 'committed-use'];
const recView = (r: CostRecRecord, today: string) => ({ ...r, expired: today > r.expiresAt });

async function costRecs(st: TenantStorage, today: string): Promise<CostRecRecord[]> {
  const list = await all<CostRecRecord>(st, KEYS.costRec);
  const reopened = reopenDue(list, today) as CostRecRecord[];
  for (const [i, r] of reopened.entries()) if (r !== list[i]) await st.putConfig(KEYS.costRec + r.id, r);
  return reopened;
}

function monthOf(iso: string): string { return iso.slice(0, 7); }

export async function liveRoute(c: LiveCtx): Promise<LiveReply | undefined> {
  const { p, st, seg, method, body } = c;
  const now = c.now();
  const today = isoDay(now.getTime());
  const at = now;
  const resource = seg[1];
  const done = async (action: string, target: string, detail: string): Promise<void> => c.audit(auditEvent(p.tenantId, p.id, action, target, detail, at));
  const level = ROLE_RANK[p.role];

  if (resource === 'systems' && method === 'GET') {
    c.need('view');
    const systems = await all<SystemRecord>(st, KEYS.system);
    const { sample } = await profile(st);
    if (seg.length === 3) {
      const s = systems.find((x) => x.id === seg[2]);
      if (!s) throw new HttpError(404, 'NOT_FOUND', 'No such system.');
      return ok(systemView(s));
    }
    const facts = systems.map(factsOf);
    return ok({ sample, dataLabel: sample ? 'SAMPLE DATA' : null, systems: systems.map(systemView), rollup: rollup(facts), runbookCoverage: runbookCoverage(facts) });
  }

  if (resource === 'tiers' && seg[2] === 'standard' && seg.length === 3 && method === 'GET') {
    c.need('view');
    return ok({ tiers: ([0, 1, 2, 3] as Tier[]).map((t) => ({ tier: t, name: TIER_NAME[t], meaning: TIER_MEANING[t], criteria: (Object.entries(STANDARD[t]) as [CriterionId, number | true][]).map(([id, v]) => ({ id, label: evaluate({ id: '', name: '', tier: t, team: '', ownerAssigned: true, onCall: true, monitoring: true, runbookReviewedDays: 0, sloTarget: 0, sloActual: 0, drTestedDays: 0, drMetRto: true, restoreTestedDays: 0, criticalOverdue: 0, securityReviewDays: 0 }).find((x) => x.id === id)!.label, maxDays: v === true ? null : v })) })) });
  }

  // ---- initiatives (PRG-001 to PRG-008) ----
  if (resource === 'initiatives') {
    const list = await all<InitiativeRecord>(st, KEYS.initiative);
    if (seg.length === 2 && method === 'GET') { c.need('view'); return ok({ sample: (await profile(st)).sample, initiatives: list.map((i) => iniView(i, today)) }); }
    if (seg.length === 2 && method === 'POST') {
      c.need('program.delegate');
      const title = str(body.title), team = str(body.team), target = num(body.targetMonthly);
      if (!title || title.length > 200 || !team || !KINDS.includes(body.kind) || !(target > 0)) throw new HttpError(422, 'INITIATIVE_INVALID', 'Give a title, a kind (stale, rightsize, commitment or other), a team and a target above zero.');
      const id = nextId('ini-', list.map((i) => i.id));
      const rec: InitiativeRecord = { id, title, kind: body.kind, team, ownerId: null, dueDate: null, targetMonthly: target, verifiedMonthly: null, status: 'proposed', createdAt: at.toISOString(), ...(str(body.note) ? { note: str(body.note) } : {}) };
      await st.putConfig(KEYS.initiative + id, rec);
      await done('initiative.create', id, `${title} (target ${target} a month)`);
      return ok(iniView(rec, today), 201);
    }
    const cur = list.find((i) => i.id === seg[2]);
    if (seg.length === 4 && method === 'POST') {
      if (!cur) throw new HttpError(404, 'NOT_FOUND', 'No such initiative.');
      const save = async (next: Initiative, action: string, detail: string, extra: Partial<InitiativeRecord> = {}): Promise<LiveReply> => {
        const rec: InitiativeRecord = { ...cur, ...next, ...extra };
        await st.putConfig(KEYS.initiative + rec.id, rec);
        await done(action, rec.id, detail);
        return ok(iniView(rec, today));
      };
      if (seg[3] === 'delegate') { c.need('program.delegate'); const n = program(delegate(cur, str(body.ownerId), str(body.dueDate))); return save(n, 'initiative.delegate', `Handed to ${n.ownerId}, due ${n.dueDate}`); }
      if (seg[3] === 'advance') {
        if (cur.ownerId !== p.id) c.need('program.delegate');
        const to = body.to;
        if (to !== 'in-progress' && to !== 'delivered' && to !== 'cancelled') throw new HttpError(422, 'BAD_REQUEST', 'Choose in-progress, delivered or cancelled.');
        const n = program(advance(cur, to));
        return save(n, 'initiative.advance', `Moved to ${to}`);
      }
      if (seg[3] === 'verify') {
        c.need('program.confirm', cur.ownerId ? { initiatorId: cur.ownerId } : {});
        const n = program(verify(cur, p.id, str(body.billingSource), num(body.measuredMonthly)));
        return save(n, 'initiative.verify', `Confirmed ${n.verifiedMonthly} a month against ${n.billingSource}`, { verifiedAt: at.toISOString() });
      }
    }
  }
  if (resource === 'program' && seg[2] === 'rollup' && seg.length === 3 && method === 'GET') {
    c.need('view');
    return ok({ sample: (await profile(st)).sample, ...programRollup(await all<InitiativeRecord>(st, KEYS.initiative), today) });
  }

  // ---- teams and people (TEAM-001 to TEAM-016, PPL-001 to PPL-014) ----
  if (resource === 'people' && seg.length === 2 && method === 'GET') { c.need('view'); return ok({ sample: (await profile(st)).sample, people: await peopleOf(st) }); }
  if (resource === 'teams') {
    const { teams, sources, systems } = await loadTeams(st);
    if (seg.length === 2 && method === 'GET') {
      c.need('view');
      const people = await peopleOf(st);
      const findings = teamHealth(teams, people, systems.map((s) => ({ id: s.id, name: s.name, teamId: s.teamId ?? '', onCall: s.facts.onCall })), sources);
      return ok({ sample: (await profile(st)).sample, teams: await Promise.all(teams.map((t) => teamView(st, t, systems, today))), findings, summary: summariseTeamHealth(findings), sources: sources.map((s) => ({ source: s.source, observedAt: s.observedAt })) });
    }
    if (seg.length === 2 && method === 'POST') {
      refuse(c, teamEdit(p));
      const cur = teams.find((t) => t.id === str(body.teamId));
      if (!cur) throw new HttpError(404, 'NOT_FOUND', 'No such team.');
      if (body.merge === true) {
        const obs: TeamObservation[] = [];
        for (const s of sources) {
          const hit = s.teams.find((x) => x.teamId === cur.id || x.name === cur.name);
          if (hit) { const { teamId: _t, ...rest } = hit; obs.push({ ...rest, source: s.source, observedAt: s.observedAt }); }
        }
        const proposal = proposeTeam(cur, obs);
        if (body.preview === true) return ok({ proposal });
        await st.putConfig(KEYS.team + cur.id, proposal.record);
        await done('team.merge', cur.id, `Applied ${proposal.changedFields.length} field(s) from the sources: ${proposal.changedFields.join(', ') || 'none'}`);
        return ok(await teamView(st, proposal.record, systems, today));
      }
      const fields = cleanTeamFields(body.fields, cur, teams);
      const next = applyFields(cur, fields, 'OmniOps edit', today);
      await st.putConfig(KEYS.team + cur.id, next);
      await done('team.edit', cur.id, `Changed ${Object.keys(fields).join(', ') || 'nothing'}`);
      return ok(await teamView(st, next, systems, today));
    }
    if (seg.length === 4 && seg[3] === 'confirm' && method === 'POST') {
      const cur = await teamOr404(st, seg[2]!);
      refuse(c, teamConfirm(p, cur));
      const result = body.result;
      if (result !== 'confirmed' && result !== 'corrected') throw new HttpError(422, 'BAD_REQUEST', 'Choose confirmed or corrected.');
      if (result === 'corrected' && !str(body.note)) throw new HttpError(422, 'NOTE_REQUIRED', 'Say what was wrong, so the record can be fixed at its source.');
      let next = cur;
      if (body.fields !== undefined) next = applyFields(cur, cleanTeamFields(body.fields, cur, teams), 'Team confirmation', today);
      if (next !== cur) await st.putConfig(KEYS.team + cur.id, next);
      const log = (await st.getConfig<TeamConfirmation[]>(KEYS.teamConfirm + cur.id)) ?? [];
      await st.putConfig(KEYS.teamConfirm + cur.id, [{ by: p.id, at: at.toISOString(), result, note: str(body.note) }, ...log]);
      await done('team.confirm', cur.id, `${result}${str(body.note) ? `: ${str(body.note)}` : ''}`);
      return ok(await teamView(st, next, systems, today));
    }
  }

  // ---- ownership (OWN-001 to OWN-012) ----
  if (resource === 'ownership') {
    if (seg.length === 2 && method === 'GET') {
      c.need('view');
      const items = await ownershipItems(st);
      const systems = await all<SystemRecord>(st, KEYS.system);
      const forTags = systems.map((s) => ({ owner: s.owner, team: s.team, environment: s.environment, costCentre: s.costCentre, tier: String(s.tier) }));
      const orphans = orphanedCritical(systems.map((s) => ({ id: s.id, tier: s.tier, owner: s.owner })));
      return ok({ sample: (await profile(st)).sample, items, coverage: ownershipCoverage(systems), unownedSpend: unownedSpend(systems.map((s) => ({ owner: s.owner, cost: s.cost }))), orphanedCritical: orphans.map((o) => o.id), tags: tagCoverage(forTags) });
    }
    if (seg.length === 4 && method === 'POST' && (seg[3] === 'confirm' || seg[3] === 'assign')) {
      const sys = await st.getConfig<SystemRecord>(KEYS.system + seg[2]);
      if (!sys) throw new HttpError(404, 'NOT_FOUND', 'No such system.');
      const item = async () => (await ownershipItems(st)).find((i) => i.id === sys.id);
      if (seg[3] === 'confirm') {
        refuse(c, teamConfirm(p, (await st.getConfig<TeamRecord>(KEYS.team + (sys.teamId ?? ''))) ?? undefined));
        if (!hasOwner(sys.owner)) throw new HttpError(409, 'NOT_OWNED', 'Nobody owns this system yet. Assign an owner first.');
        await st.putConfig(KEYS.ownership + sys.id, { owner: sys.owner, by: p.id, at: at.toISOString() } satisfies OwnershipMark);
        await done('ownership.confirm', sys.id, `Confirmed ${sys.owner} as owner of ${sys.name}`);
        return ok(await item());
      }
      refuse(c, teamEdit(p));
      const owner = str(body.owner);
      if (!owner || owner.length > 120) throw new HttpError(422, 'OWNER_REQUIRED', 'Name the owner.');
      await st.putConfig(KEYS.system + sys.id, { ...sys, owner, facts: { ...sys.facts, ownerAssigned: hasOwner(owner) } });
      await st.deleteConfig(KEYS.ownership + sys.id);
      await done('ownership.assign', sys.id, `Assigned ${owner} to ${sys.name}`);
      return ok(await item());
    }
  }

  // ---- commitments and cost recommendations (CMT-001 to CMT-014) ----
  if (resource === 'commitments' && seg.length === 2 && method === 'GET') {
    c.need('view');
    const usage = (await st.listConfigByPrefix<FamilyUsage>(KEYS.usage)).map((r) => r.value);
    const held = await all<Commitment>(st, KEYS.commitment);
    const families = familyCoverage(usage, held);
    return ok({ sample: (await profile(st)).sample, summary: coverageSummary(families), families, commitments: held, expiring: expiringCommitments(held, today),
      note: 'Advice only. OmniOps never buys, changes or cancels a commitment; a person does that in the cloud console.' });
  }
  if (resource === 'cost-recommendations') {
    const list = await costRecs(st, today);
    if (seg.length === 2 && method === 'GET') {
      c.need('view');
      const open = list.filter((r) => ['proposed', 'deferred', 'accepted'].includes(r.status) && today <= r.expiresAt);
      return ok({ sample: (await profile(st)).sample, recommendations: list.map((r) => recView(r, today)), estimatedMonthly: Math.round(open.reduce((a, r) => a + r.estimate.monthly, 0) * 100) / 100, label: 'Estimates only. They are never added to verified savings.' });
    }
    if (seg.length === 2 && method === 'POST') {
      if (level < 3) throw new HttpError(403, 'LEVEL_REQUIRED', `Raising a cost recommendation needs L3 or above. You are ${p.role}.`);
      const family = str(body.family), commit = num(body.monthlyCommit), disc = num(body.discountPct);
      if (!FAMILY_WORDS[family] && !(await st.getConfig(KEYS.usage + family))) throw new HttpError(422, 'NO_USAGE', 'There is no usage history for that family.');
      if (!COMMIT_KINDS.includes(body.kind) || (body.termMonths !== 12 && body.termMonths !== 36) || !PAYMENTS.includes(body.payment)) throw new HttpError(422, 'COMMIT_INVALID', 'Choose a kind, a term of 12 or 36 months and a payment option.');
      const usage = await st.getConfig<FamilyUsage>(KEYS.usage + family);
      if (!usage) throw new HttpError(422, 'NO_USAGE', 'There is no usage history for that family.');
      const id = nextId('CRC-', list.map((r) => r.id), 3);
      const built = buildCostRec(id, { id: `CAND-${id}`, family, kind: body.kind, termMonths: body.termMonths, payment: body.payment, monthlyCommit: commit, discountPct: disc }, str(body.why) || 'Raised by hand from usage history.', usage, await all<Commitment>(st, KEYS.commitment), at.getTime());
      if (!('rec' in built)) throw new HttpError(422, ['NO_USAGE', 'ALREADY_COVERED'].includes(built.code) ? built.code : 'COMMIT_INVALID', built.message);
      await st.putConfig(KEYS.costRec + id, built.rec);
      await done('cost-recommendation.create', id, built.rec.title);
      return ok(recView(built.rec, today), 201);
    }
    const cur = list.find((r) => r.id === seg[2]);
    if (seg.length === 4 && method === 'POST' && ['accept', 'defer', 'reject', 'create-initiative'].includes(seg[3]!)) {
      if (!cur) throw new HttpError(404, 'NOT_FOUND', 'No such recommendation.');
      const base = { by: p.id, level, at: today, reason: str(body.reason) };
      const fail = (r: { code: string; message: string }): never => { throw new HttpError(REC_STATUS[r.code] ?? 422, r.code, r.message); };
      if (seg[3] === 'create-initiative') {
        c.need('program.delegate');
        const team = str(body.team);
        if (!team) throw new HttpError(422, 'TEAM_REQUIRED', 'Choose the team that will do the work.');
        const ini = await all<InitiativeRecord>(st, KEYS.initiative);
        const id = nextId('ini-', ini.map((i) => i.id));
        const r = decideCostRec(cur, { ...base, action: 'hand-out', initiativeId: id, canDelegate: true });
        if (!r.ok) return fail(r);
        const initiative: InitiativeRecord = { ...initiativeFromCostRec(cur, team, id), createdAt: at.toISOString() };
        await st.putConfig(KEYS.initiative + id, initiative);
        await st.putConfig(KEYS.costRec + cur.id, { ...cur, ...r.rec });
        await done('cost-recommendation.create-initiative', cur.id, `Initiative ${id} created for ${team}`);
        return ok({ recommendation: recView({ ...cur, ...r.rec }, today), initiative: iniView(initiative, today) }, 201);
      }
      const action: CostRecAction = seg[3] as CostRecAction;
      const r = decideCostRec(cur, { ...base, action, ...(action === 'defer' ? { until: str(body.until) } : {}) });
      if (!r.ok) return fail(r);
      await st.putConfig(KEYS.costRec + cur.id, { ...cur, ...r.rec });
      await done(`cost-recommendation.${action}`, cur.id, `${r.rec.title}: ${r.rec.log[0]!.note}`);
      return ok(recView({ ...cur, ...r.rec }, today));
    }
  }

  // ---- trends (TRD-001 to TRD-010), computed from the tenant's own records ----
  if (resource === 'trends' && seg.length === 2 && method === 'GET') {
    c.need('view');
    const { sample } = await profile(st);
    const ini = await all<InitiativeRecord>(st, KEYS.initiative);
    const SETUP = new Set(['tenant.create', 'tenant.super-admin-accepted']); // account set-up is not a change to the tenant's data
    const audit = (await st.listAudit()).filter((e) => !e.action.startsWith('auth.') && !SETUP.has(e.action));
    const byMonth = (items: string[]): Map<string, number> => { const m = new Map<string, number>(); for (const x of items) m.set(monthOf(x), (m.get(monthOf(x)) ?? 0) + 1); return m; };
    const series: unknown[] = [];
    const mk = (id: string, label: string, unit: string, goodWhen: 'up' | 'down', points: { month: string; value: number }[]): void => {
      if (points.length) series.push({ id, label, unit, goodWhen, points, direction: seriesDirection(points.map((x) => x.value)) });
    };
    const saved = new Map<string, number>();
    for (const i of ini) if (i.status === 'verified' && i.verifiedAt) saved.set(monthOf(i.verifiedAt), (saved.get(monthOf(i.verifiedAt)) ?? 0) + (i.verifiedMonthly ?? 0));
    let running = 0;
    mk('verified-saving', 'Verified saving a month (running total)', 'usd-month', 'up', [...saved.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, value: (running += v) })));
    mk('initiatives-created', 'Initiatives started', 'count', 'up', [...byMonth(ini.map((i) => i.createdAt)).entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, value]) => ({ month, value })));
    mk('changes-recorded', 'Changes recorded in the audit trail', 'count', 'up', [...byMonth(audit.map((e) => e.at)).entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, value]) => ({ month, value })));
    return ok({ sample, series, note: series.length ? `Computed from this organisation's own records${sample ? '. SAMPLE DATA' : ''}.` : 'There is no history yet. Trends appear as initiatives are verified and changes are recorded.' });
  }
  return undefined;
}
