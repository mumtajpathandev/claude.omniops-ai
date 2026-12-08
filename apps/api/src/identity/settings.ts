import { ROLE_NAMES, type RoleName } from '@omniops/domain';
import { DIRECTORY_KINDS, LEVELS, SIGN_IN_KINDS, type DirectoryKind, type DirectorySettings, type GroupRule, type IdentitySettings, type Level, type SignInKind } from './types.ts';

export type SettingsResult = { ok: true; settings: IdentitySettings } | { ok: false; error: string };

/** A key that is allowed to hold a secret only when it is a vault reference (name ends in Ref). */
const SECRET_KEY = /pass|secret|token|api.?key|credential|private/i;
const PEM_OR_KEY = /-----BEGIN [A-Z ]*-----|^sk-[A-Za-z0-9]{16,}|^eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\./;
const VAULT_REF = /^vault:[A-Za-z0-9][A-Za-z0-9_./-]*$/;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The server calls out to addresses a tenant administrator typed, so it only calls public https addresses (no IP numbers, no localhost, no internal names). */
export function isPublicHttpsUrl(value: string): boolean {
  let u: URL;
  try { u = new URL(value); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.hash) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || /^[0-9.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return false;
  return !/(^|\.)(localhost|local|internal|intranet|lan|corp|home)$/.test(h);
}

function scanForSecrets(value: unknown, path: string): string | null {
  if (Array.isArray(value)) { for (const v of value) { const r = scanForSecrets(v, path); if (r) return r; } return null; }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY.test(k) && !/Ref$/.test(k)) return `“${k}” looks like a secret. Store it in the vault and send only a vault reference, for example clientSecretRef.`;
      const r = scanForSecrets(v, k); if (r) return r;
    }
    return null;
  }
  if (typeof value === 'string' && PEM_OR_KEY.test(value.trim())) return `The value of “${path}” looks like a secret or key. Store it in the vault and send only a vault reference.`;
  return null;
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function refOr(input: Record<string, unknown>, key: string, label: string, required: boolean): { ok: true; value?: string } | { ok: false; error: string } {
  const v = str(input[key]);
  if (!v) return required ? { ok: false, error: `${label} is needed: a vault reference such as vault:identity/acme.` } : { ok: true };
  if (!VAULT_REF.test(v)) return { ok: false, error: `${label} must look like vault:path/name. Never paste the secret itself.` };
  return { ok: true, value: v };
}

function validateDirectory(input: unknown): { ok: true; directory: DirectorySettings } | { ok: false; error: string } {
  const d = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const kind = (d['kind'] === undefined ? 'none' : String(d['kind'])) as DirectoryKind;
  if (!DIRECTORY_KINDS.includes(kind)) return { ok: false, error: `Directory source must be one of: ${DIRECTORY_KINDS.join(', ')}.` };
  const interval = d['syncIntervalMinutes'] === undefined ? 60 : Number(d['syncIntervalMinutes']);
  if (!Number.isInteger(interval) || interval < 15 || interval > 1440) return { ok: false, error: 'The sync interval must be a whole number of minutes between 15 and 1440.' };
  const out: DirectorySettings = { kind, syncIntervalMinutes: interval };
  if (kind === 'microsoft-graph') {
    const t = str(d['azureTenantId']); const c = str(d['clientId']);
    if (!/^[A-Za-z0-9.-]{3,100}$/.test(t)) return { ok: false, error: 'Microsoft Entra ID needs the directory (tenant) id or domain.' };
    if (!c) return { ok: false, error: 'Microsoft Entra ID needs the application (client) id.' };
    const r = refOr(d, 'clientSecretRef', 'The client secret reference', true);
    if (!r.ok) return r;
    out.azureTenantId = t; out.clientId = c; out.clientSecretRef = r.value!;
  }
  if (kind === 'google-workspace') {
    const cust = str(d['customerId']) || 'my_customer'; const admin = str(d['adminEmail']);
    if (!/^[A-Za-z0-9_]{3,40}$/.test(cust)) return { ok: false, error: 'The Google customer id must be letters and digits, or my_customer.' };
    if (!EMAIL.test(admin)) return { ok: false, error: 'Google Workspace needs the email address of an administrator the service account acts for.' };
    const r = refOr(d, 'serviceAccountRef', 'The service account key reference', true);
    if (!r.ok) return r;
    out.customerId = cust; out.adminEmail = admin; out.serviceAccountRef = r.value!;
  }
  if (kind === 'okta') {
    const url = str(d['orgUrl']).replace(/\/+$/, '');
    if (!isPublicHttpsUrl(url) || new URL(url).pathname !== '/') return { ok: false, error: 'Okta needs the organisation address, a public https address such as https://acme.okta.com.' };
    const r = refOr(d, 'apiTokenRef', 'The API token reference', true);
    if (!r.ok) return r;
    out.orgUrl = url; out.apiTokenRef = r.value!;
  }
  return { ok: true, directory: out };
}

/**
 * Checks per-tenant identity settings (IDN-001 to IDN-004). Pattern copied from validateMailConfig: refuse anything that looks like a secret,
 * accept only vault references, and say in plain words what is wrong. Pure; the caller decides who may save.
 */
export function validateIdentitySettings(input: Record<string, unknown>): SettingsResult {
  const leak = scanForSecrets(input, 'settings');
  if (leak) return { ok: false, error: leak };
  const provider = (input['provider'] === undefined ? 'none' : String(input['provider'])) as SignInKind;
  if (!SIGN_IN_KINDS.includes(provider)) return { ok: false, error: `Sign-in method must be one of: ${SIGN_IN_KINDS.join(', ')}.` };

  const rawDomains = input['allowedEmailDomains'] === undefined ? [] : input['allowedEmailDomains'];
  if (!Array.isArray(rawDomains)) return { ok: false, error: 'allowedEmailDomains must be a list of domains such as acme.example.' };
  const domains = [...new Set(rawDomains.map((x) => String(x).trim().toLowerCase().replace(/^@/, '')))];
  if (domains.length > 50) return { ok: false, error: 'At most 50 email domains.' };
  for (const x of domains) if (!DOMAIN.test(x)) return { ok: false, error: `“${x}” is not a domain name such as acme.example.` };

  const rawMap = input['groupMapping'] === undefined ? [] : input['groupMapping'];
  if (!Array.isArray(rawMap)) return { ok: false, error: 'groupMapping must be a list of rows with a group and a level or a role.' };
  if (rawMap.length > 200) return { ok: false, error: 'At most 200 group rows.' };
  const mapping: GroupRule[] = [];
  for (const [i, row] of rawMap.entries()) {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    const group = str(r['group']);
    if (!group || group.length > 200) return { ok: false, error: `Group row ${i + 1} needs a group name of up to 200 characters.` };
    const rule: GroupRule = { group };
    if (r['level'] !== undefined && r['level'] !== '') {
      if (!LEVELS.includes(r['level'] as Level)) return { ok: false, error: `Group “${group}”: level must be one of ${LEVELS.join(', ')}.` };
      rule.level = r['level'] as Level;
    }
    if (r['role'] !== undefined && r['role'] !== '') {
      if (!ROLE_NAMES.includes(r['role'] as RoleName)) return { ok: false, error: `Group “${group}”: role must be one of ${ROLE_NAMES.join(', ')}.` };
      if (r['role'] === 'tenant-super-admin') return { ok: false, error: `Group “${group}”: the super administrator is exactly one person and is handed over by the current one, never given by a group.` };
      rule.role = r['role'] as RoleName;
    }
    if (!rule.level && !rule.role) return { ok: false, error: `Group “${group}” needs a level, a role, or both. Everyone else stays a viewer.` };
    mapping.push(rule);
  }

  const dir = validateDirectory(input['directory']);
  if (!dir.ok) return dir;

  const s: IdentitySettings = { provider, allowedEmailDomains: domains, groupMapping: mapping, defaultAccess: 'viewer', directory: dir.directory };
  if (provider === 'oidc') {
    const issuer = str(input['issuer']);
    if (!isPublicHttpsUrl(issuer) || new URL(issuer).search) return { ok: false, error: 'The issuer must be a public https address, for example https://login.microsoftonline.com/<directory-id>/v2.0.' };
    const clientId = str(input['clientId']);
    if (!clientId) return { ok: false, error: 'OpenID Connect needs the client id.' };
    const ref = refOr(input, 'clientSecretRef', 'The client secret reference', true);
    if (!ref.ok) return ref;
    if (!domains.length) return { ok: false, error: 'Add at least one allowed email domain, so people are matched to this organisation.' };
    s.issuer = issuer; s.clientId = clientId; s.clientSecretRef = ref.value!;
  }
  if (provider === 'saml-metadata-later') {
    const m = str(input['samlMetadataUrl']);
    if (m) { if (!isPublicHttpsUrl(m)) return { ok: false, error: 'The SAML metadata address must be a public https address.' }; s.samlMetadataUrl = m; }
  }
  return { ok: true, settings: s };
}

/** What a person gets from their groups: the highest level any group gives and every role any group gives. No match means viewer (ROL-014). */
export function evaluateGroups(rules: GroupRule[], groups: string[]): { level: Level; roles: RoleName[] } {
  const have = new Set(groups.map((g) => g.trim().toLowerCase()));
  let level: Level = 'L1'; const roles = new Set<RoleName>();
  for (const r of rules) {
    if (!have.has(r.group.toLowerCase())) continue;
    if (r.level && LEVELS.indexOf(r.level) > LEVELS.indexOf(level)) level = r.level;
    if (r.role && r.role !== 'tenant-super-admin') roles.add(r.role);
  }
  return { level, roles: [...roles].sort() };
}

/** The rows that give an administrator role, compared before and after a change: only the super administrator may change them (ROL-012). */
export const adminRows = (rules: GroupRule[]): string => JSON.stringify(rules.filter((r) => r.role === 'tenant-admin').map((r) => r.group.toLowerCase()).sort());

export const emptySettings = (): IdentitySettings => ({ provider: 'none', allowedEmailDomains: [], groupMapping: [], defaultAccess: 'viewer', directory: { kind: 'none', syncIntervalMinutes: 60 } });
