import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Realm } from './accounts.ts';
import type { StorageRouter } from './storage/router.ts';

/**
 * Browser sessions (SEC-010 to SEC-011). A session is a row in the tenant's own settings (the platform realm uses its reserved tenant), found by the SHA-256 of a
 * random id. The cookie carries that id and a signature, so a forged cookie is refused before the database is touched, and a stolen database cannot be replayed.
 */
export const SESSION_COOKIE = 'omniops_session';
export const CSRF_COOKIE = 'omniops_csrf';
export const SESSION_HOURS = 8;
const PREFIX = 'session:';

export interface SessionRecord {
  /** Short public id (16 hex characters) for listing and revoking. */
  id: string; tenantId: string; realm: Realm; userId: string; email: string; csrf: string;
  createdAt: string; expiresAt: string; userAgent: string; revokedAt?: string;
}

export function parseCookies(header: string | string[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(Array.isArray(header) ? header.join(';') : header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* a cookie that cannot be decoded is ignored */ }
  }
  return out;
}

export function cookieHeader(name: string, value: string, o: { secure: boolean; httpOnly: boolean; maxAgeSec: number }): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${o.maxAgeSec}; SameSite=Lax${o.httpOnly ? '; HttpOnly' : ''}${o.secure ? '; Secure' : ''}`;
}

const b64 = (s: string): string => Buffer.from(s).toString('base64url');
const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const safeEqual = (a: string, b: string): boolean => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export class SessionManager {
  private router: StorageRouter; private secret: string; private now: () => number;
  constructor(o: { router: StorageRouter; secret: string; now: () => number }) { this.router = o.router; this.secret = o.secret; this.now = o.now; }

  private sign(body: string): string { return createHmac('sha256', this.secret).update(body).digest('base64url'); }

  /** Starts a session. Every call makes a new id, so signing in again always rotates it (SEC-010). */
  async create(a: { tenantId: string; realm: Realm; userId: string; email: string }, userAgent: string): Promise<{ cookie: string; record: SessionRecord }> {
    const st = await this.router.forTenant(a.tenantId);
    const at = this.now();
    for (const r of await st.listConfigByPrefix<SessionRecord>(PREFIX)) if (Date.parse(r.value.expiresAt) <= at) await st.deleteConfig(r.key); // tidy this tenant's expired rows
    const rand = randomBytes(32).toString('base64url');
    const hash = sha(rand);
    const record: SessionRecord = {
      id: hash.slice(0, 16), tenantId: a.tenantId, realm: a.realm, userId: a.userId, email: a.email, csrf: randomBytes(24).toString('base64url'),
      createdAt: new Date(at).toISOString(), expiresAt: new Date(at + SESSION_HOURS * 3_600_000).toISOString(), userAgent: userAgent.slice(0, 200),
    };
    await st.putConfig(PREFIX + hash, record);
    const body = `${b64(a.tenantId)}.${rand}`;
    return { cookie: `${body}.${this.sign(body)}`, record };
  }

  /** The live session a cookie value names, or undefined (bad signature, unknown, revoked, expired, tenant refused). */
  async read(cookie: string | undefined): Promise<SessionRecord | undefined> {
    const parts = (cookie ?? '').split('.');
    if (parts.length !== 3) return undefined;
    const [t, rand, sig] = parts as [string, string, string];
    if (!safeEqual(sig, this.sign(`${t}.${rand}`))) return undefined;
    let r: SessionRecord | null;
    try { r = await (await this.router.forTenant(Buffer.from(t, 'base64url').toString())).getConfig<SessionRecord>(PREFIX + sha(rand)); } catch { return undefined; }
    if (!r || r.revokedAt || Date.parse(r.expiresAt) <= this.now()) return undefined;
    return r;
  }

  async revoke(s: { tenantId: string; id: string }): Promise<boolean> {
    const st = await this.router.forTenant(s.tenantId);
    const rows = await st.listConfigByPrefix<SessionRecord>(PREFIX + s.id);
    for (const r of rows) await st.deleteConfig(r.key);
    return rows.length > 0;
  }

  async listFor(s: { tenantId: string; userId: string }): Promise<SessionRecord[]> {
    const st = await this.router.forTenant(s.tenantId);
    const at = this.now();
    return (await st.listConfigByPrefix<SessionRecord>(PREFIX)).map((r) => r.value).filter((r) => r.userId === s.userId && !r.revokedAt && Date.parse(r.expiresAt) > at);
  }
}

/** Failed sign-ins by account and address, and by address alone. A lockout is temporary and says so (SEC-012). Held in memory: a restart clears it. */
export class Throttle {
  private now: () => number;
  private by = new Map<string, { fails: number[]; lockedUntil: number }>();
  readonly max: number; readonly windowMs: number; readonly lockMs: number; readonly ipMax: number;
  constructor(now: () => number, o: { max?: number; windowMs?: number; lockMs?: number; ipMax?: number } = {}) {
    this.now = now; this.max = o.max ?? 5; this.windowMs = o.windowMs ?? 15 * 60_000; this.lockMs = o.lockMs ?? 15 * 60_000; this.ipMax = o.ipMax ?? 30;
  }
  private keys(email: string, ip: string): [string, string] { return [`a:${email.trim().toLowerCase()}|${ip}`, `i:${ip}`]; }
  /** Seconds to wait, or 0 when the attempt may go ahead. */
  wait(email: string, ip: string): number {
    const at = this.now();
    let w = 0;
    for (const k of this.keys(email, ip)) { const e = this.by.get(k); if (e && e.lockedUntil > at) w = Math.max(w, Math.ceil((e.lockedUntil - at) / 1000)); }
    return w;
  }
  fail(email: string, ip: string): void {
    const at = this.now();
    if (this.by.size > 20_000) for (const [k, e] of this.by) if (e.lockedUntil <= at && e.fails.every((f) => f <= at - this.windowMs)) this.by.delete(k);
    const [a, i] = this.keys(email, ip);
    for (const [k, limit] of [[a, this.max], [i, this.ipMax]] as const) {
      const e = this.by.get(k) ?? { fails: [], lockedUntil: 0 };
      e.fails = [...e.fails.filter((f) => f > at - this.windowMs), at];
      if (e.fails.length >= limit) { e.lockedUntil = at + this.lockMs; e.fails = []; }
      this.by.set(k, e);
    }
  }
  /** A good sign-in clears the account-and-address count (not the address-wide one). */
  succeed(email: string, ip: string): void { this.by.delete(this.keys(email, ip)[0]); }
}

/** The address a request came from. Behind a trusted proxy (Railway) the first X-Forwarded-For entry. */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  const fwd = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0]!.trim() : '';
  return fwd || req.socket.remoteAddress || 'unknown';
}
export function isHttps(req: IncomingMessage, trustProxy: boolean): boolean {
  return (req.socket as { encrypted?: boolean }).encrypted === true || (trustProxy && String(req.headers['x-forwarded-proto'] ?? '').split(',')[0]!.trim() === 'https');
}

/** True when the request names this site as its origin (or names none). A cross-site form or script cannot pass it (SEC-014). */
export function sameOrigin(req: IncomingMessage, appUrl: string): boolean {
  const o = req.headers['origin'];
  if (o === undefined) return true;
  let host: string;
  try { host = new URL(String(o)).host; } catch { return false; }
  const allowed = new Set([String(req.headers['host'] ?? '')]);
  if (appUrl) try { allowed.add(new URL(appUrl).host); } catch { /* an unreadable app address adds nothing */ }
  return allowed.has(host);
}
