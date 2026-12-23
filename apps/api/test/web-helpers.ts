import { SimConnector, type Clock } from '@omniops/collector';
import { createApp, type Deps } from '../src/app.ts';
import type { SeededAccount } from '../src/accounts.ts';
import { testDb, type TestDb } from './helpers.ts';

/** A running API on a random port with the test accounts seeded, and a clock the test controls. */
export interface Running extends TestDb {
  base: string; app: ReturnType<typeof createApp>; passwords: Map<string, string>; created: SeededAccount[]; clock: { t: number }; close(): Promise<void>;
}
export const START = Date.parse('2026-12-14T09:00:00Z');

export async function startApp(extra: Partial<Deps> = {}, seed = true): Promise<Running> {
  const db = testDb();
  const clock = { t: START };
  const c: Clock = { now: () => clock.t };
  const passwords = new Map<string, string>(); const created: SeededAccount[] = [];
  const app = createApp({
    router: db.router, directory: new Map(), devLogin: false, clock: c, sleep: async () => {}, connectorFor: () => new SimConnector(),
    ...(seed ? { seeding: { testAccounts: true, onAccountsCreated: (made: SeededAccount[]) => { for (const a of made) { passwords.set(a.email, a.password); created.push(a); } } } } : {}),
    ...extra,
  });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  await app.ready;
  return { ...db, base, app, passwords, created, clock, close: async () => { await app.idle(); app.server.close(); await db.db.close(); } };
}

export interface Res { status: number; body: any; headers: { get(k: string): string | null }; setCookies: string[]; text: string }

/** A tiny browser: keeps cookies, sends the CSRF header the way the web app does. */
export class Browser {
  cookies = new Map<string, string>();
  base: string; extraHeaders: Record<string, string> = {};
  constructor(base: string) { this.base = base; }
  async raw(method: string, path: string, body?: unknown, o: { csrf?: boolean | string; headers?: Record<string, string>; noCookies?: boolean } = {}): Promise<Res> {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...this.extraHeaders, ...(o.headers ?? {}) };
    if (!o.noCookies && this.cookies.size) headers['cookie'] = [...this.cookies].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
    if (o.csrf !== false && !('x-csrf-token' in headers) && this.cookies.has('omniops_csrf')) headers['x-csrf-token'] = typeof o.csrf === 'string' ? o.csrf : this.cookies.get('omniops_csrf')!;
    const res = await fetch(this.base + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const setCookies = (res.headers as unknown as { getSetCookie(): string[] }).getSetCookie();
    for (const sc of setCookies) {
      const [pair] = sc.split(';'); const i = pair!.indexOf('=');
      const name = pair!.slice(0, i), value = decodeURIComponent(pair!.slice(i + 1));
      if (/Max-Age=0/i.test(sc) || value === '') this.cookies.delete(name); else this.cookies.set(name, value);
    }
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: json, headers: res.headers, setCookies, text };
  }
  get = (path: string) => this.raw('GET', path);
  post = (path: string, body: unknown = {}) => this.raw('POST', path, body);
  put = (path: string, body: unknown = {}) => this.raw('PUT', path, body);
  delete = (path: string) => this.raw('DELETE', path);
  async login(r: Running, email: string, realm: 'tenant' | 'platform' = 'tenant', password = r.passwords.get(email)!): Promise<Res> {
    return this.raw('POST', '/v1/auth/login', { email, password, realm });
  }
}
/** A signed-in browser for one of the seeded accounts. */
export async function signedIn(r: Running, email: string, realm: 'tenant' | 'platform' = 'tenant'): Promise<Browser> {
  const b = new Browser(r.base);
  const res = await b.login(r, email, realm);
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${res.text}`);
  return b;
}
export const T = (id: string): string => `${id}@acme.example`;
export const P = (role: string): string => `${role}@omniops.example`;
export { testDb as testDbFor } from './helpers.ts';
