import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { auditEvent, rolesOf, type Principal } from '@omniops/domain';
import {
  ACCOUNT_PREFIX, PLATFORM_TENANT, acceptInvitation, createTenantWithInvitation, emailKey, findAccount, principalOf, type Account, type PlatformRole, type Realm,
} from './accounts.ts';
import type { Directory } from './auth.ts';
import { HttpError } from './http-error.ts';
import { permissionSummary } from './live-authz.ts';
import { verifyAgainstNothing, verifyPassword } from './passwords.ts';
import {
  CSRF_COOKIE, SESSION_COOKIE, SESSION_HOURS, SessionManager, Throttle, clientIp, cookieHeader, isHttps, parseCookies, sameOrigin, type SessionRecord,
} from './sessions.ts';
import type { StorageRouter } from './storage/router.ts';

export interface Reply { status: number; json: unknown; headers?: Record<string, string | string[]> }
export interface WebAuthEnv { router: StorageRouter; directory: Directory; now: () => number; secret: string; appUrl: string; trustProxy: boolean; secureCookies?: boolean }
export interface WebSession { record: SessionRecord; account: Account }

const GENERIC = 'Email or password is not right.';
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const eq = (a: string, b: string): boolean => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Password sign-in, sessions, the platform realm's own routes and the facts a screen needs about the signed-in person (APP-001 to APP-008, SEC-010 to SEC-011). */
export function createWebAuth(env: WebAuthEnv) {
  const { router } = env;
  const sessions = new SessionManager({ router, secret: env.secret, now: env.now });
  const throttle = new Throttle(env.now);
  const nowDate = (): Date => new Date(env.now());

  async function authenticate(req: IncomingMessage): Promise<WebSession | undefined> {
    const record = await sessions.read(parseCookies(req.headers['cookie'])[SESSION_COOKIE]);
    if (!record) return undefined;
    const account = await (await router.forTenant(record.tenantId)).getConfig<Account>(ACCOUNT_PREFIX + emailKey(record.email));
    return account && !account.disabled && account.id === record.userId ? { record, account } : undefined;
  }

  /** Cookie-authenticated changes need the CSRF token twice (header and cookie) and a matching origin (SEC-014). */
  function checkCsrf(req: IncomingMessage, method: string, s: WebSession): void {
    if (!MUTATING.has(method)) return;
    const header = text(req.headers['x-csrf-token']);
    const cookie = parseCookies(req.headers['cookie'])[CSRF_COOKIE] ?? '';
    if (!header || !eq(header, s.record.csrf) || !eq(header, cookie) || !sameOrigin(req, env.appUrl)) throw new HttpError(403, 'CSRF', 'This request did not come from the OmniOps page. Reload the page and try again.');
  }

  const secure = (req: IncomingMessage): boolean => env.secureCookies ?? isHttps(req, env.trustProxy);
  const sessionCookies = (req: IncomingMessage, cookie: string, csrf: string): string[] => [
    cookieHeader(SESSION_COOKIE, cookie, { secure: secure(req), httpOnly: true, maxAgeSec: SESSION_HOURS * 3600 }),
    cookieHeader(CSRF_COOKIE, csrf, { secure: secure(req), httpOnly: false, maxAgeSec: SESSION_HOURS * 3600 }),
  ];
  const clearCookies = (req: IncomingMessage): string[] => [
    cookieHeader(SESSION_COOKIE, '', { secure: secure(req), httpOnly: true, maxAgeSec: 0 }),
    cookieHeader(CSRF_COOKIE, '', { secure: secure(req), httpOnly: false, maxAgeSec: 0 }),
  ];

  /** The facts about the signed-in person that a screen needs. `p` carries the roles from the tenant's grants. */
  async function meView(account: Pick<Account, 'id' | 'name' | 'email' | 'realm' | 'tenantId' | 'level' | 'platformRole'>, p: Principal | null, s: SessionRecord | null): Promise<unknown> {
    const base = { id: account.id, name: account.name, email: account.email, realm: account.realm, csrfToken: s?.csrf ?? null, session: s ? { expiresAt: s.expiresAt } : null };
    if (account.realm === 'platform') {
      const role = account.platformRole as PlatformRole;
      return { ...base, tenant: null, level: null, roles: [role], permissions: { 'platform.tenants.read': true, 'platform.tenants.create': role !== 'platform-support' } };
    }
    const st = await router.forTenant(account.tenantId);
    const profile = await st.getConfig<{ name?: string; sample?: boolean }>('profile');
    const me = p ?? { id: account.id, tenantId: account.tenantId, role: account.level ?? 'L1', roles: await st.rolesFor(account.id) };
    return { ...base, tenant: { id: account.tenantId, name: profile?.name ?? account.tenantId, sample: profile?.sample === true }, level: account.level, roles: [...rolesOf(me)].sort(), permissions: permissionSummary(me) };
  }

  async function login(req: IncomingMessage, body: Record<string, unknown>): Promise<Reply> {
    const email = text(body['email']).trim(), password = text(body['password']), realm = body['realm'];
    if (!email || !password || (realm !== 'tenant' && realm !== 'platform')) throw new HttpError(400, 'BAD_REQUEST', 'Send an email, a password and the realm (tenant or platform).');
    if (!sameOrigin(req, env.appUrl)) throw new HttpError(403, 'CSRF', 'This request did not come from the OmniOps page.');
    const ip = clientIp(req, env.trustProxy);
    const wait = throttle.wait(email, ip);
    if (wait > 0) throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `Too many attempts. Try again in ${Math.max(1, Math.ceil(wait / 60))} minutes.`, { 'retry-after': String(wait) });
    const account = await findAccount(router, email, realm as Realm);
    const ok = account && !account.disabled ? await verifyPassword(account.passwordHash, password) : await verifyAgainstNothing(password);
    if (!account || !ok) {
      throttle.fail(email, ip);
      if (account) await (await router.forTenant(account.tenantId)).addAudit(auditEvent(account.tenantId, account.id, 'auth.login-failed', account.id, `Wrong password from ${ip}`, nowDate()));
      throw new HttpError(401, 'INVALID_CREDENTIALS', GENERIC);
    }
    throttle.succeed(email, ip);
    const previous = await sessions.read(parseCookies(req.headers['cookie'])[SESSION_COOKIE]);
    if (previous) await sessions.revoke(previous); // a new login never reuses the old session id (rotation)
    const { cookie, record } = await sessions.create({ tenantId: account.tenantId, realm: account.realm, userId: account.id, email: account.email }, text(req.headers['user-agent']));
    const st = await router.forTenant(account.tenantId);
    await st.addAudit(auditEvent(account.tenantId, account.id, 'auth.login', account.id, `Signed in (${account.realm})`, nowDate()));
    env.directory.set(account.id, principalOf(account));
    return { status: 200, headers: { 'set-cookie': sessionCookies(req, cookie, record.csrf) }, json: { csrfToken: record.csrf, expiresAt: record.expiresAt, me: await meView(account, null, record) } };
  }

  async function logout(req: IncomingMessage, method: string): Promise<Reply> {
    const s = await authenticate(req);
    if (s) {
      checkCsrf(req, method, s);
      await sessions.revoke(s.record);
      await (await router.forTenant(s.record.tenantId)).addAudit(auditEvent(s.record.tenantId, s.account.id, 'auth.logout', s.account.id, 'Signed out', nowDate()));
    }
    return { status: 200, headers: { 'set-cookie': clearCookies(req) }, json: { ok: true } };
  }

  /** The routes under /v1/auth that this module owns. Returns undefined for any other path. */
  async function route(req: IncomingMessage, method: string, seg: string[], body: Record<string, unknown>): Promise<Reply | undefined> {
    if (seg[2] === 'login' && seg.length === 3 && method === 'POST') return login(req, body);
    if (seg[2] === 'logout' && seg.length === 3 && method === 'POST') return logout(req, method);
    if (seg[2] === 'accept-invitation' && seg.length === 3 && method === 'POST') {
      if (!sameOrigin(req, env.appUrl)) throw new HttpError(403, 'CSRF', 'This request did not come from the OmniOps page.');
      const r = await acceptInvitation(router, env.directory, { token: body['token'], name: body['name'], password: body['password'], now: nowDate });
      return { status: 201, json: { ok: true, ...r } };
    }
    if (seg[2] === 'sessions') {
      const s = await authenticate(req);
      if (!s) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in first.');
      if (seg.length === 3 && method === 'GET') {
        return { status: 200, json: (await sessions.listFor({ tenantId: s.record.tenantId, userId: s.account.id })).map((r) => ({ id: r.id, createdAt: r.createdAt, expiresAt: r.expiresAt, current: r.id === s.record.id, userAgent: r.userAgent })) };
      }
      if (seg.length === 4 && method === 'DELETE') {
        checkCsrf(req, method, s);
        const mine = (await sessions.listFor({ tenantId: s.record.tenantId, userId: s.account.id })).find((r) => r.id === seg[3]);
        if (!mine) throw new HttpError(404, 'NOT_FOUND', 'No such session.');
        await sessions.revoke(mine);
        return { status: 200, json: { ok: true } };
      }
    }
    return undefined;
  }

  /** The platform realm's routes. Only a platform session gets here (the caller refuses the rest). */
  async function platformRoute(s: WebSession, method: string, seg: string[], body: Record<string, unknown>): Promise<Reply> {
    const role = s.account.platformRole as PlatformRole;
    if (seg[2] === 'tenants' && seg.length === 3 && method === 'GET') {
      const entries = await router.listEntries();
      const rows = [];
      for (const e of entries) {
        if (e.tenantId === PLATFORM_TENANT) continue;
        let name = e.tenantId, sample = false, createdAt: string | null = null;
        try { const prof = await (await router.forTenant(e.tenantId)).getConfig<{ name?: string; sample?: boolean; createdAt?: string }>('profile'); name = prof?.name ?? name; sample = prof?.sample === true; createdAt = prof?.createdAt ?? null; } catch { /* a suspended tenant is listed without its name */ }
        rows.push({ id: e.tenantId, name, status: e.status, createdAt, sample });
      }
      return { status: 200, json: rows };
    }
    if (seg[2] === 'tenants' && seg.length === 3 && method === 'POST') {
      if (role === 'platform-support') throw new HttpError(403, 'ROLE_TOO_LOW', 'Creating a tenant needs the platform administrator or platform super administrator role.');
      const r = await createTenantWithInvitation(router, { id: body['id'], name: body['name'], superAdminEmail: body['superAdminEmail'], actor: s.account.id, now: nowDate });
      await (await router.forTenant(PLATFORM_TENANT)).addAudit(auditEvent(PLATFORM_TENANT, s.account.id, 'platform.tenant-create', r.tenant.id, `Created ${r.tenant.name}`, nowDate()));
      return { status: 201, json: r };
    }
    throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  }

  /** Brings every tenant account into the in-memory directory, so notifications and member lists see people who sign in by password. */
  async function hydrate(): Promise<number> {
    let n = 0;
    for (const r of await router.listAllConfigByPrefix<Account>(ACCOUNT_PREFIX)) {
      if (r.value.realm !== 'tenant' || r.value.disabled || env.directory.has(r.value.id)) continue;
      env.directory.set(r.value.id, principalOf(r.value)); n++;
    }
    return n;
  }

  return { sessions, throttle, authenticate, checkCsrf, route, platformRoute, meView, hydrate };
}
export type WebAuth = ReturnType<typeof createWebAuth>;
