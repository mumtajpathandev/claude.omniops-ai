import { createHash, timingSafeEqual } from 'node:crypto';
import { authorize, auditEvent, type AuditEvent, type Principal } from '@omniops/domain';
import type { Directory } from '../auth.ts';
import type { StorageRouter } from '../storage/router.ts';
import { RoutingError } from '../storage/router.ts';
import type { TenantStorage } from '../storage/types.ts';
import type { Fetch } from './http.ts';
import { readSession, signSession, verifyIdToken } from './jwt.ts';
import { readerFor, type ReadEnv } from './mappers.ts';
import { buildAuthorization, discover, exchangeCode, fetchJwks, identifiedFrom, random } from './oidc.ts';
import { People } from './people.ts';
import { handleScim, scimError, type Res } from './scim.ts';
import { adminRows, emptySettings, validateIdentitySettings } from './settings.ts';
import { dueTenants, listRuns, runDirectorySync } from './sync.ts';
import { refusalOf } from '../tenancy.ts';
import type { IdentitySettings, Level, SyncRun } from './types.ts';

/**
 * Per-tenant sign-in and directory (DEC-22). One module, wired into createApp as `deps.identity`. It handles the public routes
 * (OIDC sign-in, inbound SCIM), the administrator routes under /v1/tenant/identity, session tokens and pull sync.
 */
export interface IdentityOptions {
  fetch: Fetch;
  /** Signs session tokens. Keep it in the host's secret store; at least 32 characters. */
  sessionSecret: string;
  /** The address registered with the identity provider, where it sends the person back with ?code and ?state. */
  redirectUri: string;
  sessionTtlSeconds?: number;
}
export interface IdentityEnv { router: StorageRouter; directory: Directory; audit: (st: TenantStorage, e: AuditEvent) => Promise<void>; now: () => Date; secret?: (ref: string) => string | undefined }
export interface Req { method: string; path: string; query: { get(k: string): string | null }; headers: Record<string, string | string[] | undefined>; body: any }
export interface IdentityModule {
  publicRoute(r: Req): Promise<Res | undefined>;
  /** `st` is the storage of the person's tenant, asked of the router once for this request. */
  authedRoute(p: Principal, st: TenantStorage, r: Req): Promise<Res | undefined>;
  bearerPrincipal(authorization: string | string[] | undefined): string | undefined;
  identify(id: string): Promise<{ tenantId: string; email?: string; level: Level } | undefined>;
  /** Loads the people of every active tenant into the in-memory directory. createApp runs it once at startup. */
  hydrate(): Promise<number>;
  runSync(tenantId: string, o?: { force?: boolean; trigger?: 'manual' | 'schedule' }): Promise<SyncRun>;
  runDueSyncs(): Promise<SyncRun[]>;
}
export type IdentityFactory = (env: IdentityEnv) => IdentityModule;

const SETTINGS = 'identity-settings';
const SCIM_TOKEN = 'scim-token';
const PENDING = 'oidc-pending:';
const LOGIN_MINUTES = 10;
const err = (status: number, code: string, message: string): Res => ({ status, json: { error: { code, message } } });
const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function identityModule(opts: IdentityOptions): IdentityFactory {
  if (opts.sessionSecret.length < 32) throw new Error('The session secret must be at least 32 characters.');
  return (env) => {
    const { router } = env;
    const people = new People(env);
    const running = new Set<string>();
    const nowSec = () => Math.floor(env.now().getTime() / 1000);
    const settingsOf = (st: TenantStorage): Promise<IdentitySettings | null> => st.getConfig<IdentitySettings>(SETTINGS);
    const readEnv = (): ReadEnv => ({ fetch: opts.fetch, secret: (ref) => env.secret?.(ref), nowSec });
    const syncWith = (st: TenantStorage, tenantId: string, o: { force?: boolean; trigger?: 'manual' | 'schedule' } = {}) =>
      runDirectorySync({ st, people, now: env.now, audit: env.audit, readerFor: (s) => readerFor(s.directory, readEnv()), running }, tenantId, o);
    const sync = async (tenantId: string, o: { force?: boolean; trigger?: 'manual' | 'schedule' } = {}) => syncWith(await router.forTenant(tenantId), tenantId, o);

    // ---------- OIDC sign-in ----------
    async function tenantFor(body: Record<string, unknown>): Promise<{ tenantId: string; s: IdentitySettings; st: TenantStorage } | Res> {
      const slug = text(body['tenant']); const email = text(body['email']).toLowerCase();
      const none = err(404, 'NO_SSO', 'Single sign-on is not set up for that organisation or address. Ask your administrator.');
      if (slug) {
        // A person who is not signed in names the tenant: an unregistered name is simply "no single sign-on" and nothing is registered for it. A suspended or offboarding tenant is refused with the router's reason.
        let st: TenantStorage;
        try { st = await router.forTenant(slug); } catch (e) { if (e instanceof RoutingError && e.code === 'UNKNOWN_TENANT') return none; throw e; }
        const s = await settingsOf(st);
        return s && s.provider !== 'none' ? { tenantId: slug, s, st } : none;
      }
      const domain = email.includes('@') ? email.split('@').pop()! : '';
      const hits = (await router.listAllConfigByPrefix<IdentitySettings>(SETTINGS)).filter((r) => r.key === SETTINGS && r.value.provider !== 'none' && domain && r.value.allowedEmailDomains.includes(domain));
      if (hits.length === 1) return { tenantId: hits[0]!.tenantId, s: hits[0]!.value, st: await router.forTenant(hits[0]!.tenantId) };
      return hits.length > 1 ? err(409, 'AMBIGUOUS_DOMAIN', 'More than one organisation uses that domain. Sign in with your organisation’s own address.') : none;
    }
    const oidcOr409 = (s: IdentitySettings): Res | null =>
      s.provider === 'oidc' ? null : err(409, 'SSO_NOT_AVAILABLE', s.provider === 'saml-metadata-later' ? 'SAML sign-in cannot sign anyone in yet. Your administrator has stored the metadata for later.' : 'Single sign-on is switched off for this organisation.');

    async function oidcStart(body: Record<string, unknown>): Promise<Res> {
      const t = await tenantFor(body); if ('status' in t) return t;
      const bad = oidcOr409(t.s); if (bad) return bad;
      const email = text(body['email']).toLowerCase();
      if (email && !t.s.allowedEmailDomains.includes(email.split('@').pop()!)) return err(403, 'WRONG_DOMAIN', 'That email address is not at a domain this organisation allows.');
      let d; try { d = await discover(opts.fetch, t.s.issuer!); } catch (e) { return err(502, 'IDP_UNREACHABLE', (e as Error).message); }
      const a = buildAuthorization(d, t.s, opts.redirectUri, email || undefined);
      const nowMs = env.now().getTime();
      for (const old of await t.st.listConfigByPrefix<{ expiresAt: number }>(PENDING)) if (old.value.expiresAt < nowMs) await t.st.deleteConfig(old.key);
      await t.st.putConfig(PENDING + a.state, { nonce: a.nonce, verifier: a.verifier, expiresAt: nowMs + LOGIN_MINUTES * 60_000, redirectUri: opts.redirectUri });
      return { status: 200, json: { authorizationUrl: a.url, state: a.state, expiresInSeconds: LOGIN_MINUTES * 60 } };
    }

    async function oidcCallback(body: Record<string, unknown>): Promise<Res> {
      const state = text(body['state']); const code = text(body['code']);
      if (!state || !code) return err(400, 'BAD_REQUEST', 'The sign-in response needs a state and a code.');
      const pend = (await router.listAllConfigByPrefix<{ nonce: string; verifier: string; expiresAt: number; redirectUri: string }>(PENDING + state)).find((r) => r.key === PENDING + state);
      if (!pend) return err(400, 'LOGIN_UNKNOWN', 'This sign-in attempt is unknown or was already used. Start again.');
      const st = await router.forTenant(pend.tenantId);
      await st.deleteConfig(pend.key); // single use, whatever happens next (replay protection)
      if (pend.value.expiresAt < env.now().getTime()) return err(400, 'LOGIN_EXPIRED', 'This sign-in took too long. Start again.');
      const s = await settingsOf(st);
      if (!s) return err(409, 'SSO_NOT_AVAILABLE', 'Single sign-on is switched off for this organisation.');
      const bad = oidcOr409(s); if (bad) return bad;
      const secret = env.secret?.(s.clientSecretRef!);
      if (!secret) return err(503, 'SSO_SECRET_MISSING', `The client secret ${s.clientSecretRef} is not available in the vault, so nobody can sign in. Tell your administrator.`);
      let idToken: string; let jwks;
      try {
        const d = await discover(opts.fetch, s.issuer!);
        idToken = await exchangeCode(opts.fetch, d, s, secret, code, pend.value.verifier, pend.value.redirectUri);
        jwks = await fetchJwks(opts.fetch, d);
      } catch (e) { return err(502, 'IDP_ERROR', (e as Error).message); }
      const v = verifyIdToken(idToken, { jwks, issuer: s.issuer!, audience: s.clientId!, nonce: pend.value.nonce, nowSec: nowSec() });
      if (!v.ok) return err(401, `TOKEN_${v.code}`, v.reason);
      const who = identifiedFrom(v.claims);
      if (!who.ok) return err(401, 'NO_EMAIL', who.reason);
      const { email, name, groups } = who.who;
      if (!s.allowedEmailDomains.includes(email.split('@').pop()!)) return err(403, 'WRONG_DOMAIN', 'This email address is not at a domain this organisation allows.');
      const known = await people.find(st, { email });
      if (known && !known.active) return err(403, 'ACCESS_REMOVED', 'Your organisation has removed your access to OmniOps. Ask your administrator.');
      const r = await people.upsert(st, pend.tenantId, s, { userName: email, email, displayName: name, ...(groups ? { groups } : {}), active: true }, 'oidc');
      const person = r.person!;
      await people.markSignIn(st, person);
      await env.audit(st, auditEvent(pend.tenantId, person.id, 'identity.sign-in', person.id, 'Signed in with OpenID Connect', env.now()));
      const roles = await st.rolesFor(person.id);
      const iat = nowSec(); const exp = iat + (opts.sessionTtlSeconds ?? 8 * 3600);
      return { status: 200, json: { token: signSession(opts.sessionSecret, { sub: person.id, iat, exp }), tokenType: 'Bearer', expiresAt: new Date(exp * 1000).toISOString(),
        person: { id: person.id, name: person.displayName, email: person.email, level: person.level, roles, viewerByDefault: !roles.length && person.level === 'L1' } } };
    }

    // ---------- SCIM ----------
    async function scimTenant(authorization: string | string[] | undefined): Promise<string | null> {
      const m = typeof authorization === 'string' ? /^Bearer\s+(\S+)$/i.exec(authorization) : null;
      if (!m) return null;
      const want = Buffer.from(sha(m[1]!), 'hex');
      let found: string | null = null;
      for (const r of await router.listAllConfigByPrefix<{ hash: string }>(SCIM_TOKEN)) {
        const have = Buffer.from(r.value.hash, 'hex');
        if (have.length === want.length && timingSafeEqual(have, want)) found = r.tenantId;
      }
      return found;
    }

    // ---------- settings view and checks ----------
    const view = async (st: TenantStorage) => {
      const s = (await settingsOf(st)) ?? emptySettings();
      const tok = await st.getConfig<{ rotatedAt: string; rotatedBy: string }>(SCIM_TOKEN);
      const all = await people.list(st); const last = (await listRuns(st))[0] ?? null;
      return {
        settings: s,
        signIn: { canSignIn: s.provider === 'oidc', note: s.provider === 'saml-metadata-later' ? 'Cannot sign in yet: SAML metadata is stored for later.' : s.provider === 'none' ? 'Single sign-on is off.' : 'OpenID Connect sign-in is on.', redirectUri: opts.redirectUri },
        scim: { enabled: s.directory.kind === 'scim', hasToken: !!tok, rotatedAt: tok?.rotatedAt ?? null, baseUrl: '/scim/v2' },
        sync: { pull: !['none', 'scim'].includes(s.directory.kind), lastRun: last, intervalMinutes: s.directory.syncIntervalMinutes },
        people: { active: all.filter((p) => p.active).length, left: all.filter((p) => !p.active).length },
      };
    };
    async function check(s: IdentitySettings, st: TenantStorage): Promise<{ ok: boolean; checks: { name: string; ok: boolean; message: string }[] }> {
      const checks: { name: string; ok: boolean; message: string }[] = [];
      const add = (name: string, ok: boolean, message: string) => { checks.push({ name, ok, message }); };
      if (s.provider === 'none') add('Sign-in', true, 'Single sign-on is off, so there is nothing to check.');
      if (s.provider === 'saml-metadata-later') add('Sign-in', false, 'Cannot sign in yet. SAML metadata is stored for later; use OpenID Connect today.');
      if (s.provider === 'oidc') {
        try {
          const d = await discover(opts.fetch, s.issuer!);
          add('Discovery document', true, 'Found, and it names the same issuer.');
          const keys = await fetchJwks(opts.fetch, d);
          const usable = keys.filter((k) => k.kty === 'RSA' || (k.kty === 'EC' && k.crv === 'P-256')).length;
          add('Signing keys (JWKS)', usable > 0, usable ? `${usable} usable RS256 or ES256 key${usable === 1 ? '' : 's'} published.` : 'The key set has no RS256 or ES256 key. Only those two are accepted.');
          const pkce = d.code_challenge_methods_supported;
          add('PKCE', !pkce || pkce.includes('S256'), !pkce || pkce.includes('S256') ? 'S256 is available.' : 'The provider does not offer PKCE S256, which OmniOps requires.');
        } catch (e) { add('Discovery document', false, (e as Error).message); }
        const ok = !!env.secret?.(s.clientSecretRef!);
        add('Client secret', ok, ok ? `${s.clientSecretRef} resolves in the vault.` : `${s.clientSecretRef} is not available in the vault yet.`);
        add('Redirect address', true, `Register ${opts.redirectUri} with the identity provider.`);
      }
      const d = s.directory;
      if (d.kind === 'scim') { const t = !!(await st.getConfig(SCIM_TOKEN)); add('SCIM token', t, t ? 'A token exists. Its hash is stored; rotate it to see a new one.' : 'No token yet. Create one with Rotate token.'); }
      const reader = readerFor(d, readEnv());
      if (reader) { try { add('Directory connection', true, await reader.probe()); } catch (e) { add('Directory connection', false, (e as Error).message); } }
      return { ok: checks.every((c) => c.ok), checks };
    }

    async function authed(p: Principal, st: TenantStorage, r: Req): Promise<Res | undefined> {
      const { path, method, body } = r;
      if (!path.startsWith('/v1/tenant/identity')) return undefined;
      const d = authorize(p, 'tenant.identity', { tenantId: p.tenantId });
      if (!d.allowed) return err(403, d.code, d.reason);
      const sub = path.slice('/v1/tenant/identity'.length);
      const t = p.tenantId;
      if (sub === '' && method === 'GET') return { status: 200, json: await view(st) };
      if (sub === '' && method === 'PUT') {
        if (!body || typeof body !== 'object' || Array.isArray(body)) return err(422, 'INVALID_IDENTITY_SETTINGS', 'Send the settings as a JSON object.');
        const v = validateIdentitySettings(body);
        if (!v.ok) return err(422, 'INVALID_IDENTITY_SETTINGS', v.error);
        for (const o of await router.listAllConfigByPrefix<IdentitySettings>(SETTINGS)) {
          if (o.key !== SETTINGS || o.tenantId === t) continue;
          const clash = v.settings.allowedEmailDomains.find((x) => o.value.allowedEmailDomains.includes(x));
          if (clash) return err(409, 'DOMAIN_IN_USE', `The domain ${clash} is already used by another organisation.`);
        }
        const prev = (await settingsOf(st)) ?? emptySettings();
        if (adminRows(prev.groupMapping) !== adminRows(v.settings.groupMapping) && !authorize(p, 'tenant.admins', { tenantId: t }).allowed) {
          return err(403, 'NEEDS_SUPER_ADMIN', 'Giving the tenant administrator role through a group is handing out administrator roles, which only the tenant super administrator can do.');
        }
        const s: IdentitySettings = { ...v.settings, updatedAt: env.now().toISOString(), updatedBy: p.id };
        await st.putConfig(SETTINGS, s);
        const changed = await people.reevaluate(st, t, s);
        const host = s.issuer ? new URL(s.issuer).hostname : '';
        await env.audit(st, auditEvent(t, p.id, 'tenant.identity-config', 'identity',
          `Sign-in: ${s.provider}${host ? ` (${host})` : ''}. Directory: ${s.directory.kind}. Domains: ${s.allowedEmailDomains.join(', ') || 'none'}. Group rows: ${s.groupMapping.length}. Access re-checked: ${changed} people changed.`, env.now()));
        return { status: 200, json: await view(st) };
      }
      if (sub === '/test' && method === 'POST') {
        let s = (await settingsOf(st)) ?? emptySettings();
        if (body && typeof body === 'object' && Object.keys(body).length) {
          const v = validateIdentitySettings(body);
          if (!v.ok) return err(422, 'INVALID_IDENTITY_SETTINGS', v.error);
          s = v.settings;
        }
        return { status: 200, json: await check(s, st) };
      }
      if (sub === '/scim-token' && method === 'POST') {
        if ((await settingsOf(st))?.directory.kind !== 'scim') return err(409, 'SCIM_NOT_SELECTED', 'Choose SCIM as the directory source and save before creating a token.');
        const token = `scim_${random(32)}`;
        await st.putConfig(SCIM_TOKEN, { hash: sha(token), rotatedAt: env.now().toISOString(), rotatedBy: p.id });
        await env.audit(st, auditEvent(t, p.id, 'tenant.scim-token', 'scim', 'SCIM token rotated. The previous token stopped working.', env.now()));
        return { status: 201, json: { token, shownOnce: true, baseUrl: '/scim/v2', note: 'Copy it now. Only its hash is kept, so it cannot be shown again.' } };
      }
      if (sub === '/sync' && method === 'POST') {
        const run = await syncWith(st, t, { force: body?.force === true });
        return run.status === 'skipped' ? err(409, 'NO_DIRECTORY_SOURCE', run.errors.join(' ')) : { status: 200, json: run };
      }
      if (sub === '/runs' && method === 'GET') return { status: 200, json: await listRuns(st) };
      if (sub === '/people' && method === 'GET') {
        const all = await people.list(st);
        return { status: 200, json: await Promise.all(all.map(async (x) => ({ id: x.id, name: x.displayName, email: x.email ?? null, title: x.title ?? null, department: x.department ?? null, manager: x.manager ?? null,
          level: x.level, roles: await st.rolesFor(x.id), groups: [...new Set(Object.values(x.groupsBySource).flat())], sources: x.sources, active: x.active, leftAt: x.leftAt ?? null, lastSignInAt: x.lastSignInAt ?? null }))) };
      }
      return err(404, 'NOT_FOUND', 'Not found.');
    }

    return {
      async publicRoute(r) {
        if (r.path === '/scim/v2' || r.path.startsWith('/scim/v2/')) {
          // The token names the tenant (found by reading each active tenant in its own context); everything after that is that tenant's storage only.
          const t = await scimTenant(r.headers['authorization']);
          if (!t) return scimError(401, 'A valid SCIM bearer token is needed.');
          try {
            const st = await router.forTenant(t);
            const s = await settingsOf(st);
            if (s?.directory.kind !== 'scim') return scimError(403, 'SCIM is not turned on for this organisation.');
            return await handleScim({ tenantId: t, settings: s, people, st, now: env.now }, r.method, r.path.split('/').filter(Boolean).slice(2), r.query, r.body);
          } catch (e) {
            if (e instanceof RoutingError) { const x = refusalOf(e); return scimError(x.status, x.message); }
            throw e;
          }
        }
        if (r.method === 'POST' && r.path === '/v1/auth/oidc/start') return oidcStart(r.body ?? {});
        if (r.method === 'POST' && r.path === '/v1/auth/oidc/callback') return oidcCallback(r.body ?? {});
        return undefined;
      },
      authedRoute: authed,
      bearerPrincipal(h) {
        const m = typeof h === 'string' ? /^Bearer\s+(omni1\.\S+)$/.exec(h) : null;
        return m ? readSession(opts.sessionSecret, m[1]!, nowSec())?.sub : undefined;
      },
      identify: (id) => people.identify(id),
      hydrate: () => people.hydrate(),
      runSync: sync,
      async runDueSyncs() { const out: SyncRun[] = []; for (const t of await dueTenants(router, env.now().getTime())) out.push(await sync(t, { trigger: 'schedule' })); return out; },
    };
  };
}
