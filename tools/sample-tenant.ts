import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Relative paths: tools/ is outside the workspace packages, so it cannot use the @omniops/* names.
import { SimConnector } from '../packages/collector/src/index.ts';
import { STANDARD, type Principal, type RoleName, type Tier } from '../packages/domain/src/index.ts';
import { createApp } from '../apps/api/src/app.ts';
import { DIRECTORY_KEY } from '../apps/api/src/people.ts';
import type { StorageRouter } from '../apps/api/src/storage/router.ts';
import { ensureRegistered } from '../apps/api/src/tenancy.ts';

/**
 * The dummy tenant "Acme Demo" (SMP-001 to SMP-008). Everything in it arrives through the real bulk upload flow:
 * upload, preview, submit by one L5, approve by a different L5, applied, with evidence kept (DAT-029 to DAT-038).
 * Nothing here is committed as data: the CSV files are written to a git-ignored folder and the rows live in the database.
 */
export const DEMO_TENANT = 'sample-acme-demo';
export const DEMO_NAME = 'SAMPLE - Acme Demo (DEMO DATA, not a real customer)';
export const DEMO_LABEL = 'SAMPLE / DEMO DATA';
export const SUBMITTER = 'demo-lena';
export const APPROVER = 'demo-ravi';
export const SUPER_ADMIN = 'demo-sasha';

// ---- people (levels, roles) --------------------------------------------------------------------------------------------
type Level = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
interface Person { id: string; name: string; level: Level; team: string; title: string; roles?: RoleName[] }
const P = (id: string, name: string, level: Level, team: string, title: string, roles?: RoleName[]): Person => ({ id: `demo-${id}`, name, level, team, title, ...(roles ? { roles } : {}) });
export const PEOPLE: Person[] = [
  P('sasha', 'Sasha Okafor', 'L5', 'platform-sre', 'VP Engineering, tenant super administrator', ['tenant-super-admin']),
  P('dana', 'Dana Reyes', 'L4', 'platform-sre', 'Platform lead, tenant administrator', ['tenant-admin']),
  P('audrey', 'Audrey Voss', 'L2', 'platform-sre', 'Internal auditor', ['auditor']),
  P('kofi', 'Kofi Mensah', 'L3', 'platform-sre', 'Site reliability engineer'),
  P('lena', 'Lena Hart', 'L5', 'data-platform', 'Head of Data Platform, submits bulk uploads'),
  P('mei', 'Mei Tanaka', 'L4', 'data-platform', 'Data platform lead'),
  P('joao', 'Joao Pires', 'L3', 'data-platform', 'Data engineer'),
  P('ravi', 'Ravi Menon', 'L5', 'payments', 'Head of Payments, approves bulk uploads'),
  P('nia', 'Nia Adeyemi', 'L4', 'payments', 'Payments lead'),
  P('hugo', 'Hugo Brandt', 'L3', 'payments', 'Backend engineer'),
  P('ines', 'Ines Duarte', 'L4', 'checkout', 'Checkout lead'),
  P('chris', 'Chris Walker', 'L3', 'checkout', 'Backend engineer'),
  P('pia', 'Pia Larsen', 'L2', 'checkout', 'Support engineer'),
  P('omar', 'Omar Haddad', 'L4', 'identity', 'Identity lead'),
  P('sana', 'Sana Qureshi', 'L3', 'identity', 'Security engineer'),
  P('eli', 'Eli Shapiro', 'L2', 'identity', 'Junior engineer'),
  P('viktor', 'Viktor Novak', 'L4', 'search', 'Search lead'),
  P('yuki', 'Yuki Sato', 'L3', 'search', 'Search engineer'),
  P('vic', 'Vic Viewer', 'L1', 'search', 'Stakeholder, read-only access'),
  P('tomas', 'Tomas Ek', 'L4', 'messaging', 'Messaging lead'),
  P('amara', 'Amara Obi', 'L3', 'messaging', 'Messaging engineer'),
  P('theo', 'Theo Lindqvist', 'L3', 'internal-tools', 'Senior engineer, tenant administrator', ['tenant-admin']),
  P('bea', 'Bea Costa', 'L4', 'internal-tools', 'Internal tools lead'),
  P('zane', 'Zane Pike', 'L2', 'internal-tools', 'Engineer'),
];
const LEADS: Record<string, string> = { 'platform-sre': 'demo-dana', 'data-platform': 'demo-lena', payments: 'demo-ravi', checkout: 'demo-ines', identity: 'demo-omar', search: 'demo-viktor', messaging: 'demo-tomas', 'internal-tools': 'demo-bea' };
const TEAMS = Object.keys(LEADS);
const teamName = (id: string) => id.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');
const emailOf = (id: string) => `${id.replace(/^demo-/, '')}@acme-demo.example`;

/** Principals for the directory: the same people, with their level and roles. */
export function demoPrincipals(): Principal[] {
  return PEOPLE.map((p) => ({ id: p.id, tenantId: DEMO_TENANT, role: p.level, email: emailOf(p.id), ...(p.roles ? { roles: p.roles } : {}) }));
}

// ---- the data -----------------------------------------------------------------------------------------------------------
type System = [name: string, team: string, tier: Tier, profile: 'M' | 'F' | 'U'];
/** 48 systems. M meets its tier's standard, F fails at least one criterion, U has only missing evidence (unproven). */
const SYSTEMS: System[] = [
  ['payments-api', 'payments', 0, 'M'], ['ledger', 'payments', 0, 'F'], ['card-vault', 'payments', 0, 'M'], ['auth-gateway', 'identity', 0, 'F'], ['ingress-proxy', 'platform-sre', 0, 'F'], ['secrets-manager', 'platform-sre', 0, 'U'],
  ['checkout-web', 'checkout', 1, 'M'], ['cart-service', 'checkout', 1, 'M'], ['pricing-engine', 'checkout', 1, 'F'], ['fraud-scoring', 'payments', 1, 'M'], ['payouts', 'payments', 1, 'F'], ['user-profile', 'identity', 1, 'M'],
  ['session-store', 'identity', 1, 'U'], ['event-bus', 'data-platform', 1, 'F'], ['search-api', 'search', 1, 'M'], ['push-gateway', 'messaging', 1, 'U'], ['service-mesh', 'platform-sre', 1, 'F'], ['backup-vault', 'platform-sre', 1, 'U'],
  ['promo-engine', 'checkout', 2, 'M'], ['tax-service', 'checkout', 2, 'M'], ['invoicing', 'payments', 2, 'F'], ['reconciliation', 'payments', 2, 'M'], ['sso-bridge', 'identity', 2, 'M'], ['mfa-service', 'identity', 2, 'U'],
  ['warehouse-loader', 'data-platform', 2, 'M'], ['stream-processor', 'data-platform', 2, 'F'], ['feature-store', 'data-platform', 2, 'M'], ['indexer', 'search', 2, 'M'], ['email-sender', 'messaging', 2, 'F'], ['template-renderer', 'messaging', 2, 'M'],
  ['sms-gateway', 'messaging', 2, 'U'], ['ci-runners', 'platform-sre', 2, 'M'], ['observability-stack', 'platform-sre', 2, 'F'], ['artifact-registry', 'platform-sre', 2, 'U'],
  ['consent-registry', 'identity', 3, 'M'], ['metadata-catalog', 'data-platform', 3, 'M'], ['batch-scheduler', 'data-platform', 3, 'M'], ['data-quality', 'data-platform', 3, 'F'], ['query-suggest', 'search', 3, 'M'], ['ranking-model', 'search', 3, 'M'],
  ['notification-prefs', 'messaging', 3, 'M'], ['dns-internal', 'platform-sre', 3, 'M'], ['admin-console', 'internal-tools', 3, 'M'], ['support-desk', 'internal-tools', 3, 'F'], ['hr-portal', 'internal-tools', 3, 'M'], ['wiki', 'internal-tools', 3, 'M'],
  ['status-page', 'internal-tools', 3, 'M'], ['license-manager', 'internal-tools', 3, 'F'],
];
const CRITICALITY = ['Critical', 'High', 'Medium', 'Low'] as const;
const SLO_TARGET: Record<Tier, number> = { 0: 99.99, 1: 99.9, 2: 99.5, 3: 99 };
const sysId = (i: number) => `demo-sys-${String(i + 1).padStart(3, '0')}`;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (r: () => number, lo: number, hi: number) => Math.round(lo + r() * (hi - lo));

type Row = Record<string, string>;
const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (cols: string[], rows: Row[]): string => `${[cols, ...rows.map((r) => cols.map((c) => r[c] ?? ''))].map((r) => r.map(csvCell).join(',')).join('\n')}\n`;
const tag = { 'Data label': DEMO_LABEL };

export const SYSTEM_COLS = ['System ID', 'Name', 'Criticality', 'Team', 'Owner', 'Monitoring', 'On-call', 'Runbook age days', 'SLO target', 'SLO actual', 'DR test age days', 'DR met RTO', 'Restore test age days', 'Overdue critical fixes', 'Security review age days', 'Data label'];

/** Facts for one system, built from the tier's own standard so a "meeting" system really meets it and a "failing" one really does not. */
export function systemRow(i: number): Row {
  const [name, team, tier, profile] = SYSTEMS[i]!;
  const r = rng(1000 + i);
  const std = STANDARD[tier];
  const limit = (k: keyof typeof std) => (typeof std[k] === 'number' ? (std[k] as number) : 365);
  const owners = PEOPLE.filter((p) => p.team === team && p.level >= 'L3');
  const row: Row = {
    'System ID': sysId(i), Name: `[SAMPLE] ${name}`, Criticality: CRITICALITY[tier], Team: team, Owner: owners[i % owners.length]!.id,
    Monitoring: 'yes', 'On-call': 'yes', 'Runbook age days': String(between(r, 10, Math.max(20, limit('runbook') - 15))),
    'SLO target': String(SLO_TARGET[tier]), 'SLO actual': String(Math.round((SLO_TARGET[tier] + 0.01 + r() * 0.05) * 100) / 100),
    'DR test age days': String(between(r, 10, Math.max(20, limit('dr') - 20))), 'DR met RTO': 'yes',
    'Restore test age days': String(between(r, 5, Math.max(15, limit('restore') - 15))), 'Overdue critical fixes': '0',
    'Security review age days': String(between(r, 20, Math.max(40, limit('security') - 30))), ...tag,
  };
  const criteria = Object.keys(std) as (keyof typeof std)[];
  if (profile === 'F') {
    // Break one criterion of this tier, and a second one for every third failing system.
    const breaks = [criteria[i % criteria.length]!, ...(i % 3 === 0 ? [criteria[(i + 3) % criteria.length]!] : [])];
    for (const c of breaks) {
      if (c === 'owner') row['Owner'] = '';
      else if (c === 'monitoring') row['Monitoring'] = 'no';
      else if (c === 'oncall') row['On-call'] = 'no';
      else if (c === 'runbook') row['Runbook age days'] = String(limit('runbook') + between(r, 30, 200));
      else if (c === 'slo') row['SLO actual'] = String(Math.round((SLO_TARGET[tier] - 0.05 - r() * 0.3) * 100) / 100);
      else if (c === 'dr') row['DR met RTO'] = 'no';
      else if (c === 'restore') row['Restore test age days'] = String(limit('restore') + between(r, 20, 150));
      else if (c === 'patching') row['Overdue critical fixes'] = String(between(r, 1, 4));
      else row['Security review age days'] = String(limit('security') + between(r, 30, 200));
    }
  } else if (profile === 'U') {
    // Evidence is missing, which is "unknown", never a pass (PRN-002): leave the measured facts empty.
    const measured = criteria.filter((c) => ['restore', 'dr', 'patching', 'security', 'runbook'].includes(c));
    for (const c of [measured[i % measured.length]!, measured[(i + 1) % measured.length]!]) {
      if (c === 'restore') row['Restore test age days'] = '';
      else if (c === 'dr') { row['DR test age days'] = ''; row['DR met RTO'] = ''; }
      else if (c === 'patching') row['Overdue critical fixes'] = '';
      else if (c === 'security') row['Security review age days'] = '';
      else row['Runbook age days'] = '';
    }
  }
  return row;
}
const systemRows = () => SYSTEMS.map((_, i) => systemRow(i));

const ym = (ms: number, back: number) => { const d = new Date(ms); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 7); };
export const COST_COLS = ['Cost line ID', 'System ID', 'Month', 'Monthly cost', 'Monthly budget', 'Data label'];
export function costRows(nowMs: number): Row[] {
  const rows: Row[] = [];
  SYSTEMS.forEach(([, , tier], i) => {
    const r = rng(5000 + i);
    const [lo, hi] = [[18000, 60000], [6000, 20000], [1500, 6000], [300, 1500]][tier]!;
    const last = between(r, lo!, hi!);
    for (const [back, cost] of [[2, Math.round(last * (0.93 + r() * 0.12))], [1, last]] as const) {
      rows.push({
        'Cost line ID': `demo-cost-${sysId(i)}-${ym(nowMs, back)}`, 'System ID': sysId(i), Month: ym(nowMs, back), 'Monthly cost': String(cost),
        'Monthly budget': String(Math.round(last * (0.88 + r() * 0.24))), ...tag,
      });
    }
  });
  return rows;
}

export const TEAM_COLS = ['Team ID', 'Name', 'Lead', 'Cost center', 'Headcount', 'On-call channel', 'Data label'];
const teamRows = (): Row[] => TEAMS.map((t, i) => ({
  'Team ID': t, Name: `[SAMPLE] ${teamName(t)}`, Lead: LEADS[t]!, 'Cost center': `CC-${4100 + i * 10}`,
  Headcount: String(PEOPLE.filter((p) => p.team === t).length), 'On-call channel': `#demo-oncall-${t}`, ...tag,
}));
export const PEOPLE_COLS = ['Person ID', 'Name', 'Level', 'Team', 'Title', 'Email', 'Data label'];
const peopleRows = (): Row[] => PEOPLE.map((p) => ({ 'Person ID': p.id, Name: `[SAMPLE] ${p.name}`, Level: p.level, Team: p.team, Title: p.title, Email: emailOf(p.id), ...tag }));

export const INIT_COLS = ['Initiative ID', 'Title', 'Kind', 'Team', 'Owner', 'Due date', 'Target monthly saving', 'Verified monthly saving', 'Status', 'Billing source', 'Data label'];
type Init = [id: string, title: string, kind: string, team: string, owner: string, dueDays: number | null, target: number, verified: number | null, status: string, source: string];
const INITS: Init[] = [
  ['01', 'Retire 40 idle EC2 instances', 'stale', 'data-platform', 'demo-mei', -45, 18000, 15200, 'verified', 'AWS CUR, November'],
  ['02', 'Right-size Kafka brokers', 'rightsize', 'data-platform', 'demo-joao', -10, 9500, null, 'delivered', ''],
  ['03', 'Cover steady compute with a one-year savings plan', 'commitment', 'platform-sre', 'demo-kofi', 30, 42000, null, 'in-progress', ''],
  ['04', 'Delete orphaned EBS snapshots', 'stale', 'platform-sre', 'demo-dana', -60, 3100, 3400, 'verified', 'AWS CUR, October'],
  ['05', 'Downsize the search cluster off-peak', 'rightsize', 'search', 'demo-yuki', -5, 7200, null, 'in-progress', ''],
  ['06', 'Move cold logs to the archive tier', 'other', 'platform-sre', 'demo-kofi', 20, 11000, null, 'assigned', ''],
  ['07', 'Right-size the payments database replicas', 'rightsize', 'payments', 'demo-hugo', -2, 8800, null, 'assigned', ''],
  ['08', 'Reserved capacity for the Redis fleet', 'commitment', 'checkout', '', null, 6400, null, 'proposed', ''],
  ['09', 'Consolidate staging environments', 'stale', 'internal-tools', 'demo-bea', 45, 5200, null, 'in-progress', ''],
  ['10', 'Remove unused load balancers', 'stale', 'identity', 'demo-sana', -20, 1900, 1750, 'verified', 'AWS CUR, November'],
  ['11', 'Spot instances for CI runners', 'other', 'platform-sre', 'demo-kofi', 5, 6900, null, 'delivered', ''],
  ['12', 'Cancel unused SaaS licences', 'other', 'internal-tools', '', null, 4300, null, 'proposed', ''],
  ['13', 'Tune message retention', 'rightsize', 'messaging', 'demo-amara', -30, 2500, null, 'cancelled', ''],
  ['14', 'Compress warehouse storage', 'other', 'data-platform', 'demo-lena', 60, 12800, null, 'assigned', ''],
];
const day = (nowMs: number, d: number) => new Date(nowMs + d * 86_400_000).toISOString().slice(0, 10);
export function initiativeRows(nowMs: number): Row[] {
  return INITS.map(([id, title, kind, team, owner, due, target, verified, status, source]) => ({
    'Initiative ID': `demo-init-${id}`, Title: `[SAMPLE] ${title}`, Kind: kind, Team: team, Owner: owner, 'Due date': due === null ? '' : day(nowMs, due),
    'Target monthly saving': String(target), 'Verified monthly saving': verified === null ? '' : String(verified), Status: status, 'Billing source': source, ...tag,
  }));
}
/** The same file with four deliberate mistakes: a date nobody can read, a kind that does not exist, a number written in words, and a repeated ID. */
export function initiativeRowsWithErrors(nowMs: number): Row[] {
  const rows = initiativeRows(nowMs);
  rows[4]!['Due date'] = 'end of next quarter-ish';
  rows[7]!['Kind'] = 'magic';
  rows[11]!['Target monthly saving'] = 'about 4k';
  rows[13]!['Initiative ID'] = 'demo-init-13';
  return rows;
}
export function systemUpdateRows(): Row[] {
  return [3, 4, 8, 10, 13, 16].map((i) => ({ 'System ID': sysId(i), 'Runbook age days': '7', 'Restore test age days': '14' }));
}

// ---- the types, defined the way the app does (DAT-012) ------------------------------------------------------------------
interface TypeSpec { key: string; name: string; family: string; fieldLines: string; choices?: Record<string, string[]>; stale?: boolean }
const SPECS: TypeSpec[] = [
  { key: 'teams', name: 'SAMPLE Acme Demo - Teams', family: 'teams', stale: false, fieldLines: 'Team ID: Text\nName: Text (managed)\nLead: Text (managed)\nCost center: Text (managed)\nHeadcount: Number (managed)\nOn-call channel: Text (managed)\nData label: Text (managed)' },
  { key: 'people', name: 'SAMPLE Acme Demo - People', family: 'people', stale: false, choices: { Level: ['L1', 'L2', 'L3', 'L4', 'L5'] }, fieldLines: 'Person ID: Text\nName: Text (managed)\nLevel: Choice (managed)\nTeam: Text (managed)\nTitle: Text (managed)\nEmail: Text (managed)\nData label: Text (managed)' },
  {
    key: 'systems', name: 'SAMPLE Acme Demo - Systems', family: 'systems', choices: { Criticality: [...CRITICALITY] },
    fieldLines: ['System ID: Text', 'Name: Text (managed)', 'Criticality: Choice (managed)', 'Team: Text (managed)', 'Owner: Text (managed)', 'Monitoring: Yes or no (managed)', 'On-call: Yes or no (managed)',
      'Runbook age days: Number (managed)', 'SLO target: Number (managed)', 'SLO actual: Number (managed)', 'DR test age days: Number (managed)', 'DR met RTO: Yes or no (managed)',
      'Restore test age days: Number (managed)', 'Overdue critical fixes: Number (managed)', 'Security review age days: Number (managed)', 'Data label: Text (managed)',
      'Cloud account: Text'].join('\n'), // the last one is discovered: only a source can set it, so an upload that names it is refused (DAT-030)
  },
  { key: 'costs', name: 'SAMPLE Acme Demo - Monthly cost per system', family: 'costs', stale: false, fieldLines: 'Cost line ID: Text\nSystem ID: Text (managed)\nMonth: Text (managed)\nMonthly cost: Money (managed, sensitive)\nMonthly budget: Money (managed, sensitive)\nData label: Text (managed)' },
  {
    key: 'initiatives', name: 'SAMPLE Acme Demo - Cost-reduction initiatives', family: 'initiatives', stale: false,
    choices: { Kind: ['stale', 'rightsize', 'commitment', 'other'], Status: ['proposed', 'assigned', 'in-progress', 'delivered', 'verified', 'cancelled'] },
    fieldLines: 'Initiative ID: Text\nTitle: Text (managed)\nKind: Choice (managed)\nTeam: Text (managed)\nOwner: Text (managed)\nDue date: Time (managed)\nTarget monthly saving: Money (managed)\nVerified monthly saving: Money (managed)\nStatus: Choice (managed)\nBilling source: Text (managed)\nData label: Text (managed)',
  },
];

// ---- the run ------------------------------------------------------------------------------------------------------------
export interface UploadOutcome {
  step: string; type: string; file: string; mode: string; submittedBy: string; approvedBy: string | null; id: string; status: string;
  preview: { create: number; update: number; unchanged: number; rejected: number }; note: string;
}
export interface SeedResult {
  tenant: string; people: number; types: number; files: { name: string; bytes: number }[]; uploads: UploadOutcome[]; assets: Record<string, number>;
  scorecard: unknown; digest: string; outDir: string | null;
}
export interface SeedOptions { router: StorageRouter; /** Where the CSV files go. Omit to write none. */ outDir?: string; now?: () => number; log?: (line: string) => void }

/** Removes the sample tenant and everything in it. Returns the number of rows removed. */
export async function removeDemoTenant(router: StorageRouter): Promise<number> {
  await ensureRegistered(router, DEMO_TENANT, 'sample-data'); // a development tool: the sample tenant is pooled
  return (await router.forTenant(DEMO_TENANT)).deleteTenant();
}

export async function seedDemoTenant(o: SeedOptions): Promise<SeedResult> {
  const { router } = o;
  const clock = { now: o.now ?? (() => Date.now()) };
  const log = o.log ?? (() => {});
  const t0 = clock.now();
  await removeDemoTenant(router);
  const st = await router.forTenant(DEMO_TENANT);

  // The tenant and its people. The directory is also kept in the database, so the dev API can sign these people in (SMP-002).
  const principals = demoPrincipals();
  await st.putConfig('profile', { name: DEMO_NAME, sample: true, createdAt: new Date(t0).toISOString() });
  await st.putConfig(DIRECTORY_KEY, principals);
  const app = createApp({ router, directory: new Map(principals.map((p) => [p.id, p])), clock, sleep: async () => {}, connectorFor: () => new SimConnector() });
  await new Promise<void>((r) => { app.server.listen(0, () => r()); });
  const addr = app.server.address();
  const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  const must = (r: { status: number; body: any }, ok: number, what: string) => {
    if (r.status !== ok) throw new Error(`${what}: expected ${ok}, got ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  };
  const files: { name: string; bytes: number }[] = [];
  const outDir = o.outDir ?? null;
  if (outDir) { rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true }); }
  const save = (name: string, text: string) => { if (outDir) writeFileSync(join(outDir, name), text); files.push({ name, bytes: text.length }); };

  try {
    // Types: defined by the super administrator (L5), then choices added the way the schema editor does it.
    const typeIds: Record<string, string> = {};
    for (const s of SPECS) {
      const def = must(await call(SUPER_ADMIN, 'POST', '/v1/types', { name: s.name, family: s.family, source: 'Bulk upload (sample data)', scope: 'sample tenant', frequency: 'Daily', expectedCount: 100, staleEligible: s.stale !== false, fieldLines: s.fieldLines }), 201, `define ${s.name}`);
      typeIds[s.key] = def.id;
      if (s.choices) {
        const fields = def.fields.map((f: any) => (s.choices![f.name] ? { ...f, choices: s.choices![f.name] } : f));
        must(await call(SUPER_ADMIN, 'PUT', `/v1/types/${def.id}/schema`, { fields }), 200, `choices for ${s.name}`);
      }
      log(`defined type ${s.name}`);
    }

    const uploads: UploadOutcome[] = [];
    /** preview, submit, decide: one upload through the whole flow. `expect` says what the submission must do, so a broken seed fails loudly. */
    const flow = async (step: string, key: string, name: string, csv: string, opts: { mode?: 'apply-valid'; expect: 'applied' | 'refused'; note: string }) => {
      save(name, csv);
      const mode = opts.mode ?? 'stop-on-error';
      const body = { fileName: name, csv, ...(opts.mode ? { mode: opts.mode } : {}) };
      const type = SPECS.find((s) => s.key === key)!.name;
      const pv = must(await call(SUBMITTER, 'POST', `/v1/types/${typeIds[key]}/upload-preview`, body), 200, `preview ${name}`);
      const sub = await call(SUBMITTER, 'POST', `/v1/types/${typeIds[key]}/uploads`, body);
      let id: string; let status: string; let approvedBy: string | null = null;
      if (sub.status === 200) {
        id = sub.body.id;
        const ok = must(await call(APPROVER, 'POST', `/v1/uploads/${id}/approve`, { reason: 'Checked the preview against the sample source list.' }), 200, `approve ${name}`);
        status = ok.status; approvedBy = ok.decidedBy;
      } else {
        const refused = (must(await call(SUBMITTER, 'GET', '/v1/uploads'), 200, 'list uploads') as any[]).find((u) => u.fileName === name && u.status === 'refused');
        id = refused.id; status = refused.status;
      }
      const ev = must(await call(SUBMITTER, 'GET', `/v1/uploads/${id}/evidence`), 200, `evidence ${name}`);
      if (ev.rejectedCsv) save(name.replace(/\.csv$/, '') + '-rejected-rows.csv', ev.rejectedCsv);
      const got = status === 'approved' ? 'applied' : 'refused';
      if (got !== opts.expect) throw new Error(`${name}: expected ${opts.expect}, it was ${status} (${JSON.stringify(sub.body)})`);
      uploads.push({ step, type, file: name, mode, submittedBy: SUBMITTER, approvedBy, id, status, preview: pv.plan.counts, note: opts.note });
      log(`${step} ${name}: ${status} (${pv.plan.counts.create} create, ${pv.plan.counts.update} update, ${pv.plan.counts.unchanged} unchanged, ${pv.plan.counts.rejected} rejected)`);
    };

    await flow('1', 'teams', '01-teams.csv', toCsv(TEAM_COLS, teamRows()), { expect: 'applied', note: 'Teams and their leads.' });
    await flow('2', 'people', '02-people.csv', toCsv(PEOPLE_COLS, peopleRows()), { expect: 'applied', note: 'People with their levels.' });
    // A file that names a discovered column is refused as a whole, and the refusal is kept as evidence (DAT-030, DAT-038).
    const withDiscovered = toCsv(['System ID', 'Name', 'Cloud account'], systemRows().slice(0, 5).map((r) => ({ 'System ID': r['System ID']!, Name: r['Name']!, 'Cloud account': 'acct-demo-001' })));
    await flow('3a', 'systems', '03a-systems-REFUSED-discovered-column.csv', withDiscovered, { expect: 'refused', note: 'Refused: "Cloud account" comes from a source and cannot be set by an upload.' });
    await flow('3', 'systems', '03-systems.csv', toCsv(SYSTEM_COLS, systemRows()), { expect: 'applied', note: `${SYSTEMS.length} systems across tiers 0 to 3.` });
    await flow('4', 'costs', '04-costs.csv', toCsv(COST_COLS, costRows(t0)), { expect: 'applied', note: 'Two months of cost per system (sensitive fields, submitted by an L5).' });
    // Bad rows. Stop-on-error refuses the whole file; the same file in apply-valid mode applies the good rows; the corrected file finishes the job.
    const bad = toCsv(INIT_COLS, initiativeRowsWithErrors(t0));
    await flow('5a', 'initiatives', '05a-initiatives-with-errors.csv', bad, { expect: 'refused', note: 'Four bad rows; stop-on-error refuses the file and keeps the rejected-rows file.' });
    await flow('5b', 'initiatives', '05b-initiatives-with-errors-apply-valid.csv', bad, { mode: 'apply-valid', expect: 'applied', note: 'Same file, apply the valid rows only: the four bad rows are skipped and reported.' });
    await flow('5c', 'initiatives', '05c-initiatives-corrected.csv', toCsv(INIT_COLS, initiativeRows(t0)), { expect: 'applied', note: 'Corrected file: four rows created, the rest unchanged.' });
    await flow('6', 'systems', '06-systems-quarterly-update.csv', toCsv(['System ID', 'Runbook age days', 'Restore test age days'], systemUpdateRows()), { expect: 'applied', note: 'An update: before and after values are kept so it can be undone.' });

    // The digest: a super administrator and the approver turn it on; the preview now reports real numbers.
    for (const who of [SUPER_ADMIN, APPROVER]) must(await call(who, 'PUT', '/v1/notifications/preferences', { executiveDigest: { enabled: true, day: 'mon' } }), 200, 'digest preference');
    const scorecard = must(await call(SUPER_ADMIN, 'GET', '/v1/scorecard'), 200, 'scorecard');
    const digest = must(await call(SUPER_ADMIN, 'POST', '/v1/digests/executive/preview', {}), 200, 'digest preview');
    save('summary.json', JSON.stringify({ tenant: DEMO_TENANT, name: DEMO_NAME, uploads, scorecard }, null, 2));
    await app.idle();
    const assets: Record<string, number> = {};
    for (const s of SPECS) assets[s.key] = (await st.listManaged(typeIds[s.key]!)).length;
    return { tenant: DEMO_TENANT, people: principals.length, types: SPECS.length, files, uploads, assets, scorecard, digest: digest.body, outDir };
  } finally {
    await app.idle();
    await new Promise<void>((r) => { app.server.close(() => r()); });
  }
}
