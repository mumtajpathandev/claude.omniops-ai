import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Password hashing with scrypt from node:crypto (SEC-009). The stored form is `scrypt$N$r$p$salt$hash` (base64url), so the cost can be raised later and old
 * hashes still verify. A password is never logged and never stored in plain text.
 */
const N = 16384, R = 8, P = 1, KEYLEN = 64;

function derive(password: string, salt: Uint8Array, n: number, r: number, p: number, keylen: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, keylen, { N: n, r, p, maxmem: 128 * n * r * 2 + 1024 * 1024 }, (e, key) => (e ? reject(e) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P, KEYLEN);
  return `scrypt$${N}$${R}$${P}$${Buffer.from(salt).toString('base64url')}$${Buffer.from(key).toString('base64url')}`;
}

/** Constant-time check. A malformed stored value never verifies, and takes about as long as a real one. */
export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !n || !r || !p || !salt || !hash) { await derive(password, new Uint8Array(16), N, R, P, KEYLEN); return false; }
  const want = Buffer.from(hash, 'base64url');
  let got: Uint8Array;
  try { got = await derive(password, Buffer.from(salt, 'base64url'), Number(n), Number(r), Number(p), want.length); } catch { return false; }
  return got.length === want.length && timingSafeEqual(got, want);
}

let dummy: Promise<string> | undefined;
/** Does the same work as a real check when the account does not exist, so the answer takes as long either way (no user enumeration, SEC-012). */
export async function verifyAgainstNothing(password: string): Promise<false> {
  dummy ??= hashPassword(randomBytes(12).toString('base64url'));
  await verifyPassword(await dummy, password);
  return false;
}

export const MIN_PASSWORD = 12;
/** A plain reason when a chosen password is too weak, else null. */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) return `Use a password of at least ${MIN_PASSWORD} characters.`;
  if (password.length > 200) return 'Use a password of 200 characters or fewer.';
  if (new Set(password).size < 5) return 'Use a password with more variety.';
  return null;
}

const SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!#$%*+-=?@^_'];
const ALL = SETS.join('');
function pick(chars: string): string {
  const limit = 256 - (256 % chars.length); // rejection sampling: no modulo bias
  for (;;) for (const b of randomBytes(32)) if (b < limit) return chars[b % chars.length]!;
}
/** A random strong password: 24 characters, at least one of each class, for the test accounts (SEC-015). */
export function generatePassword(): string {
  const chars = [...SETS.map(pick), ...Array.from({ length: 20 }, () => pick(ALL))];
  for (let i = chars.length - 1; i > 0; i--) { const b = randomBytes(4); const j = (((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0) % (i + 1); [chars[i], chars[j]] = [chars[j]!, chars[i]!]; }
  return chars.join('');
}
