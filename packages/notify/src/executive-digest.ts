import { createHash } from 'node:crypto';
import type { Principal } from '@omniops/domain';
import { WEEKDAYS, type Prefs, type Weekday } from './prefs.ts';
import type { Notification } from './index.ts';

/**
 * Weekly executive digest (MASTER-PRD DIG-001 to DIG-008). Built from the same facts as the executive scorecard (EXE-001),
 * as plain text: what the numbers say, what needs this person, what changed, each with a link. Pure: no clock, no I/O.
 */
export interface ExecutiveFacts {
  /** When the facts were taken (ISO). Shown as the freshness of the figures (EXE-001). */
  asOf: string;
  /** Spend over the last 30 days against the budget. Null when not reported. */
  spend: { total: number; budget: number } | null;
  /** Monthly saving confirmed against billing, against the program target (PRG-004, PRG-005). Null when not reported. */
  saving: { verified: number; target: number } | null;
  /** Tier 0 and Tier 1 compliance (TIR-005). A tier missing from the list is reported as not measured. */
  tiers: { tier: 0 | 1; systems: number; meeting: number }[];
  /** Initiatives past their due date and not verified (PRG-003). */
  overdue: { id: string; title: string; dueDate: string; owner?: string }[];
  /** Items waiting for this person to decide, already limited to what they may decide. */
  decisions: { id: string; title: string; kind: 'stale' | 'upload' | 'initiative' }[];
  /** What changed in the last seven days, already limited to what this person may see. */
  changes: { at: string; text: string }[];
}

export interface DigestSection { id: 'spend' | 'saving' | 'tiers' | 'overdue' | 'decisions' | 'changes'; title: string; text: string; link: string }
export interface ExecutiveDigest { subject: string; body: string; week: string; sections: DigestSection[] }

/** ISO 8601 week of a moment, for example 2026-W50. Weeks start on Monday; the week belongs to the year of its Thursday. */
export function isoWeek(ms: number): string {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const thursday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3);
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / 864e5 / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The weekday of a moment in the given UTC offset, as a Prefs weekday. */
export function weekdayOf(ms: number, utcOffsetMinutes = 0): Weekday {
  return WEEKDAYS[(new Date(ms + utcOffsetMinutes * 60_000).getUTCDay() + 6) % 7]!;
}

const usd = (n: number): string => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(n)}`);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export const DIGEST_LINKS = { spend: '#/finops', saving: '#/programs', tiers: '#/tiers', overdue: '#/programs', decisions: '#/approvals', changes: '#/activity' } as const;

/** Builds the digest for one person. `baseUrl` is the app address with no trailing slash; leave empty for relative links. */
export function buildExecutiveDigest(f: ExecutiveFacts, opts: { baseUrl?: string; weekKey: string; name?: string }): ExecutiveDigest {
  const link = (k: keyof typeof DIGEST_LINKS) => `${opts.baseUrl ?? ''}/${DIGEST_LINKS[k]}`;
  const sections: DigestSection[] = [];
  const add = (id: DigestSection['id'], title: string, text: string) => sections.push({ id, title, text, link: link(id) });

  if (f.spend) {
    const pct = f.spend.budget > 0 ? ((f.spend.total - f.spend.budget) / f.spend.budget) * 100 : 0;
    add('spend', 'Spend against budget', `${usd(f.spend.total)} spent against a budget of ${usd(f.spend.budget)}: ${Math.abs(pct).toFixed(1)}% ${pct <= 0 ? 'under' : 'over'} budget.`);
  } else add('spend', 'Spend against budget', 'No spend figure has been reported yet.');

  if (f.saving) add('saving', 'Verified saving against target', `${usd(f.saving.verified)} a month is confirmed against billing, against a target of ${usd(f.saving.target)}${f.saving.target > 0 ? ` (${Math.round((f.saving.verified / f.saving.target) * 100)}%)` : ''}. Estimates are not counted.`);
  else add('saving', 'Verified saving against target', 'No saving figure has been reported yet.');

  const tierLine = ([0, 1] as const).map((t) => {
    const x = f.tiers.find((y) => y.tier === t);
    return x ? `Tier ${t}: ${x.meeting} of ${x.systems} meet the standard` : `Tier ${t}: not measured`;
  }).join('. ');
  add('tiers', 'Tier 0 and Tier 1 compliance', `${tierLine}.`);

  add('overdue', 'Overdue initiatives', f.overdue.length
    ? `${plural(f.overdue.length, 'initiative')} past due: ${f.overdue.map((o) => `${o.title} (due ${o.dueDate}${o.owner ? `, ${o.owner}` : ''})`).join('; ')}.`
    : 'No initiatives are overdue.');

  add('decisions', 'Waiting for your decision', f.decisions.length
    ? `${plural(f.decisions.length, 'item')}: ${f.decisions.map((d) => d.title).join('; ')}.`
    : 'Nothing is waiting for you.');

  add('changes', 'What changed this week', f.changes.length
    ? f.changes.slice(0, 10).map((c) => `${c.at.slice(0, 10)} ${c.text}`).join('\n  ') + (f.changes.length > 10 ? `\n  and ${f.changes.length - 10} more.` : '')
    : 'No changes you can see.');

  const body = [
    `${opts.name ? `${opts.name}, here` : 'Here'} is your executive summary for ${opts.weekKey}. Figures as of ${f.asOf.slice(0, 10)}.`,
    ...sections.map((s) => `${s.title}\n  ${s.text}\n  ${s.link}`),
    'You get this because you turned on the weekly executive digest. Change it under Notification preferences.',
  ].join('\n\n');
  return { subject: `OmniOps weekly executive digest, ${opts.weekKey}`, body, week: opts.weekKey, sections };
}

export interface RecipientResult { recipients: Principal[]; skipped: { userId: string; reason: 'no-email' | 'not-their-day' }[] }

/**
 * Who gets the digest: members of this tenant who turned it on (default off). Quiet hours and the daily digest do not apply (DIG-004).
 * Unless `anyDay` is set, only those whose chosen weekday it is (in their own UTC offset when they set quiet hours).
 */
export function executiveRecipients(members: Principal[], tenantId: string, prefsOf: (id: string) => Prefs | null, nowMs: number, anyDay = false): RecipientResult {
  const out: RecipientResult = { recipients: [], skipped: [] };
  for (const m of members) {
    if (m.tenantId !== tenantId) continue;
    const x = prefsOf(m.id)?.executiveDigest;
    if (!x?.enabled) continue;
    if (!m.email) { out.skipped.push({ userId: m.id, reason: 'no-email' }); continue; }
    if (!anyDay && weekdayOf(nowMs, prefsOf(m.id)?.quietHours?.utcOffsetMinutes ?? 0) !== x.day) { out.skipped.push({ userId: m.id, reason: 'not-their-day' }); continue; }
    out.recipients.push(m);
  }
  return out;
}

/** One notification per person per ISO week: the id is fixed by tenant, person and week, so a repeated send is recognised (DIG-005). */
export function executiveNotification(m: Principal, d: ExecutiveDigest, nowIso: string): Notification {
  return {
    id: createHash('sha256').update(`executive-digest|${m.tenantId}|${m.id}|${d.week}`).digest('hex').slice(0, 24),
    tenantId: m.tenantId, to: m.id, email: m.email!, topic: 'executive-digest', subject: d.subject, body: d.body, createdAt: nowIso, status: 'queued',
  };
}
