import { recommend, type CostRecommendation, type Commitment, type DirectoryPerson, type FamilyUsage, type Initiative, type TeamRecord, type TeamSourceSnapshot, type Tier } from '@omniops/domain';
import type { TenantStorage } from './storage/types.ts';

/**
 * The SAMPLE data of the demo tenant "Acme Demo": the same facts the prototype screens show (systems, initiatives, teams, people, commitments, cost recommendations),
 * written as the tenant's own records so the signed-in app has something to show (APP-013). Every figure is invented and the tenant is flagged `sample: true`.
 * A tenant created in production never gets any of it. Loading twice changes nothing (APP-014).
 */
export const LIVE_SAMPLE_KEY = 'live-sample';
export const SAMPLE_LABEL = 'SAMPLE DATA';
export const KEYS = {
  system: 'system:', initiative: 'initiative:', team: 'team:', teamSource: 'team-source:', teamConfirm: 'team-confirm:', person: 'dirperson:', ownership: 'ownership:',
  commitment: 'commitment:', usage: 'usage:', costRec: 'costrec:',
} as const;

export interface SystemFactsRecord {
  ownerAssigned: boolean; onCall: boolean; monitoring: boolean; runbookReviewedDays: number | null; sloTarget: number | null; sloActual: number | null;
  drTestedDays: number | null; drMetRto: boolean | null; restoreTestedDays: number | null; criticalOverdue: number | null; securityReviewDays: number | null;
}
export interface SystemRecord { id: string; name: string; tier: Tier; team: string; teamId: string | null; owner: string; cost: number; runbook: string; environment: string; costCentre: string | null; facts: SystemFactsRecord }
export type InitiativeRecord = Initiative & { createdAt: string; verifiedAt?: string };
export type CostRecRecord = CostRecommendation & { why: string; cand: { id: string; family: string; kind: string; termMonths: 12 | 36; payment: string; monthlyCommit: number; discountPct: number }; calc: unknown; createdAt: string };
export interface TeamConfirmation { by: string; at: string; result: 'confirmed' | 'corrected'; note: string }

export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const day = (now: number, n: number): string => isoDay(now + n * 864e5);
export const teamIdOf = (name: string): string => 'tm-' + name.toLowerCase().replace(/ /g, '-');

// tier, name, team, owner label, facts [owner, monitoring, onCall, runbookDays, sloTarget, sloActual, drDays, drMetRto, restoreDays, overdue, securityDays], monthly cost
type Row = [Tier, string, string, string, [number, number, number, number | null, number | null, number | null, number | null, boolean | null, number | null, number | null, number | null], number];
const SYSTEMS: Row[] = [
  [0, 'Payments gateway', 'Payments', 'Priya N.', [1, 1, 1, 40, 99.99, 99.995, 120, true, 45, 0, 200], 118000],
  [0, 'Core ledger', 'Payments', 'Marco D.', [1, 1, 1, 200, 99.99, 99.99, 90, true, 30, 0, 100], 96000],
  [0, 'Identity and sign-in', 'Identity', 'Sofia L.', [1, 1, 1, 60, 99.99, 99.97, 400, true, 60, 1, 300], 64000],
  [0, 'Checkout API', 'Platform', 'Aisha K.', [1, 1, 0, 30, 99.95, 99.96, 150, false, 50, 0, 180], 88000],
  [0, 'Order events (Kafka)', 'Platform', 'Tom W.', [1, 1, 1, 85, 99.95, 99.98, null, null, 70, 0, 250], 72000],
  [0, 'Customer database', 'Data', 'Lena V.', [1, 1, 1, 20, 99.99, 99.995, 100, true, 20, 0, 90], 140000],
  [1, 'Search service', 'Platform', 'Chen W.', [1, 1, 1, 150, 99.9, 99.93, 300, true, 120, 0, null], 54000],
  [1, 'Notification service', 'Platform', 'Omar R.', [1, 1, 1, 300, 99.9, 99.95, 200, true, 100, 2, null], 31000],
  [1, 'Billing jobs', 'Payments', 'Ines G.', [1, 1, 1, 100, 99.9, 99.91, 350, true, 150, 0, null], 28000],
  [1, 'Analytics warehouse', 'Analytics', 'Raj P.', [1, 1, 0, null, 99.5, 99.7, null, null, null, null, null], 122000],
  [1, 'Model serving', 'ML', 'Yuki T.', [1, 1, 1, 170, 99.9, 99.6, 380, true, 160, 0, null], 98000],
  [1, 'Data pipelines', 'Data', 'Lena V.', [1, 1, 1, 60, 99.9, 99.92, 250, true, 90, 0, null], 76000],
  [2, 'Internal admin portal', 'Engineering', 'Dara M.', [1, 1, 0, 300, null, null, null, null, 200, 0, null], 9000],
  [2, 'Reporting service', 'Analytics', 'Raj P.', [1, 0, 0, 400, null, null, null, null, null, 0, null], 14000],
  [2, 'Feature store', 'ML', 'Yuki T.', [1, 1, 0, null, null, null, null, null, 500, 0, null], 22000],
  [2, 'Build runners', 'Infrastructure', 'Hugo B.', [1, 1, 0, 250, null, null, null, null, 300, 0, null], 18000],
  [3, 'Sandbox clusters', 'Engineering', '—', [0, 1, 0, null, null, null, null, null, null, null, null], 6000],
  [3, 'Demo environment', 'Platform', 'Aisha K.', [1, 1, 0, null, null, null, null, null, null, null, null], 3000],
];

const CC: Record<string, string> = { Engineering: 'CC-1000', Platform: 'CC-1010', Payments: 'CC-1020', Identity: 'CC-1030', Infrastructure: 'CC-1040', Data: 'CC-2040', Analytics: 'CC-2050', ML: 'CC-2060' };

export function sampleSystems(): SystemRecord[] {
  return SYSTEMS.map((r, i) => {
    const f = r[4];
    return {
      id: `sys-${i + 1}`, name: r[1], tier: r[0], team: r[2], teamId: teamIdOf(r[2]), owner: r[3], cost: r[5],
      runbook: f[3] == null ? '' : `https://runbooks.example/${r[1].toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, environment: 'production', costCentre: CC[r[2]] ?? null,
      facts: { ownerAssigned: !!f[0], monitoring: !!f[1], onCall: !!f[2], runbookReviewedDays: f[3], sloTarget: f[4], sloActual: f[5], drTestedDays: f[6], drMetRto: f[7], restoreTestedDays: f[8], criticalOverdue: f[9], securityReviewDays: f[10] },
    };
  });
}

export function sampleInitiatives(now: number): InitiativeRecord[] {
  const mk = (id: string, title: string, kind: Initiative['kind'], team: string, ownerId: string | null, due: number | null, target: number, verified: number | null, status: Initiative['status'], billing?: string): InitiativeRecord => ({
    id, title, kind, team, ownerId, dueDate: due === null ? null : day(now, due), targetMonthly: target, verifiedMonthly: verified, status, createdAt: new Date(now - 75 * 864e5).toISOString(),
    ...(billing ? { billingSource: billing, verifiedAt: new Date(now + (due ?? 0) * 864e5).toISOString() } : {}),
  });
  return [
    mk('ini-1', 'Decommission approved stale Kafka clusters', 'stale', 'Platform', 'chen', -12, 9200, 8700, 'verified', 'Cloud billing export, November'),
    mk('ini-2', 'Rightsize analytics warehouse nodes', 'rightsize', 'Analytics', 'dara', -5, 18000, null, 'in-progress'),
    mk('ini-3', 'Move batch jobs to committed-use pricing', 'commitment', 'Data', 'chen', 20, 24000, null, 'in-progress'),
    mk('ini-4', 'Shut down idle ML training clusters', 'stale', 'ML', 'ben', 10, 15500, null, 'delivered'),
    mk('ini-5', 'Delete unattached storage volumes', 'stale', 'Infrastructure', 'aisha', -30, 4100, 4300, 'verified', 'Cloud billing export, October'),
    mk('ini-6', 'Right-size payment gateway replicas', 'rightsize', 'Payments', null, null, 12000, null, 'proposed'),
    mk('ini-7', 'Consolidate duplicate observability tools', 'other', 'Engineering', null, null, 7000, null, 'proposed'),
    mk('ini-8', 'Scale down non-production at night', 'rightsize', 'Platform', 'chen', 35, 11000, null, 'assigned'),
    mk('ini-9', 'Retire old log archive', 'other', 'Identity', null, null, 3000, null, 'cancelled'),
  ];
}

const PEOPLE: [string, string, string | null, string | null, string, string | null, DirectoryPerson['status']][] = [
  ['maya', 'Maya Fischer', 'Chief technology officer', null, 'Engineering', 'London', 'active'],
  ['elena', 'Elena Rossi', 'Head of governance', 'maya', 'Governance', 'London', 'active'],
  ['farid', 'Farid Haddad', 'Technology risk', 'elena', 'Governance', 'London', 'active'],
  ['dara', 'Dara Mensah', 'Engineering manager', 'maya', 'Engineering', 'London', 'active'],
  ['chen', 'Chen Wu', 'Platform engineer', 'dara', 'Platform', 'London', 'active'],
  ['aisha', 'Aisha Khan', 'Service owner, Checkout', 'chen', 'Platform', 'Austin', 'active'],
  ['ben', 'Ben Ortiz', 'SRE, Payments', 'dara', 'Payments', 'Berlin', 'active'],
  ['priya', 'Priya Nair', 'Payments engineer', 'ben', 'Payments', 'Berlin', 'active'],
  ['marco', 'Marco Dias', 'Payments engineer', 'ben', 'Payments', 'Lisbon', 'active'],
  ['ines', 'Ines Garcia', 'Billing engineer', 'ben', 'Payments', 'Lisbon', 'active'],
  ['sofia', 'Sofia Lindqvist', 'Identity lead', 'dara', 'Identity', 'Toronto', 'active'],
  ['tom', 'Tom Walsh', 'Platform engineer', 'chen', 'Platform', 'Austin', 'left'],
  ['omar', 'Omar Rahman', 'Platform engineer', 'chen', 'Platform', 'Toronto', 'active'],
  ['lena', 'Lena Vogel', 'Data lead', 'dara', 'Data', 'Berlin', 'active'],
  ['nina', 'Nina Okafor', 'Data engineer', 'lena', 'Data', 'Berlin', 'active'],
  ['kofi', 'Kofi Boateng', 'Data engineer', 'lena', 'Data', 'London', 'active'],
  ['raj', 'Raj Patel', 'Analytics lead', 'dara', 'Analytics', 'Leeds', 'active'],
  ['mei', 'Mei Zhang', 'Analytics engineer', 'raj', 'Analytics', 'Leeds', 'active'],
  ['sam', 'Sam Reyes', 'BI developer', 'raj', 'Analytics', null, 'active'],
  ['yuki', 'Yuki Tanaka', 'ML lead', 'dara', 'ML', 'Tokyo', 'active'],
  ['leo', 'Leo Marchetti', 'ML engineer', 'yuki', 'ML', 'Berlin', 'active'],
  ['anya', 'Anya Volkov', 'ML engineer', 'yuki', 'ML', 'London', 'left'],
  ['hugo', 'Hugo Brandt', 'Infrastructure lead', 'dara', 'Infrastructure', 'Leeds', 'active'],
  ['jonas', 'Jonas Eriksen', 'Infrastructure engineer', 'hugo', 'Infrastructure', 'Lisbon', 'active'],
  ['fatima', 'Fatima Zahra', 'Infrastructure engineer', 'hugo', 'Infrastructure', 'Toronto', 'active'],
  ['gabe', 'Gabe Lewis', 'Platform operations engineer', 'hugo', 'Platform Ops', 'Leeds', 'active'],
  ['ruth', 'Ruth Adler', null, 'chen', 'Platform', 'London', 'active'],
  ['victor', 'Victor Hale', 'SRE, Platform', null, 'Platform', 'Austin', 'active'],
  ['elif', 'Elif Demir', 'QA engineer', 'dara', 'Engineering', 'Berlin', 'active'],
  ['noah', 'Noah Becker', 'Contract engineer', 'dara', 'Engineering', 'Leeds', 'left'],
  ['zoe', 'Zoe Park', 'Engineer', 'dara', 'Engineering', 'London', 'on-leave'],
];
export function samplePeople(): DirectoryPerson[] {
  return PEOPLE.map((r) => ({ id: r[0], name: r[1], email: `${r[1].toLowerCase().replace(/[^a-z ]/g, '').replace(/ /g, '.')}@acme.example`, title: r[2], managerId: r[3], team: r[4], city: r[5], status: r[6] }));
}

export function sampleTeams(now: number): { teams: TeamRecord[]; sources: TeamSourceSnapshot[]; confirmations: Record<string, TeamConfirmation[]> } {
  const mk = (name: string, lead: string | null, members: string[], cc: string | null, parent: string | null): TeamRecord => {
    const t: TeamRecord = { id: teamIdOf(name), name, leadId: lead, memberIds: members, costCentre: cc, parentTeamId: parent ? teamIdOf(parent) : null, sources: {} };
    const prov = (f: 'costCentre' | 'parentTeamId' | 'name' | 'leadId' | 'memberIds') => ({ source: f === 'costCentre' || f === 'parentTeamId' ? 'Service catalog' : 'Directory group', observedAt: day(now, f === 'costCentre' ? 0 : -1) });
    t.sources.name = prov('name'); t.sources.memberIds = prov('memberIds'); t.sources.parentTeamId = prov('parentTeamId');
    if (lead !== null) t.sources.leadId = prov('leadId');
    if (cc !== null) t.sources.costCentre = prov('costCentre');
    return t;
  };
  const teams = [
    mk('Engineering', 'dara', ['dara', 'elif', 'noah', 'zoe'], 'CC-1000', null),
    mk('Platform', 'chen', ['chen', 'aisha', 'tom', 'omar', 'ruth', 'victor', 'hugo'], 'CC-1010', 'Engineering'),
    mk('Payments', 'ben', ['ben', 'priya', 'marco', 'ines'], 'CC-1020', 'Engineering'),
    mk('Identity', 'sofia', ['sofia'], 'CC-1030', 'Engineering'),
    mk('Infrastructure', 'hugo', ['hugo', 'jonas', 'fatima', 'gabe', 'chen'], 'CC-1040', 'Engineering'),
    mk('Data', 'lena', ['lena', 'nina', 'kofi'], 'CC-2040', 'Engineering'),
    mk('Analytics', null, ['raj', 'mei', 'sam'], 'CC-2050', 'Data'),
    mk('ML', 'yuki', ['yuki', 'leo', 'anya'], null, 'Data'),
    mk('Platform Ops', null, ['hugo', 'jonas', 'fatima', 'gabe'], 'CC-1011', 'Platform'),
    mk('Governance', 'elena', ['elena', 'farid'], 'CC-3000', null),
  ];
  const S1 = { source: 'Directory group', observedAt: day(now, 0) }, S2 = { source: 'GitHub', observedAt: day(now, -2) }, S3 = { source: 'Service catalog', observedAt: day(now, 0) };
  const id = teamIdOf;
  const sources: TeamSourceSnapshot[] = [
    { ...S1, teams: teams.map((t) => ({ teamId: t.id, name: t.name, leadId: t.name === 'Analytics' ? 'raj' : t.leadId, memberIds: [...t.memberIds], costCentre: t.name === 'ML' ? 'CC-2060' : t.costCentre, parentTeamId: t.parentTeamId })) },
    { ...S2, teams: [
      { name: 'Engineering', memberIds: ['dara', 'elif', 'zoe'] },
      { name: 'Platform', leadId: 'chen', memberIds: ['chen', 'aisha', 'omar', 'victor', 'hugo', 'gabe'] },
      { name: 'Payments', leadId: 'ben', memberIds: ['ben', 'priya', 'marco', 'ines'] },
      { name: 'Infrastructure', leadId: 'hugo', memberIds: ['hugo', 'jonas', 'fatima', 'gabe', 'chen'] },
      { name: 'Data', leadId: 'lena', memberIds: ['lena', 'nina', 'kofi'] },
      { name: 'Analytics', leadId: 'mei', memberIds: ['raj', 'mei', 'sam'] },
      { name: 'ML', leadId: 'leo', memberIds: ['yuki', 'leo'] },
      { name: 'Platform Ops', memberIds: ['hugo', 'jonas', 'fatima', 'gabe'] }] },
    { ...S3, teams: [
      { name: 'Engineering', leadId: 'dara', costCentre: 'CC-1000' },
      { name: 'Platform', leadId: 'chen', costCentre: 'CC-1010', parentTeamId: id('Engineering') },
      { name: 'Payments', leadId: 'ben', costCentre: 'CC-1020', parentTeamId: id('Engineering') },
      { name: 'Identity', leadId: 'sofia', costCentre: 'CC-1030', parentTeamId: id('Engineering') },
      { name: 'Infrastructure', leadId: 'hugo', costCentre: 'CC-1040', parentTeamId: id('Engineering') },
      { name: 'Data', leadId: 'lena', costCentre: 'CC-2040', parentTeamId: id('Engineering') },
      { name: 'Analytics', leadId: 'raj', costCentre: 'CC-2050', parentTeamId: id('Data') },
      { name: 'ML', leadId: 'yuki', costCentre: 'CC-2060', parentTeamId: id('Data') }] },
  ];
  const c = (n: string, by: string, d: number, result: TeamConfirmation['result'], note = ''): [string, TeamConfirmation] => [id(n), { by, at: new Date(now + d * 864e5).toISOString(), result, note }];
  const confirmations: Record<string, TeamConfirmation[]> = {};
  for (const [tid, rec] of [c('Engineering', 'dara', -5, 'confirmed'), c('Platform', 'chen', -12, 'confirmed'), c('Data', 'lena', -29, 'confirmed'), c('ML', 'yuki', -33, 'corrected', 'Cost centre moved to CC-2060.'), c('Payments', 'ben', -41, 'confirmed'), c('Governance', 'elena', -18, 'confirmed')]) confirmations[tid] = [rec];
  return { teams, sources, confirmations };
}

const series = (floor: number, peak: number, n: number, seed: number): number[] => Array.from({ length: n }, (_, i) => {
  const w = Math.sin(i * 1.7 + seed) * 0.5 + 0.5, spike = (i * 7 + seed) % 11 === 0 ? 1 : 0;
  return Math.round(floor + (peak - floor) * (spike ? 1 : w * 0.55));
});
export const sampleUsage = (): FamilyUsage[] => [
  { family: 'compute', samples: series(2100, 3400, 90, 1) }, { family: 'database', samples: series(900, 1250, 90, 3) },
  { family: 'cache', samples: series(300, 380, 60, 5) }, { family: 'storage', samples: series(520, 610, 90, 2) },
];
export const sampleCommitments = (now: number): Commitment[] => [
  { id: 'HLD-1', family: 'compute', kind: 'savings-plan', monthlyCommit: 30000, usedMonthly: 27600, endDate: day(now, 45) },
  { id: 'HLD-2', family: 'compute', kind: 'reservation', monthlyCommit: 12000, usedMonthly: 12000, endDate: day(now, 200) },
  { id: 'HLD-3', family: 'database', kind: 'reservation', monthlyCommit: 12000, usedMonthly: 7800, endDate: day(now, 22) },
  { id: 'HLD-4', family: 'storage', kind: 'committed-use', monthlyCommit: 9000, usedMonthly: 8700, endDate: day(now, 310) },
];

export const KIND_WORDS: Record<string, string> = { reservation: 'Reservation', 'savings-plan': 'Savings plan', 'committed-use': 'Committed use' };
export const FAMILY_WORDS: Record<string, string> = { compute: 'Compute', database: 'Database', cache: 'Cache', storage: 'Storage' };
export const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

/** Builds a proposed commitment recommendation from usage, like the prototype's screen does. Returns null when the domain refuses it. */
export function buildCostRec(id: string, cand: CostRecRecord['cand'], why: string, usage: FamilyUsage, held: Commitment[], now: number): { rec: CostRecRecord } | { code: string; message: string } {
  const r = recommend(cand as Parameters<typeof recommend>[0], usage, held);
  if (!r.ok) return { code: r.code, message: r.message };
  const calc = r.recommendation;
  const years = cand.termMonths / 12;
  const already = held.filter((h) => h.family === cand.family).reduce((a, h) => a + h.monthlyCommit, 0);
  return { rec: {
    id, kind: 'commitment', why, cand, calc, createdAt: new Date(now).toISOString(),
    title: `${KIND_WORDS[cand.kind] ?? cand.kind}: commit ${usd(calc.commitMonthly)} a month of ${(FAMILY_WORDS[cand.family] ?? cand.family).toLowerCase()} for ${years} ${years === 1 ? 'year' : 'years'}`,
    scope: FAMILY_WORDS[cand.family] ?? cand.family,
    evidence: [`Steady ${cand.family} usage is ${usd(calc.baselineMonthly)} a month, the lowest of ${calc.sampleCount} days.`, `Existing commitments cover ${usd(already)} a month, leaving ${usd(Math.max(0, calc.baselineMonthly - already))} uncovered.`],
    assumptions: calc.estimate.assumptions, confidence: calc.estimate.confidence, estimate: { isEstimate: true, monthly: calc.estimate.monthly },
    ownerId: null, status: 'proposed', expiresAt: day(now, 30), deferredUntil: null, initiativeId: null,
    log: [{ at: day(now, 0), by: 'Commitment analysis (read-only)', action: 'propose' as 'reopen', note: 'Proposed from usage history. Advisory only.' }] // 'propose' is the first log line of a recommendation; the domain type lists only later actions,
  } };
}

/** Loads the sample into a tenant. Returns false (and writes nothing) when it is already loaded. */
export async function loadLiveSample(st: TenantStorage, nowMs: number, name = 'Acme Demo'): Promise<boolean> {
  if (await st.getConfig(LIVE_SAMPLE_KEY)) return false;
  for (const s of sampleSystems()) await st.putConfig(KEYS.system + s.id, s);
  for (const i of sampleInitiatives(nowMs)) await st.putConfig(KEYS.initiative + i.id, i);
  const t = sampleTeams(nowMs);
  for (const x of t.teams) await st.putConfig(KEYS.team + x.id, x);
  for (const [i, s] of t.sources.entries()) await st.putConfig(KEYS.teamSource + String(i + 1), s);
  for (const [id, list] of Object.entries(t.confirmations)) await st.putConfig(KEYS.teamConfirm + id, list);
  for (const p of samplePeople()) await st.putConfig(KEYS.person + p.id, p);
  const usage = sampleUsage(), held = sampleCommitments(nowMs);
  for (const u of usage) await st.putConfig(KEYS.usage + u.family, u);
  for (const c of held) await st.putConfig(KEYS.commitment + c.id, c);
  const cands = [
    ['CRC-001', { id: 'CAND-1', family: 'compute', kind: 'savings-plan', termMonths: 12, payment: 'no-upfront', monthlyCommit: 20000, discountPct: 28 }, 'Steady compute is not covered above the commitments you already hold.'],
    ['CRC-002', { id: 'CAND-2', family: 'database', kind: 'reservation', termMonths: 36, payment: 'partial-upfront', monthlyCommit: 8000, discountPct: 41 }, 'Database usage never fell below this level in 90 days.'],
    ['CRC-003', { id: 'CAND-3', family: 'cache', kind: 'reservation', termMonths: 12, payment: 'all-upfront', monthlyCommit: 9000, discountPct: 32 }, 'Cache has no commitment at all, and its floor is steady.'],
  ] as const;
  for (const [id, cand, why] of cands) {
    const r = buildCostRec(id, cand as unknown as CostRecRecord['cand'], why, usage.find((u) => u.family === cand.family)!, held, nowMs);
    if ('rec' in r) await st.putConfig(KEYS.costRec + id, r.rec);
  }
  await st.putConfig('profile', { ...(await st.getConfig<object>('profile') ?? {}), name, sample: true, createdAt: new Date(nowMs).toISOString() });
  await st.putConfig(LIVE_SAMPLE_KEY, { loadedAt: new Date(nowMs).toISOString(), label: SAMPLE_LABEL });
  return true;
}

/** Removes the sample records of a tenant (and nothing the tenant added under other keys is touched except records of the same kinds). */
export async function unloadLiveSample(st: TenantStorage): Promise<number> {
  let n = 0;
  for (const prefix of Object.values(KEYS)) for (const r of await st.listConfigByPrefix(prefix)) { await st.deleteConfig(r.key); n++; }
  if (await st.getConfig(LIVE_SAMPLE_KEY)) { await st.deleteConfig(LIVE_SAMPLE_KEY); n++; }
  const p = await st.getConfig<Record<string, unknown>>('profile');
  if (p) await st.putConfig('profile', { ...p, sample: false });
  return n;
}
