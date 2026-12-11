import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer } from '@omniops/notify';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { identityModule } from '../src/identity/module.ts';
import type { Fetch, FetchResponse } from '../src/identity/http.ts';
import type { Jwk } from '../src/identity/jwt.ts';
import { testDb } from './helpers.ts';
import type { SqliteStorage } from '../src/storage/sqlite.ts';
import type { StorageRouter } from '../src/storage/router.ts';

/** Test fixtures for single sign-on, SCIM and directory sync: a locally generated key pair and a fake identity provider. No network. */
export const b64 = (b: Uint8Array | string): string => Buffer.from(b).toString('base64url');

export interface Keys { rsa: { priv: KeyObject; jwk: Jwk }; ec: { priv: KeyObject; jwk: Jwk } }
export function makeKeys(): Keys {
  const r = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const e = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    rsa: { priv: r.privateKey, jwk: { ...r.publicKey.export({ format: 'jwk' }), kid: 'rsa-1', use: 'sig', alg: 'RS256' } as Jwk },
    ec: { priv: e.privateKey, jwk: { ...e.publicKey.export({ format: 'jwk' }), kid: 'ec-1', use: 'sig', alg: 'ES256' } as Jwk },
  };
}
export function signJwt(alg: 'RS256' | 'ES256', priv: KeyObject, claims: Record<string, unknown>, header: Record<string, unknown> = {}): string {
  const h = b64(JSON.stringify({ alg, typ: 'JWT', ...header })); const c = b64(JSON.stringify(claims));
  const sig = alg === 'RS256' ? sign('sha256', Buffer.from(`${h}.${c}`), priv) : sign('sha256', Buffer.from(`${h}.${c}`), { key: priv, dsaEncoding: 'ieee-p1363' });
  return `${h}.${c}.${b64(sig)}`;
}

export const res = (status: number, body: unknown, headers: Record<string, string> = {}): FetchResponse => ({
  status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body, text: async () => JSON.stringify(body),
});

export const NOW = Date.parse('2026-12-08T10:00:00Z');
export const ISSUER = 'https://idp.acme.example';

export interface IdpOptions { issuer?: string; claims?: (base: Record<string, unknown>) => Record<string, unknown>; alg?: 'RS256' | 'ES256'; keys?: Keys; signWith?: KeyObject; discovery?: Record<string, unknown>; tokenStatus?: number; noIdToken?: boolean }
/** A fake OpenID provider. It checks PKCE and the client secret like a real one, and mints tokens with whatever the test asks for. */
export class FakeIdp {
  keys: Keys; lastEmail = 'ada@acme.example'; calls: string[] = []; codes = new Map<string, { nonce: string; challenge: string }>(); o: IdpOptions;
  constructor(o: IdpOptions = {}) { this.o = o; this.keys = o.keys ?? makeKeys(); }
  authorize(url: string, email: string): string {
    const q = new URL(url).searchParams; const code = `code-${this.codes.size + 1}`;
    this.codes.set(code, { nonce: q.get('nonce')!, challenge: q.get('code_challenge')! });
    this.lastEmail = email; return code;
  }
  fetch: Fetch = async (url, init) => {
    this.calls.push(`${init?.method ?? 'GET'} ${url}`);
    const iss = this.o.issuer ?? ISSUER;
    if (url === `${ISSUER}/.well-known/openid-configuration`) {
      return res(200, this.o.discovery ?? { issuer: iss, authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token`, jwks_uri: `${ISSUER}/jwks`, code_challenge_methods_supported: ['S256'] });
    }
    if (url === `${ISSUER}/jwks`) return res(200, { keys: [this.keys.rsa.jwk, this.keys.ec.jwk] });
    if (url === `${ISSUER}/token`) {
      const f = new URLSearchParams(init!.body!);
      const c = this.codes.get(f.get('code')!);
      if (this.o.tokenStatus) return res(this.o.tokenStatus, { error: 'invalid_grant' });
      const basic = init!.headers?.['authorization']?.startsWith('Basic ') ? Buffer.from(init!.headers['authorization'].slice(6), 'base64').toString().split(':') : null;
      const [cid, csec] = basic ? basic.map(decodeURIComponent) : [f.get('client_id'), f.get('client_secret')];
      if (!c || csec !== 'the-secret' || cid !== 'omniops-client') return res(400, { error: 'invalid_client' });
      if (this.o.noIdToken) return res(200, { access_token: 'only' });
      if (createHash('sha256').update(f.get('code_verifier')!).digest('base64url') !== c.challenge) return res(400, { error: 'invalid_grant' });
      this.codes.delete(f.get('code')!);
      const email = this.lastEmail;
      const base = { iss, aud: 'omniops-client', sub: `sub-${email}`, iat: NOW / 1000, exp: NOW / 1000 + 600, nonce: c.nonce, email, email_verified: true, name: 'Ada Lovelace', groups: ['eng'] };
      const alg = this.o.alg ?? 'RS256';
      return res(200, { id_token: signJwt(alg, this.o.signWith ?? this.keys[alg === 'RS256' ? 'rsa' : 'ec'].priv, this.o.claims ? this.o.claims(base) : base, { kid: alg === 'RS256' ? 'rsa-1' : 'ec-1' }) });
    }
    return res(404, {});
  };
}

export interface Harness { db: SqliteStorage; router: StorageRouter; app: ReturnType<typeof createApp>; box: OutboxMailer; call: (who: string, method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }>; clock: { t: number }; close: () => Promise<void>; secrets: Record<string, string> }
export async function harness(o: { fetch?: Fetch; devLogin?: boolean; secrets?: Record<string, string> } = {}): Promise<Harness> {
  const { db, router } = testDb(); const box = new OutboxMailer(); const clock = { t: NOW };
  const secrets: Record<string, string> = { ...(o.secrets ?? { 'vault:identity/acme': 'the-secret' }) };
  const app = createApp({
    router, directory: devDirectory(), connectorFor: () => new SimConnector(), mailer: box, clock: { now: () => clock.t },
    autoRegister: true, // what the SQLite backend does (storage/select.ts selectBackend): tenants need no provisioning step
    secret: (ref) => secrets[ref], ...(o.devLogin === undefined ? {} : { devLogin: o.devLogin }),
    identity: identityModule({ fetch: o.fetch ?? (async () => res(404, {})), sessionSecret: 'x'.repeat(40), redirectUri: 'https://app.example/auth/callback' }),
  });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const call: Harness['call'] = async (who, method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(who ? { 'x-principal': who } : {}), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  return { db, router, app, box, call, clock, secrets, close: async () => { await app.idle(); await new Promise<void>((r) => { app.server.close(() => r()); }); await db.close(); } };
}

export const OIDC_SETTINGS = {
  provider: 'oidc', issuer: ISSUER, clientId: 'omniops-client', clientSecretRef: 'vault:identity/acme', allowedEmailDomains: ['acme.example'],
  groupMapping: [{ group: 'eng', level: 'L3' }, { group: 'auditors', role: 'auditor' }, { group: 'platform-owners', level: 'L5', role: 'mcp-dashboard-admin' }],
  directory: { kind: 'none', syncIntervalMinutes: 60 },
};
