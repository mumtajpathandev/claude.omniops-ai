import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

/** JSON Web Token checks with node:crypto only (IDN-006). Accepts RS256 and ES256, never `none` or a shared-secret algorithm. */
export interface Jwk { kty: string; kid?: string; use?: string; alg?: string; n?: string; e?: string; crv?: string; x?: string; y?: string }
export type Claims = Record<string, unknown>;
export type VerifyResult = { ok: true; claims: Claims } | { ok: false; code: string; reason: string };

export const b64u = (b: Uint8Array | string): string => Buffer.from(b).toString('base64url');
const fromB64u = (s: string): Uint8Array => Buffer.from(s, 'base64url');
const parseJson = (s: string): unknown => { try { return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); } catch { return null; } };
const bad = (code: string, reason: string): VerifyResult => ({ ok: false, code, reason });

export interface VerifyOptions { jwks: Jwk[]; issuer: string; audience: string; nonce: string; nowSec: number; leewaySec?: number }

/** Verifies an ID token's signature, issuer, audience, expiry, not-before, issued-at and nonce. The reasons are written for an administrator to read. */
export function verifyIdToken(token: string, o: VerifyOptions): VerifyResult {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) return bad('MALFORMED', 'The sign-in response was not a valid token.');
  const header = parseJson(parts[0]!) as { alg?: string; kid?: string } | null;
  const claims = parseJson(parts[1]!) as Claims | null;
  if (!header || !claims || typeof claims !== 'object') return bad('MALFORMED', 'The sign-in response was not a valid token.');
  const alg = header.alg;
  if (alg !== 'RS256' && alg !== 'ES256') return bad('ALG_NOT_ALLOWED', `The token is signed with ${String(alg)}. Only RS256 and ES256 are accepted.`);

  const wantKty = alg === 'RS256' ? 'RSA' : 'EC';
  const candidates = o.jwks.filter((k) => k.kty === wantKty && (!k.use || k.use === 'sig') && (!k.alg || k.alg === alg) && (header.kid ? k.kid === header.kid : true) && (alg === 'RS256' || k.crv === 'P-256'));
  if (!candidates.length) return bad('NO_KEY', 'None of the identity provider’s published keys matches this token.');
  const data = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
  const sig = fromB64u(parts[2]!);
  let signed = false;
  for (const jwk of candidates) {
    try {
      const key = createPublicKey({ key: jwk, format: 'jwk' });
      if (alg === 'RS256' ? verify('sha256', data, key, sig) : sig.length === 64 && verify('sha256', data, { key, dsaEncoding: 'ieee-p1363' }, sig)) { signed = true; break; }
    } catch { /* a malformed published key is the same as a key that does not match */ }
  }
  if (!signed) return bad('BAD_SIGNATURE', 'The token’s signature does not match the identity provider’s keys.');

  const leeway = o.leewaySec ?? 60;
  if (claims['iss'] !== o.issuer) return bad('BAD_ISSUER', 'The token was issued by a different identity provider than the one configured.');
  const aud = claims['aud'];
  const auds = Array.isArray(aud) ? aud : [aud];
  if (!auds.includes(o.audience)) return bad('BAD_AUDIENCE', 'The token was issued for a different application (audience does not match the client id).');
  if (auds.length > 1 && claims['azp'] !== o.audience) return bad('BAD_AUDIENCE', 'The token has several audiences and was not issued to this application.');
  const exp = claims['exp'];
  if (typeof exp !== 'number' || o.nowSec - leeway >= exp) return bad('EXPIRED', 'The token has expired. Sign in again.');
  const nbf = claims['nbf'];
  if (nbf !== undefined && (typeof nbf !== 'number' || nbf > o.nowSec + leeway)) return bad('NOT_YET_VALID', 'The token is not valid yet. Check the clocks.');
  const iat = claims['iat'];
  if (iat !== undefined && (typeof iat !== 'number' || iat > o.nowSec + leeway)) return bad('NOT_YET_VALID', 'The token claims to be issued in the future. Check the clocks.');
  if (claims['nonce'] !== o.nonce) return bad('BAD_NONCE', 'The token does not belong to this sign-in attempt (nonce mismatch). Start again.');
  if (typeof claims['sub'] !== 'string' || !claims['sub']) return bad('NO_SUBJECT', 'The token does not say who signed in.');
  return { ok: true, claims };
}

/** Our own session token: payload and HMAC-SHA256 with a server-side secret. Checked again against the directory on every request, so a leaver loses access at once. */
export interface SessionPayload { sub: string; exp: number; iat: number }
export function signSession(secret: string, payload: SessionPayload): string {
  const body = b64u(JSON.stringify(payload));
  return `omni1.${body}.${createHmac('sha256', secret).update(`omni1.${body}`).digest('base64url')}`;
}
export function readSession(secret: string, token: string, nowSec: number): SessionPayload | null {
  const [tag, body, mac] = token.split('.');
  if (tag !== 'omni1' || !body || !mac) return null;
  const want = Buffer.from(createHmac('sha256', secret).update(`omni1.${body}`).digest('base64url'), 'utf8');
  const got = Buffer.from(mac, 'utf8');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const p = parseJson(body) as SessionPayload | null;
  if (!p || typeof p.sub !== 'string' || typeof p.exp !== 'number' || p.exp <= nowSec) return null;
  return p;
}
