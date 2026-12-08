import { createHash, randomBytes } from 'node:crypto';
import { b64u, verifyIdToken, type Claims, type Jwk } from './jwt.ts';
import { getJson, postForm, type Fetch } from './http.ts';
import { isPublicHttpsUrl } from './settings.ts';
import type { IdentitySettings } from './types.ts';

/** OpenID Connect authorization-code flow with PKCE, state and nonce, against the tenant's own identity provider (IDN-005, IDN-006). */
export interface Discovery { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string; token_endpoint_auth_methods_supported?: string[]; code_challenge_methods_supported?: string[]; id_token_signing_alg_values_supported?: string[] }

export async function discover(fetchFn: Fetch, issuer: string): Promise<Discovery> {
  const { json } = await getJson(fetchFn, `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`, 'The identity provider’s discovery document');
  const d = json as Partial<Discovery>;
  if (d.issuer !== issuer) throw new Error(`The discovery document names a different issuer (${String(d.issuer)}) than the one configured (${issuer}).`);
  for (const k of ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const) {
    if (typeof d[k] !== 'string' || !isPublicHttpsUrl(d[k]!)) throw new Error(`The discovery document has no usable ${k}: it must be a public https address.`);
  }
  return d as Discovery;
}
export async function fetchJwks(fetchFn: Fetch, d: Discovery): Promise<Jwk[]> {
  const { json } = await getJson(fetchFn, d.jwks_uri, 'The identity provider’s key set (JWKS)');
  const keys = (json as { keys?: unknown }).keys;
  if (!Array.isArray(keys) || !keys.length) throw new Error('The identity provider’s key set is empty.');
  return keys as Jwk[];
}

export const random = (n = 32): string => b64u(randomBytes(n));
export const challengeOf = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url');

export interface AuthStart { url: string; state: string; nonce: string; verifier: string }
/** Builds the address the person is sent to. State, nonce and PKCE verifier are random and kept by the server until the callback. */
export function buildAuthorization(d: Discovery, s: IdentitySettings, redirectUri: string, loginHint?: string): AuthStart {
  const state = random(); const nonce = random(); const verifier = random(48);
  const q = new URLSearchParams({
    response_type: 'code', client_id: s.clientId!, redirect_uri: redirectUri, scope: 'openid email profile', state, nonce,
    code_challenge: challengeOf(verifier), code_challenge_method: 'S256', ...(loginHint ? { login_hint: loginHint } : {}),
  });
  return { url: `${d.authorization_endpoint}${d.authorization_endpoint.includes('?') ? '&' : '?'}${q.toString()}`, state, nonce, verifier };
}

/** Exchanges the code for tokens. The client secret comes from the vault and goes only to the token endpoint. */
export async function exchangeCode(fetchFn: Fetch, d: Discovery, s: IdentitySettings, secret: string, code: string, verifier: string, redirectUri: string): Promise<string> {
  const methods = d.token_endpoint_auth_methods_supported;
  const basic = !!methods && !methods.includes('client_secret_post') && methods.includes('client_secret_basic');
  const body: Record<string, string> = { grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier };
  const headers: Record<string, string> = {};
  if (basic) headers['authorization'] = `Basic ${btoa(`${encodeURIComponent(s.clientId!)}:${encodeURIComponent(secret)}`)}`;
  else { body['client_id'] = s.clientId!; body['client_secret'] = secret; }
  const json = await postForm(fetchFn, d.token_endpoint, body, 'The identity provider’s token endpoint', headers);
  if (typeof json.id_token !== 'string') throw new Error('The identity provider did not return an ID token. Check that the openid scope is allowed.');
  return json.id_token as string;
}

export interface Identified { sub: string; email: string; name: string; groups: string[] | undefined; claims: Claims }
/** Reads the person out of verified claims. A missing or unverified email is refused: the email decides the tenant and the person. */
export function identifiedFrom(claims: Claims): { ok: true; who: Identified } | { ok: false; reason: string } {
  const email = typeof claims['email'] === 'string' ? claims['email'].trim().toLowerCase() : typeof claims['preferred_username'] === 'string' && claims['preferred_username'].includes('@') ? claims['preferred_username'].trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'The identity provider did not share an email address. Allow the email scope for this application.' };
  if (claims['email_verified'] === false || claims['email_verified'] === 'false') return { ok: false, reason: 'The identity provider says this email address is not verified.' };
  const g = claims['groups'];
  const groups = Array.isArray(g) ? g.map(String) : typeof g === 'string' ? [g] : undefined;
  const name = typeof claims['name'] === 'string' && claims['name'] ? claims['name'] : email;
  return { ok: true, who: { sub: String(claims['sub']), email, name, groups, claims } };
}
export { verifyIdToken };
