import { createPrivateKey, sign } from 'node:crypto';
import { b64u } from './jwt.ts';
import { getJson, postForm, type Fetch } from './http.ts';
import type { DirectoryPerson, DirectorySettings } from './types.ts';

/**
 * Pull-sync mappers: what each provider's JSON says about a person, turned into one directory person (IDN-009).
 * Pure functions with fixtures in the tests. Work facts only: name, email, title, manager, department, groups, active (PPL-002).
 * Guests and external accounts are not the organisation's own people, so they map to null (ROL-015).
 */
const clean = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const person = (p: DirectoryPerson): DirectoryPerson => { for (const k of ['email', 'title', 'manager', 'department'] as const) if (p[k] === undefined) delete p[k]; return p; };

/** Microsoft Graph /users item (with $expand=manager). */
export function mapGraphUser(u: any, groups: string[]): DirectoryPerson | null {
  if (!u || typeof u !== 'object' || String(u.userType ?? 'Member').toLowerCase() === 'guest') return null;
  const email = clean(u.mail) ?? (clean(u.userPrincipalName)?.includes('@') ? clean(u.userPrincipalName) : undefined);
  const userName = clean(u.userPrincipalName) ?? email;
  if (!clean(u.id) || !userName) return null;
  const m = u.manager;
  return person({
    externalId: String(u.id), userName, email: email?.toLowerCase(), displayName: clean(u.displayName) ?? userName,
    title: clean(u.jobTitle), department: clean(u.department), manager: clean(m?.mail) ?? clean(m?.userPrincipalName) ?? clean(m?.displayName),
    groups, active: u.accountEnabled !== false,
  });
}

/** Google Workspace Directory API users item. A suspended or archived user is inactive. */
export function mapGoogleUser(u: any, groups: string[]): DirectoryPerson | null {
  const email = clean(u?.primaryEmail);
  if (!email || !clean(u.id)) return null;
  const orgs: any[] = Array.isArray(u.organizations) ? u.organizations : [];
  const org = orgs.find((o) => o?.primary) ?? orgs[0];
  const rel: any[] = Array.isArray(u.relations) ? u.relations : [];
  return person({
    externalId: String(u.id), userName: email, email: email.toLowerCase(), displayName: clean(u.name?.fullName) ?? email,
    title: clean(org?.title), department: clean(org?.department), manager: clean(rel.find((r) => r?.type === 'manager')?.value),
    groups, active: u.suspended !== true && u.archived !== true,
  });
}

const OKTA_ACTIVE = new Set(['ACTIVE', 'PROVISIONED', 'RECOVERY', 'PASSWORD_EXPIRED', 'LOCKED_OUT']);
/** Okta /api/v1/users item. DEPROVISIONED, SUSPENDED and STAGED people have no access. */
export function mapOktaUser(u: any, groups: string[]): DirectoryPerson | null {
  const p = u?.profile;
  const login = clean(p?.login) ?? clean(p?.email);
  if (!clean(u?.id) || !login) return null;
  const name = clean(p.displayName) ?? ([clean(p.firstName), clean(p.lastName)].filter(Boolean).join(' ') || login);
  return person({
    externalId: String(u.id), userName: login, email: clean(p.email)?.toLowerCase(), displayName: name,
    title: clean(p.title), department: clean(p.department), manager: clean(p.manager) ?? clean(p.managerId),
    groups, active: OKTA_ACTIVE.has(String(u.status).toUpperCase()),
  });
}

/** Everything a pull needs from the outside: injectable fetch, vault lookup and clock. */
export interface ReadEnv { fetch: Fetch; secret: (ref: string) => string | undefined; nowSec: () => number }
export interface DirectoryReader { read(): Promise<{ people: DirectoryPerson[]; guests: number }>; probe(): Promise<string> }

const need = (env: ReadEnv, ref: string, what: string): string => {
  const v = env.secret(ref);
  if (!v) throw new Error(`${what} (${ref}) is not available in the vault.`);
  return v;
};
/** Follows `next` links page by page, with a hard stop so a misbehaving provider cannot loop forever. */
async function pages<T>(first: string, next: (url: string) => Promise<{ items: T[]; next?: string | null }>): Promise<T[]> {
  const out: T[] = []; let url: string | null | undefined = first;
  for (let i = 0; url && i < 500; i++) { const r = await next(url); out.push(...r.items); url = r.next; }
  return out;
}
const enc = encodeURIComponent;

function graphReader(d: DirectorySettings, env: ReadEnv): DirectoryReader {
  const token = async (): Promise<string> => {
    const secret = need(env, d.clientSecretRef!, 'The Microsoft client secret');
    const j = await postForm(env.fetch, `https://login.microsoftonline.com/${enc(d.azureTenantId!)}/oauth2/v2.0/token`,
      { grant_type: 'client_credentials', client_id: d.clientId!, client_secret: secret, scope: 'https://graph.microsoft.com/.default' }, 'Microsoft sign-in');
    if (typeof j.access_token !== 'string') throw new Error('Microsoft sign-in did not return an access token.');
    return j.access_token as string;
  };
  const list = async (tok: string, url: string, what: string): Promise<any[]> =>
    pages<any>(url, async (u) => { const { json } = await getJson(env.fetch, u, what, { authorization: `Bearer ${tok}` }); return { items: json.value ?? [], next: json['@odata.nextLink'] }; });
  return {
    async read() {
      const tok = await token();
      const users = await list(tok, 'https://graph.microsoft.com/v1.0/users?$select=id,displayName,mail,userPrincipalName,jobTitle,department,accountEnabled,userType&$expand=manager($select=id,displayName,mail,userPrincipalName)&$top=100', 'Microsoft Graph users');
      const groups = await list(tok, 'https://graph.microsoft.com/v1.0/groups?$select=id,displayName&$top=100', 'Microsoft Graph groups');
      const by = new Map<string, string[]>();
      for (const g of groups) for (const m of await list(tok, `https://graph.microsoft.com/v1.0/groups/${enc(g.id)}/members?$select=id&$top=100`, `Members of ${g.displayName}`)) (by.get(m.id) ?? by.set(m.id, []).get(m.id)!).push(g.displayName);
      let guests = 0; const people: DirectoryPerson[] = [];
      for (const u of users) { const p = mapGraphUser(u, by.get(u.id) ?? []); if (p) people.push(p); else guests++; }
      return { people, guests };
    },
    async probe() { const tok = await token(); const { json } = await getJson(env.fetch, 'https://graph.microsoft.com/v1.0/users?$top=1&$select=id', 'Microsoft Graph users', { authorization: `Bearer ${tok}` }); return `Signed in and read ${(json.value ?? []).length ? 'a user' : 'an empty directory'}.`; },
  };
}

const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/admin.directory.user.readonly https://www.googleapis.com/auth/admin.directory.group.readonly https://www.googleapis.com/auth/admin.directory.group.member.readonly';
function googleReader(d: DirectorySettings, env: ReadEnv): DirectoryReader {
  const token = async (): Promise<string> => {
    let key: { client_email?: string; private_key?: string };
    try { key = JSON.parse(need(env, d.serviceAccountRef!, 'The Google service account key')); } catch (e) { if (e instanceof SyntaxError) throw new Error('The Google service account key is not valid JSON.'); throw e; }
    if (!key.client_email || !key.private_key) throw new Error('The Google service account key has no client_email or private_key.');
    const iat = env.nowSec();
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = b64u(JSON.stringify({ iss: key.client_email, sub: d.adminEmail, scope: GOOGLE_SCOPE, aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3000 }));
    const sig = b64u(sign('sha256', Buffer.from(`${head}.${claims}`, 'utf8'), createPrivateKey(key.private_key)));
    const j = await postForm(env.fetch, 'https://oauth2.googleapis.com/token', { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${sig}` }, 'Google sign-in');
    if (typeof j.access_token !== 'string') throw new Error('Google sign-in did not return an access token.');
    return j.access_token as string;
  };
  const list = async (tok: string, base: string, field: string, what: string): Promise<any[]> =>
    pages<any>(base, async (u) => { const { json } = await getJson(env.fetch, u, what, { authorization: `Bearer ${tok}` }); return { items: json[field] ?? [], next: json.nextPageToken ? `${base}${base.includes('?') ? '&' : '?'}pageToken=${enc(json.nextPageToken)}` : null }; });
  const api = 'https://admin.googleapis.com/admin/directory/v1';
  const cust = enc(d.customerId!);
  return {
    async read() {
      const tok = await token();
      const users = await list(tok, `${api}/users?customer=${cust}&maxResults=500&projection=full&showDeleted=false`, 'users', 'Google users');
      const groups = await list(tok, `${api}/groups?customer=${cust}&maxResults=200`, 'groups', 'Google groups');
      const by = new Map<string, string[]>();
      for (const g of groups) for (const m of await list(tok, `${api}/groups/${enc(g.id)}/members?maxResults=200`, 'members', `Members of ${g.name ?? g.email}`)) {
        if (m.type === 'USER' && m.email) (by.get(String(m.email).toLowerCase()) ?? by.set(String(m.email).toLowerCase(), []).get(String(m.email).toLowerCase())!).push(g.name ?? g.email);
      }
      let guests = 0; const people: DirectoryPerson[] = [];
      for (const u of users) { const p = mapGoogleUser(u, by.get(String(u.primaryEmail).toLowerCase()) ?? []); if (p) people.push(p); else guests++; }
      return { people, guests };
    },
    async probe() { const tok = await token(); await getJson(env.fetch, `${api}/users?customer=${cust}&maxResults=1`, 'Google users', { authorization: `Bearer ${tok}` }); return 'Signed in as the service account and read the user list.'; },
  };
}

const nextLink = (h: string | null): string | null => { const m = h ? /<([^>]+)>;\s*rel="next"/.exec(h) : null; return m ? m[1]! : null; };
function oktaReader(d: DirectorySettings, env: ReadEnv): DirectoryReader {
  const hdr = () => ({ authorization: `SSWS ${need(env, d.apiTokenRef!, 'The Okta API token')}` });
  const list = (url: string, what: string): Promise<any[]> => pages<any>(url, async (u) => { const { json, res } = await getJson(env.fetch, u, what, hdr()); return { items: Array.isArray(json) ? json : [], next: nextLink(res.headers.get('link')) }; });
  return {
    async read() {
      const users = await list(`${d.orgUrl}/api/v1/users?limit=200`, 'Okta users');
      const groups = await list(`${d.orgUrl}/api/v1/groups?limit=200`, 'Okta groups');
      const by = new Map<string, string[]>();
      for (const g of groups) for (const m of await list(`${d.orgUrl}/api/v1/groups/${enc(g.id)}/users?limit=200`, `Members of ${g.profile?.name}`)) (by.get(m.id) ?? by.set(m.id, []).get(m.id)!).push(String(g.profile?.name ?? g.id));
      let guests = 0; const people: DirectoryPerson[] = [];
      for (const u of users) { const p = mapOktaUser(u, by.get(u.id) ?? []); if (p) people.push(p); else guests++; }
      return { people, guests };
    },
    async probe() { await getJson(env.fetch, `${d.orgUrl}/api/v1/users?limit=1`, 'Okta users', hdr()); return 'The API token works and the user list can be read.'; },
  };
}

/** The reader for a tenant's pull source, or null for none and for SCIM (which pushes). */
export function readerFor(d: DirectorySettings, env: ReadEnv): DirectoryReader | null {
  return d.kind === 'microsoft-graph' ? graphReader(d, env) : d.kind === 'google-workspace' ? googleReader(d, env) : d.kind === 'okta' ? oktaReader(d, env) : null;
}
