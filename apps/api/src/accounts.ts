import { createHash, randomBytes } from 'node:crypto';
import { auditEvent, type Principal, type Role, type RoleName } from '@omniops/domain';
import type { Directory } from './auth.ts';
import { HttpError } from './http-error.ts';
import { generatePassword, hashPassword, passwordProblem } from './passwords.ts';
import { RoutingError, type StorageRouter } from './storage/router.ts';
import { ensureRegistered, pooledEntry } from './tenancy.ts';
import type { TenantStorage } from './storage/types.ts';

/**
 * Sign-in accounts: a person's email, a password hash and a level, held in the tenant's own settings (SEC-009, ARC-017). The platform realm (OmniOps staff)
 * lives in one reserved tenant, so a tenant can never read or write it (PLT-003, PLT-008). Roles are not stored here: a tenant person's roles are the
 * tenant's role grants, so the same grants rule whether someone signs in by password, single sign-on or the development header.
 */
export const PLATFORM_TENANT = 'omniops-platform';
export const SAMPLE_TENANT_ID = 'acme';
export type Realm = 'tenant' | 'platform';
export const PLATFORM_ROLES = ['platform-super-admin', 'platform-admin', 'platform-support'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export interface Account {
  id: string; email: string; name: string; realm: Realm; tenantId: string;
  level: Role | null; platformRole: PlatformRole | null;
  passwordHash: string; createdAt: string; passwordChangedAt: string;
  /** A disabled account cannot sign in. */
  disabled?: boolean;
  /** Made by the test-account seed (APP-009). */
  test?: boolean;
}

export const ACCOUNT_PREFIX = 'account:';
export const emailKey = (email: string): string => email.trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (e: unknown): e is string => typeof e === 'string' && e.length <= 200 && EMAIL.test(e.trim());

/** Finds an account by email in one realm. The same email may exist in both realms; within one realm it is unique. */
export async function findAccount(router: StorageRouter, email: string, realm: Realm): Promise<Account | undefined> {
  const key = ACCOUNT_PREFIX + emailKey(email);
  const hits = (await router.listAllConfigByPrefix<Account>(key)).filter((h) => h.key === key && (realm === 'platform') === (h.tenantId === PLATFORM_TENANT));
  return hits[0]?.value;
}
export async function saveAccount(router: StorageRouter, a: Account): Promise<void> {
  await (await router.forTenant(a.tenantId)).putConfig(ACCOUNT_PREFIX + emailKey(a.email), a);
}
/** The Principal handlers see for a tenant account. Roles are added by the caller from the tenant's grants. */
export const principalOf = (a: Account): Principal => ({ id: a.id, tenantId: a.tenantId, role: a.level ?? 'L1', email: a.email });

// ---- test accounts (APP-009) ---------------------------------------------------------------------------------------------------
interface TestSpec { id: string; name: string; level: Role; roles: RoleName[]; label: string }
/** One account per role and level of the sample tenant (Acme Demo). The ids match the people of the sample data. */
export const TEST_TENANT_ACCOUNTS: readonly TestSpec[] = [
  { id: 'aisha', name: 'Aisha Khan', level: 'L1', roles: [], label: 'Viewer (L1)' },
  { id: 'chen', name: 'Chen Wu', level: 'L3', roles: [], label: 'Engineer (L3)' },
  { id: 'hugo', name: 'Hugo Brandt', level: 'L4', roles: [], label: 'Lead (L4)' },
  { id: 'lena', name: 'Lena Vogel', level: 'L5', roles: [], label: 'Head (L5), first of two' },
  { id: 'ruth', name: 'Ruth Adler', level: 'L5', roles: [], label: 'Head (L5), second of two' },
  { id: 'dara', name: 'Dara Mensah', level: 'L4', roles: ['tenant-admin'], label: 'Tenant administrator (L4)' },
  { id: 'elena', name: 'Elena Rossi', level: 'L5', roles: ['tenant-super-admin'], label: 'Tenant super administrator (L5)' },
  { id: 'gita', name: 'Gita Rao', level: 'L2', roles: ['agent-admin'], label: 'Agent administrator (L2)' },
  { id: 'omar', name: 'Omar Rahman', level: 'L1', roles: ['auditor'], label: 'Auditor (L1)' },
];
export const TEST_PLATFORM_ACCOUNTS: readonly { role: PlatformRole; name: string }[] = [
  { role: 'platform-super-admin', name: 'Pat Super' },
  { role: 'platform-admin', name: 'Alex Admin' },
  { role: 'platform-support', name: 'Sam Support' },
];
export const TEST_TENANT_NAME = 'Acme Demo';
export interface SeededAccount { email: string; password: string; name: string; realm: Realm; tenantId: string; role: string; level: Role | null; label: string }

export const testEmail = (id: string): string => `${id}@acme.example`;
export const platformTestEmail = (role: PlatformRole): string => `${role}@omniops.example`;

export interface SeedEnv { router: StorageRouter; directory: Directory; now: () => Date; /** Replace the passwords of accounts that already exist. */ rotate?: boolean }

/**
 * Creates the test accounts that do not exist yet, with a random password each, and returns those passwords once. Only hashes are stored.
 * Existing accounts are left alone unless `rotate` is set (then their passwords are replaced). Safe to run again (APP-010).
 */
export async function seedTestAccounts(env: SeedEnv): Promise<SeededAccount[]> {
  const { router, directory } = env;
  const at = env.now().toISOString();
  const out: SeededAccount[] = [];
  await ensureRegistered(router, SAMPLE_TENANT_ID, 'test-accounts');
  await ensureRegistered(router, PLATFORM_TENANT, 'test-accounts');
  const st = await router.forTenant(SAMPLE_TENANT_ID);
  if (!await st.getConfig('profile')) await st.putConfig('profile', { name: TEST_TENANT_NAME, sample: false, createdAt: at });
  const make = async (a: Omit<Account, 'passwordHash' | 'createdAt' | 'passwordChangedAt' | 'test'>, role: string, label: string): Promise<void> => {
    const existing = await findAccount(router, a.email, a.realm);
    if (existing && !env.rotate) return;
    const password = generatePassword();
    await saveAccount(router, { ...a, ...(existing ? { createdAt: existing.createdAt } : { createdAt: at }), passwordHash: await hashPassword(password), passwordChangedAt: at, test: true } as Account);
    out.push({ email: a.email, password, name: a.name, realm: a.realm, tenantId: a.tenantId, role, level: a.level, label });
  };
  for (const s of TEST_TENANT_ACCOUNTS) {
    await make({ id: s.id, email: testEmail(s.id), name: s.name, realm: 'tenant', tenantId: SAMPLE_TENANT_ID, level: s.level, platformRole: null }, s.roles.join(', ') || 'viewer', s.label);
    for (const r of s.roles) await st.grant(s.id, r);
    directory.set(s.id, { id: s.id, tenantId: SAMPLE_TENANT_ID, role: s.level, email: testEmail(s.id) });
  }
  for (const s of TEST_PLATFORM_ACCOUNTS) {
    await make({ id: s.role, email: platformTestEmail(s.role), name: s.name, realm: 'platform', tenantId: PLATFORM_TENANT, level: null, platformRole: s.role }, s.role, s.role);
  }
  if (env.rotate) for (const x of out) await revokeSessionsOf(router, x.tenantId, x.realm === 'platform' ? x.role : idOf(x.email));
  return out;
}
const idOf = (email: string): string => email.split('@')[0]!;

/** Removes every session of one person, used when a password is replaced. */
export async function revokeSessionsOf(router: StorageRouter, tenantId: string, userId: string): Promise<number> {
  const st = await router.forTenant(tenantId);
  let n = 0;
  for (const r of await st.listConfigByPrefix<{ userId: string }>('session:')) if (r.value.userId === userId) { await st.deleteConfig(r.key); n++; }
  return n;
}

// ---- first platform super administrator from the environment (APP-011) -------------------------------------------------------------
/** Creates the first platform super administrator when there is none. The password comes from the environment and is never printed. */
export async function bootstrapPlatformAdmin(router: StorageRouter, email: string, password: string, now: () => Date): Promise<'created' | 'exists'> {
  if (!validEmail(email)) throw new Error('OMNIOPS_BOOTSTRAP_ADMIN_EMAIL is not a valid email address.');
  const bad = passwordProblem(password);
  if (bad) throw new Error(`OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD is not accepted. ${bad}`);
  await ensureRegistered(router, PLATFORM_TENANT, 'bootstrap');
  const st = await router.forTenant(PLATFORM_TENANT);
  if ((await st.listConfigByPrefix<Account>(ACCOUNT_PREFIX)).some((r) => r.value.platformRole === 'platform-super-admin')) return 'exists';
  const at = now().toISOString();
  await saveAccount(router, { id: 'platform-super-admin', email: email.trim(), name: 'Platform super administrator', realm: 'platform', tenantId: PLATFORM_TENANT, level: null, platformRole: 'platform-super-admin', passwordHash: await hashPassword(password), createdAt: at, passwordChangedAt: at });
  return 'created';
}

// ---- new tenants and the super administrator invitation (APP-012) ------------------------------------------------------------------
export interface Invitation { email: string; tenantId: string; createdBy: string; createdAt: string; expiresAt: string; usedAt?: string }
const INVITE = 'invitation:';
const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const INVITE_DAYS = 7;

export async function createTenantWithInvitation(router: StorageRouter, o: { id: unknown; name: unknown; superAdminEmail: unknown; actor: string; now: () => Date }): Promise<{ tenant: { id: string; name: string }; invitation: { email: string; token: string; expiresAt: string } }> {
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  if (!SLUG.test(id) || id === PLATFORM_TENANT) throw new HttpError(422, 'INVALID_TENANT', 'The tenant id must be 3 to 40 characters: lower-case letters, digits and hyphens.');
  if (!name || name.length > 120) throw new HttpError(422, 'INVALID_TENANT', 'Give the tenant a name of up to 120 characters.');
  if (!validEmail(o.superAdminEmail)) throw new HttpError(422, 'INVALID_TENANT', 'Give a valid email address for the tenant super administrator.');
  const email = (o.superAdminEmail as string).trim();
  if (await findAccount(router, email, 'tenant')) throw new HttpError(409, 'EMAIL_IN_USE', 'That email address already has an account in another organisation.');
  try { await router.registerTenant(pooledEntry(id, 'default'), o.actor); } catch (e) {
    if (e instanceof RoutingError && e.code === 'TENANT_EXISTS') throw new HttpError(409, 'TENANT_EXISTS', 'A tenant with that id already exists.');
    throw e;
  }
  const at = o.now();
  const st = await router.forTenant(id);
  await st.putConfig('profile', { name, sample: false, createdAt: at.toISOString() });
  const token = `${id}.${randomBytes(24).toString('base64url')}`;
  const inv: Invitation = { email, tenantId: id, createdBy: o.actor, createdAt: at.toISOString(), expiresAt: new Date(at.getTime() + INVITE_DAYS * 86_400_000).toISOString() };
  await st.putConfig(INVITE + sha(token), inv);
  await st.addAudit(auditEvent(id, o.actor, 'tenant.create', id, `Tenant created; invitation sent to ${email}`, at));
  return { tenant: { id, name }, invitation: { email, token, expiresAt: inv.expiresAt } };
}

/** Turns an invitation into the tenant's super administrator account. The token works once. */
export async function acceptInvitation(router: StorageRouter, directory: Directory, o: { token: unknown; name: unknown; password: unknown; now: () => Date }): Promise<{ email: string; tenant: { id: string; name: string } }> {
  const bad = new HttpError(422, 'INVITATION_INVALID', 'This invitation is not valid. It may have been used or may have expired. Ask your administrator for a new one.');
  const token = typeof o.token === 'string' ? o.token : '';
  const dot = token.indexOf('.');
  if (dot < 1) throw bad;
  let st: TenantStorage;
  try { st = await router.forTenant(token.slice(0, dot)); } catch (e) { if (e instanceof RoutingError) throw bad; throw e; }
  const tenantId = token.slice(0, dot);
  const inv = await st.getConfig<Invitation>(INVITE + sha(token));
  const at = o.now();
  if (!inv || inv.usedAt || Date.parse(inv.expiresAt) <= at.getTime()) throw bad;
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  if (!name || name.length > 120) throw new HttpError(422, 'NAME_REQUIRED', 'Enter your name.');
  const weak = passwordProblem(o.password);
  if (weak) throw new HttpError(422, 'PASSWORD_WEAK', weak);
  if (await findAccount(router, inv.email, 'tenant')) throw bad;
  const id = `${tenantId}:${emailKey(inv.email).split('@')[0]!.replace(/[^a-z0-9._-]/g, '') || 'admin'}`;
  const account: Account = { id, email: inv.email, name, realm: 'tenant', tenantId, level: 'L5', platformRole: null, passwordHash: await hashPassword(o.password as string), createdAt: at.toISOString(), passwordChangedAt: at.toISOString() };
  await saveAccount(router, account);
  await st.putConfig(INVITE + sha(token), { ...inv, usedAt: at.toISOString() });
  await st.grant(id, 'tenant-super-admin');
  directory.set(id, principalOf(account));
  await st.addAudit(auditEvent(tenantId, id, 'tenant.super-admin-accepted', id, 'Accepted the invitation and set a password', at));
  return { email: inv.email, tenant: { id: tenantId, name: (await st.getConfig<{ name: string }>('profile'))?.name ?? tenantId } };
}
