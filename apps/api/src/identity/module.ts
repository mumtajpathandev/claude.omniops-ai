import { createHash, timingSafeEqual } from 'node:crypto';
import { authorize, auditEvent, type AuditEvent, type Principal } from '@omniops/domain';
import type { Directory } from '../auth.ts';
import type { Store } from '../store.ts';
import type { Fetch } from './http.ts';
import { readSession, signSession, verifyIdToken } from './jwt.ts';
import { readerFor, type ReadEnv } from './mappers.ts';
import { buildAuthorization, discover, exchangeCode, fetchJwks, identifiedFrom, random } from './oidc.ts';
import { People } from './people.ts';
import { handleScim, scimError, type Res } from './scim.ts';
import { adminRows, emptySettings, validateIdentitySettings } from './settings.ts';
import { dueTenants, listRuns, runDirectorySync } from './sync.ts';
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
export interface IdentityEnv { store: Store; directory: Directory; audit: (e: AuditEvent) => void; now: () => Date; secret?: (ref: string) => string | undefined }
export interface Req { method: string; path: string; query: { get(k: string): string | null }; headers: Record<string, string | string[] | undefined>; body: any }
export interface IdentityModule {
  publicRoute(r: Req): Promise<Res | undefined>;
  authedRoute(p: Principal, r: Req): Promise<Res | undefined>;
  bearerPrincipal(authorization: string | string[] | undefined): string | undefined;
  identify(id: string): { tenantId: string; email?: string; level: Level } | undefined;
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
    const { store } = env;
    const people = new People(env);
    const running = new Set<string>();
    const nowSec = () => Math.floor(env.now().getTime() / 1000);
    const settingsOf = (t: string): IdentitySettings | null => store.getConfig<IdentitySettings>(t, SETTINGS);
    const readEnv = (): ReadEnv => ({ fetch: opts.fetch, secret: (ref) => env.secret?.(ref), nowSec });
    const sync = (tenantId: string, o: { force?: boolean; trigger?: 'manual' | 'schedule' } = {}) =>
      runDirectorySync({ store, people, now: env.now, audit: env.audit, readerFor: (s) => readerFor(s.directory, readEnv()), running }, tenantId, o);
    people.hydrate();

    // ---------- OIDC sign-in ----------
    function tenantFor(body: Record<string, unknown>): { tenantId: string; s: IdentitySettings } | Res {
      const slug = text(body['tenant']); const email = text(body['email']).toLowerCase();
      const none = err(404, 'NO_SSO', 'Single sign-on is not set up for that organisation or address. Ask your administrator.');
      if (slug) { const s = settingsOf(slug); return s && s.provider !== 'none' ? { tenantId: slug, s } : none; }
      const domain = email.includes('@') ? email.split('@').pop()! : '';
      const hits = store.listAllConfigByPrefix<IdentitySettings>(SETTINGS).filter((r) => r.key === SETTINGS && r.value.provider !== 'none' && domain && r.value.allowedEmailDomains.includes(domain));
      if (hits.length === 1) return { tenantId: hits[0]!.tenantId, s: hits[0]!.value };
      return hits.length > 1 ? err(409, 'AMBIGUOUS_DOMAIN', 'More than one organisation uses that domain. Sign in with your organisation’s own address.') : none;
    }
    const oidcOr409 = (s: IdentitySettings): Res | null =>
      s.provider === 'oidc' ? null : err(409, 'SSO_NOT_AVAILABLE', s.provider === 'saml-metadata-later' ? 'SAML sign-in cannot sign anyone in yet. Your administrator has stored the metadata for later.' : 'Single sign-on is switched off for this organisation.');

    async function oidcStart(body: Record<string, unknown>): Promise<Res> {
      const t = tenantFor(body); if ('status' in t) return t;
      const bad = oidcOr409(t.s); if (bad) return bad;
      const email = text(body['email']).toLowerCase();
      if (email && !t.s.allowedEmailDomains.includes(email.split('@').pop()!)) return err(403, 'WRONG_DOMAIN', 'That email address is not at a domain this organisation allows.');
      let d; try { d = await discover(opts.fetch, t.s.issuer!); } catch (e) { return err(502, 'IDP_UNREACHABLE', (e as Error).message); }
      const a = buildAuthorization(d, t.s, opts.redirectUri, email || undefined);
      const nowMs = env.now().getTime();
      for (const old of store.listConfigByPrefix<{ expiresAt: number }>(t.tenantId, PENDING)) if (old.value.expiresAt < nowMs) store.deleteConfig(t.tenantId, old.key);
      store.putConfig(t.tenantId, PENDING + a.state, { nonce: a.nonce, verifier: a.verifier, expiresAt: nowMs + LOGIN_MINUTES * 60_000, redirectUri: opts.redirectUri });
      return { status: 200, json: { authorizationUrl: a.url, state: a.state, expiresInSeconds: LOGIN_MINUTES * 60 } };
    }

    async function oidcCallback(body: Record<string, unknown>): Promise<Res> {
      const state = text(body['state']); const code = text(body['code']);
      if (!state || !code) return err(400, 'BAD_REQUEST', 'The sign-in response needs a state and a code.');
      const pend = store.listAllConfigByPrefix<{ nonce: string; verifier: string; expiresAt: number; redirectUri: string }>(PENDING + state).find((r) => r.key === PENDING + state);
      if (!pend) return err(400, 'LOGIN_UNKNOWN', 'This sign-in attempt is unknown or was already used. Start again.');
      store.deleteConfig(pend.tenantId, pend.key); // single use, whatever happens next (replay protection)
      if (pend.value.expiresAt < env.now().getTime()) return err(400, 'LOGIN_EXPIRED', 'This sign-in took too long. Start again.');
      const s = settingsOf(pend.tenantId);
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
      const known = people.find(pend.tenantId, { email });
      if (known && !known.active) return err(403, 'ACCESS_REMOVED', 'Your organisation has removed your access to OmniOps. Ask your administrator.');
      const r = people.upsert(pend.tenantId, s, { userName: email, email, displayName: name, ...(groups ? { groups } : {}), active: true }, 'oidc');
      const person = r.person!;
      people.markSignIn(person);
      env.audit(auditEvent(pend.tenantId, person.id, 'identity.sign-in', person.id, 'Signed in with OpenID Connect', env.now()));
      const iat = nowSec(); const exp = iat + (opts.sessionTtlSeconds ?? 8 * 3600);
      return { status: 200, json: { token: signSession(opts.sessionSecret, { sub: person.id, iat, exp }), tokenType: 'Bearer', expiresAt: new Date(exp * 1000).toISOString(),
        person: { id: person.id, name: person.displayName, email: person.email, level: person.level, roles: store.rolesFor(person.tenantId, person.id), viewerByDefault: !store.rolesFor(person.tenantId, person.id).length && person.level === 'L1' } } };
    }

    // ---------- SCIM ----------
    function scimTenant(authorization: string | string[] | undefined): string | null {
      const m = typeof authorization === 'string' ? /^Bearer\s+(\S+)$/i.exec(authorization) : null;
      if (!m) return null;
      const want = Buffer.from(sha(m[1]!), 'hex');
      let found: string | null = null;
      for (const r of store.listAllConfigByPrefix<{ hash: string }>(SCIM_TOKEN)) {
        const have = Buffer.from(r.value.hash, 'hex');
        if (have.length === want.length && timingSafeEqual(have, want)) found = r.tenantId;
      }
      return found;
    }

    // ---------- settings view and checks ----------
    const view = (t: string) => {
      const s = settingsOf(t) ?? emptySettings();
      const tok = store.getConfig<{ rotatedAt: string; rotatedBy: string }>(t, SCIM_TOKEN);
      const all = people.list(t); const last = listRuns(store, t)[0] ?? null;
      return {
        settings: s,
        signIn: { canSignIn: s.provider === 'oidc', note: s.provider === 'saml-metadata-later' ? 'Cannot sign in yet: SAML metadata is stored for later.' : s.provider === 'none' ? 'Single sign-on is off.' : 'OpenID Connect sign-in is on.', redirectUri: opts.redirectUri },
        scim: { enabled: s.directory.kind === 'scim', hasToken: !!tok, rotatedAt: tok?.rotatedAt ?? null, baseUrl: '/scim/v2' },
        sync: { pull: !['none', 'scim'].includes(s.directory.kind), lastRun: last, intervalMinutes: s.directory.syncIntervalMinutes },
        people: { active: all.filter((p) => p.active).length, left: all.filter((p) => !p.active).length },
      };
    };
    async function check(s: IdentitySettings, tenantId: string): Promise<{ ok: boolean; checks: { name: string; ok: boolean; message: string }[] }> {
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
      if (d.kind === 'scim') { const t = !!store.getConfig(tenantId, SCIM_TOKEN); add('SCIM token', t, t ? 'A token exists. Its hash is stored; rotate it to see a new one.' : 'No token yet. Create one with Rotate token.'); }
      const reader = readerFor(d, readEnv());
      if (reader) { try { add('Directory connection', true, await reader.probe()); } catch (e) { add('Directory connection', false, (e as Error).message); } }
      return { ok: checks.every((c) => c.ok), checks };
    }

    async function authed(p: Principal, r: Req): Promise<Res | undefined> {
      const { path, method, body } = r;
      if (!path.startsWith('/v1/tenant/identity')) return undefined;
      const d = authorize(p, 'tenant.identity', { tenantId: p.tenantId });
      if (!d.allowed) return err(403, d.code, d.reason);
      const sub = path.slice('/v1/tenant/identity'.length);
      const t = p.tenantId;
      if (sub === '' && method === 'GET') return { status: 200, json: view(t) };
      if (sub === '' && method === 'PUT') {
        if (!body || typeof body !== 'object' || Array.isArray(body)) return err(422, 'INVALID_IDENTITY_SETTINGS', 'Send the settings as a JSON object.');
        const v = validateIdentitySettings(body);
        if (!v.ok) return err(422, 'INVALID_IDENTITY_SETTINGS', v.error);
        for (const o of store.listAllConfigByPrefix<IdentitySettings>(SETTINGS)) {
          if (o.key !== SETTINGS || o.tenantId === t) continue;
          const clash = v.settings.allowedEmailDomains.find((x) => o.value.allowedEmailDomains.includes(x));
          if (clash) return err(409, 'DOMAIN_IN_USE', `The domain ${clash} is already used by another organisation.`);
        }
        const prev = settingsOf(t) ?? emptySettings();
        if (adminRows(prev.groupMapping) !== adminRows(v.settings.groupMapping) && !authorize(p, 'tenant.admins', { tenantId: t }).allowed) {
          return err(403, 'NEEDS_SUPER_ADMIN', 'Giving the tenant administrator role through a group is handing out administrator roles, which only the tenant super administrator can do.');
        }
        const s: IdentitySettings = { ...v.settings, updatedAt: env.now().toISOString(), updatedBy: p.id };
        store.putConfig(t, SETTINGS, s);
        const changed = people.reevaluate(t, s);
        const host = s.issuer ? new URL(s.issuer).hostname : '';
        env.audit(auditEvent(t, p.id, 'tenant.identity-config', 'identity',
          `Sign-in: ${s.provider}${host ? ` (${host})` : ''}. Directory: ${s.directory.kind}. Domains: ${s.allowedEmailDomains.join(', ') || 'none'}. Group rows: ${s.groupMapping.length}. Access re-checked: ${changed} people changed.`, env.now()));
        return { status: 200, json: view(t) };
      }
      if (sub === '/test' && method === 'POST') {
        let s = settingsOf(t) ?? emptySettings();
        if (body && typeof body === 'object' && Object.keys(body).length) {
          const v = validateIdentitySettings(body);
          if (!v.ok) return err(422, 'INVALID_IDENTITY_SETTINGS', v.error);
          s = v.settings;
        }
        return { status: 200, json: await check(s, t) };
      }
      if (sub === '/scim-token' && method === 'POST') {
        if (settingsOf(t)?.directory.kind !== 'scim') return err(409, 'SCIM_NOT_SELECTED', 'Choose SCIM as the directory source and save before creating a token.');
        const token = `scim_${random(32)}`;
        store.putConfig(t, SCIM_TOKEN, { hash: sha(token), rotatedAt: env.now().toISOString(), rotatedBy: p.id });
        env.audit(auditEvent(t, p.id, 'tenant.scim-token', 'scim', 'SCIM token rotated. The previous token stopped working.', env.now()));
        return { status: 201, json: { token, shownOnce: true, baseUrl: '/scim/v2', note: 'Copy it now. Only its hash is kept, so it cannot be shown again.' } };
      }
      if (sub === '/sync' && method === 'POST') {
        const run = await sync(t, { force: body?.force === true });
        return run.status === 'skipped' ? err(409, 'NO_DIRECTORY_SOURCE', run.errors.join(' ')) : { status: 200, json: run };
      }
      if (sub === '/runs' && method === 'GET') return { status: 200, json: listRuns(store, t) };
      if (sub === '/people' && method === 'GET') {
        return { status: 200, json: people.list(t).map((x) => ({ id: x.id, name: x.displayName, email: x.email ?? null, title: x.title ?? null, department: x.department ?? null, manager: x.manager ?? null,
          level: x.level, roles: store.rolesFor(t, x.id), groups: [...new Set(Object.values(x.groupsBySource).flat())], sources: x.sources, active: x.active, leftAt: x.leftAt ?? null, lastSignInAt: x.lastSignInAt ?? null })) };
      }
      return err(404, 'NOT_FOUND', 'Not found.');
    }

    return {
      async publicRoute(r) {
        if (r.path === '/scim/v2' || r.path.startsWith('/scim/v2/')) {
          const t = scimTenant(r.headers['authorization']);
          if (!t) return scimError(401, 'A valid SCIM bearer token is needed.');
          const s = settingsOf(t);
          if (s?.directory.kind !== 'scim') return scimError(403, 'SCIM is not turned on for this organisation.');
          return handleScim({ tenantId: t, settings: s, people, store, now: env.now }, r.method, r.path.split('/').filter(Boolean).slice(2), r.query, r.body);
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
      runSync: sync,
      async runDueSyncs() { const out: SyncRun[] = []; for (const t of dueTenants(store, env.now().getTime())) out.push(await sync(t, { trigger: 'schedule' })); return out; },
    };
  };
}
