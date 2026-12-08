import type { Notification } from './index.ts';

/**
 * Personal notification preferences (MASTER-PRD NTF-001, NTF-004, NTF-012).
 * Approval and tenant-settings emails are never held or switched off. Only asset-change emails can be.
 */
export interface Prefs {
  /** Hold informational email between these local times, for example 22:00 to 07:00. */
  quietHours?: { start: string; end: string; utcOffsetMinutes: number };
  /** daily: informational email is collected and sent as one digest. */
  digest?: 'off' | 'daily';
  /** Show asset changes in the app only, with no email. */
  assetChangeInAppOnly?: boolean;
  /** Weekly executive digest (DIG-001). Off for everyone until the person turns it on. Never held by quiet hours (DIG-004). */
  executiveDigest?: { enabled: boolean; day: Weekday };
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type Disposition = 'send' | 'hold' | 'in-app';

const minutes = (hhmm: string): number => { const [h, m] = hhmm.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export function inQuietHours(q: NonNullable<Prefs['quietHours']>, nowMs: number): boolean {
  const local = (Math.floor(nowMs / 60_000) + q.utcOffsetMinutes) % 1440;
  const now = (local + 1440) % 1440;
  const s = minutes(q.start); const e = minutes(q.end);
  return s <= e ? now >= s && now < e : now >= s || now < e; // a window that crosses midnight
}

export function validatePrefs(input: Record<string, unknown>): { ok: true; prefs: Prefs } | { ok: false; error: string } {
  const prefs: Prefs = {};
  const q = input['quietHours'] as Record<string, unknown> | undefined;
  if (q !== undefined && q !== null) {
    const ok = (v: unknown) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    const off = Number(q['utcOffsetMinutes']);
    if (!ok(q['start']) || !ok(q['end'])) return { ok: false, error: 'Quiet hours need a start and an end like 22:00 and 07:00.' };
    if (!Number.isInteger(off) || off < -720 || off > 840) return { ok: false, error: 'utcOffsetMinutes must be between -720 and 840.' };
    prefs.quietHours = { start: q['start'] as string, end: q['end'] as string, utcOffsetMinutes: off };
  }
  if (input['digest'] !== undefined) {
    if (input['digest'] !== 'off' && input['digest'] !== 'daily') return { ok: false, error: 'digest must be off or daily.' };
    prefs.digest = input['digest'];
  }
  if (input['assetChangeInAppOnly'] !== undefined) prefs.assetChangeInAppOnly = input['assetChangeInAppOnly'] === true;
  const x = input['executiveDigest'] as Record<string, unknown> | undefined | null;
  if (x !== undefined && x !== null) {
    const day = x['day'] === undefined ? 'mon' : x['day'];
    if (typeof x['enabled'] !== 'boolean' || !WEEKDAYS.includes(day as Weekday)) return { ok: false, error: 'executiveDigest needs enabled (true or false) and a day from mon to sun.' };
    prefs.executiveDigest = { enabled: x['enabled'], day: day as Weekday };
  }
  return { ok: true, prefs };
}

/** What to do with a notification for this person right now. Only asset changes can be held or kept in-app (NTF-004). */
export function disposition(n: Notification, prefs: Prefs | null, nowMs: number): Disposition {
  if (n.topic !== 'asset-change' || !prefs) return 'send';
  if (prefs.assetChangeInAppOnly) return 'in-app';
  if (prefs.digest === 'daily') return 'hold';
  if (prefs.quietHours && inQuietHours(prefs.quietHours, nowMs)) return 'hold';
  return 'send';
}

/** One email that replaces the held ones. */
export function digestOf(items: Notification[]): { subject: string; body: string } {
  return {
    subject: `OmniOps digest: ${items.length} change${items.length === 1 ? '' : 's'}`,
    body: items.map((n) => `- ${n.createdAt}: ${n.subject}`).join('\n') + '\n\nOpen OmniOps to see the records.',
  };
}
