import { randomUUID } from 'node:crypto';
import type { TenantStorage } from '../storage/types.ts';
import { People, type Incoming } from './people.ts';
import type { IdentitySettings, PersonRecord } from './types.ts';

/** Inbound SCIM 2.0 for one tenant (IDN-007, IDN-008, ROL-015). Users and Groups: create, replace, patch, delete (which deactivates), list with filter, ServiceProviderConfig. */
export interface Res { status: number; json: unknown }
export interface ScimCtx { tenantId: string; settings: IdentitySettings; people: People; st: TenantStorage; now: () => Date }
interface GroupRecord { id: string; displayName: string; externalId?: string; members: string[]; createdAt: string; updatedAt: string }

const USER = 'urn:ietf:params:scim:schemas:core:2.0:User';
const GROUP = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const ENT = 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User';
const LIST = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';
const BASE = '/scim/v2';
const FLAT: Record<string, string> = { username: 'userName', displayname: 'displayName', title: 'title', externalid: 'externalId' };
const GP = 'idp-group:';

export const scimError = (status: number, detail: string, scimType?: string): Res => ({
  status, json: { schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'], status: String(status), ...(scimType ? { scimType } : {}), detail },
});

const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : typeof v === 'string' && /^(true|false)$/i.test(v) ? v.toLowerCase() === 'true' : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' ? v.trim() : undefined);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const userResource = (p: PersonRecord, groups: GroupRecord[]) => ({
  schemas: [USER, ENT], id: p.key, ...(p.externalId ? { externalId: p.externalId } : {}), userName: p.userName,
  displayName: p.displayName, ...(p.title ? { title: p.title } : {}), active: p.active,
  ...(p.email ? { emails: [{ value: p.email, type: 'work', primary: true }] } : {}),
  groups: groups.filter((g) => g.members.includes(p.key)).map((g) => ({ value: g.id, display: g.displayName })),
  [ENT]: { ...(p.department ? { department: p.department } : {}), ...(p.manager ? { manager: { displayName: p.manager } } : {}) },
  meta: { resourceType: 'User', created: p.createdAt, lastModified: p.updatedAt, location: `${BASE}/Users/${encodeURIComponent(p.key)}` },
});
const groupResource = (g: GroupRecord) => ({
  schemas: [GROUP], id: g.id, ...(g.externalId ? { externalId: g.externalId } : {}), displayName: g.displayName,
  members: g.members.map((m) => ({ value: m })), meta: { resourceType: 'Group', created: g.createdAt, lastModified: g.updatedAt, location: `${BASE}/Groups/${g.id}` },
});

export const serviceProviderConfig = () => ({
  schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],
  documentationUri: 'docs/identity.md',
  patch: { supported: true }, bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 }, filter: { supported: true, maxResults: 200 },
  changePassword: { supported: false }, sort: { supported: false }, etag: { supported: false },
  authenticationSchemes: [{ type: 'oauthbearertoken', name: 'Bearer token', description: 'A per-organisation bearer token created in Admin, Identity and directory. Only its hash is stored.', primary: true }],
  meta: { resourceType: 'ServiceProviderConfig', location: `${BASE}/ServiceProviderConfig` },
});
const resourceTypes = () => ({
  schemas: [LIST], totalResults: 2, startIndex: 1, itemsPerPage: 2,
  Resources: [
    { schemas: ['urn:ietf:params:scim:schemas:core:2.0:ResourceType'], id: 'User', name: 'User', endpoint: '/Users', schema: USER, schemaExtensions: [{ schema: ENT, required: false }] },
    { schemas: ['urn:ietf:params:scim:schemas:core:2.0:ResourceType'], id: 'Group', name: 'Group', endpoint: '/Groups', schema: GROUP },
  ],
});

/** `attr eq "value"` is the one filter identity providers use to find a person before creating them. */
function parseFilter(f: string | null): { attr: string; value: string } | null | 'bad' {
  if (!f) return null;
  const m = /^\s*([A-Za-z.]+)\s+eq\s+"((?:[^"\\]|\\.)*)"\s*$/i.exec(f);
  return m ? { attr: m[1]!.toLowerCase(), value: m[2]!.replace(/\\(.)/g, '$1') } : 'bad';
}
function page<T>(items: T[], q: { get(k: string): string | null }, map: (x: T) => unknown): Res {
  const start = Math.max(1, Number(q.get('startIndex') ?? 1) || 1);
  const count = Math.min(200, Math.max(0, q.get('count') === null ? 100 : Number(q.get('count')) || 0));
  const slice = items.slice(start - 1, start - 1 + count);
  return { status: 200, json: { schemas: [LIST], totalResults: items.length, startIndex: start, itemsPerPage: slice.length, Resources: slice.map(map) } };
}

export async function handleScim(ctx: ScimCtx, method: string, sub: string[], q: { get(k: string): string | null }, body: any): Promise<Res> {
  const groups = async (): Promise<GroupRecord[]> => (await ctx.st.listConfigByPrefix<GroupRecord>(GP)).map((r) => r.value);
  const [kind, rawId] = sub; const id = rawId ? decodeURIComponent(rawId) : undefined;
  if (kind === 'ServiceProviderConfig' && !id && method === 'GET') return { status: 200, json: serviceProviderConfig() };
  if (kind === 'ResourceTypes' && !id && method === 'GET') return { status: 200, json: resourceTypes() };
  if (kind === 'Users') return users(ctx, method, id, q, body, groups);
  if (kind === 'Groups') return groupsRoute(ctx, method, id, q, body, groups);
  return scimError(404, 'No such SCIM resource.');
}

/** Turns a SCIM user body into what the directory layer takes. A manager is stored as that person's email or user name. */
async function toIncoming(ctx: ScimCtx, b: Record<string, unknown>, base?: PersonRecord): Promise<{ ok: true; inc: Incoming } | { ok: false; res: Res }> {
  const userName = text(b['userName']) ?? base?.userName;
  if (!userName) return { ok: false, res: scimError(400, 'userName is required.', 'invalidValue') };
  const emails = Array.isArray(b['emails']) ? (b['emails'] as unknown[]).map(rec) : [];
  const email = text((emails.find((e) => e['primary'] === true) ?? emails[0])?.['value']) ?? (userName.includes('@') ? userName : base?.email);
  const name = rec(b['name']);
  const displayName = text(b['displayName']) ?? text(name['formatted']) ?? ([text(name['givenName']), text(name['familyName'])].filter(Boolean).join(' ') || base?.displayName || userName);
  const ent = rec(b[ENT]);
  const mgr = rec(ent['manager']);
  const mgrRef = text(mgr['value']);
  const mgrPerson = mgrRef ? await ctx.people.get(ctx.st, mgrRef) : null;
  const manager = ent['manager'] === undefined ? undefined : mgrPerson ? (mgrPerson.email ?? mgrPerson.userName) : (text(mgr['displayName']) ?? mgrRef ?? '');
  const active = b['active'] === undefined ? (base?.active ?? true) : bool(b['active']);
  if (active === undefined) return { ok: false, res: scimError(400, 'active must be true or false.', 'invalidValue') };
  const externalId = text(b['externalId']) ?? base?.externalId;
  const title = b['title'] === undefined ? base?.title : text(b['title']) ?? '';
  const department = ent['department'] === undefined ? base?.department : text(ent['department']) ?? '';
  const inc: Incoming = { userName, displayName, active, ...(email ? { email } : {}), ...(externalId ? { externalId } : {}),
    ...(title !== undefined ? { title } : {}), ...(department !== undefined ? { department } : {}), ...(manager !== undefined ? { manager } : base?.manager ? { manager: base.manager } : {}) };
  return { ok: true, inc };
}

async function outcomeRes(ctx: ScimCtx, source: string, r: Awaited<ReturnType<People['upsert']>>, status: number, groups: () => Promise<GroupRecord[]>): Promise<Res> {
  if (r.leaver) await ctx.people.announceLeavers(ctx.st, ctx.tenantId, source, [r.leaver]);
  if (r.outcome === 'rejected') return scimError(400, r.reason!, 'invalidValue');
  return { status, json: userResource(r.person!, await groups()) };
}

async function users(ctx: ScimCtx, method: string, id: string | undefined, q: { get(k: string): string | null }, body: any, groups: () => Promise<GroupRecord[]>): Promise<Res> {
  if (!id) {
    if (method === 'GET') {
      const f = parseFilter(q.get('filter'));
      if (f === 'bad') return scimError(400, 'Only filters of the form userName eq "value" are supported.', 'invalidFilter');
      let list = await ctx.people.list(ctx.st);
      if (f) {
        const v = f.value.toLowerCase();
        const get: Record<string, (p: PersonRecord) => string | undefined> = { username: (p) => p.userName, 'emails.value': (p) => p.email, externalid: (p) => p.externalId, id: (p) => p.key, displayname: (p) => p.displayName };
        const fn = get[f.attr];
        if (!fn) return scimError(400, `Cannot filter on ${f.attr}.`, 'invalidFilter');
        list = list.filter((p) => fn(p)?.toLowerCase() === v);
      }
      const gs = await groups();
      return page(list, q, (p) => userResource(p, gs));
    }
    if (method === 'POST') {
      const r = await toIncoming(ctx, rec(body));
      if (!r.ok) return r.res;
      const found = await ctx.people.find(ctx.st, { userName: r.inc.userName, ...(r.inc.email ? { email: r.inc.email } : {}) });
      if (found?.active) return scimError(409, `A person with userName ${r.inc.userName} already exists.`, 'uniqueness');
      return outcomeRes(ctx, 'scim', await ctx.people.upsert(ctx.st, ctx.tenantId, ctx.settings, r.inc, 'scim'), 201, groups);
    }
    return scimError(405, 'Method not allowed.');
  }
  const p = await ctx.people.get(ctx.st, id);
  if (!p) return scimError(404, 'No such user.');
  if (method === 'GET') return { status: 200, json: userResource(p, await groups()) };
  if (method === 'PUT') {
    const r = await toIncoming(ctx, { userName: p.userName, ...rec(body), ...(rec(body)['active'] === undefined ? { active: true } : {}) });
    if (!r.ok) return r.res;
    return outcomeRes(ctx, 'scim', await ctx.people.upsert(ctx.st, ctx.tenantId, ctx.settings, r.inc, 'scim'), 200, groups);
  }
  if (method === 'PATCH') {
    const ops = Array.isArray(rec(body)['Operations']) ? (rec(body)['Operations'] as unknown[]).map(rec) : null;
    if (!ops) return scimError(400, 'A patch needs an Operations list.', 'invalidSyntax');
    const merged: Record<string, unknown> = {};
    for (const op of ops) {
      const verb = String(op['op'] ?? '').toLowerCase(); const path = text(op['path']); const value = op['value'];
      if (!['add', 'replace', 'remove'].includes(verb)) return scimError(400, `Unknown operation ${String(op['op'])}.`, 'invalidSyntax');
      if (!path) { if (verb !== 'remove') Object.assign(merged, rec(value)); continue; }
      const v = verb === 'remove' ? '' : value;
      const low = path.toLowerCase();
      if (low === 'active') merged['active'] = verb === 'remove' ? false : value;
      else if (FLAT[low]) merged[FLAT[low]!] = v;
      else if (low.startsWith('emails')) merged['emails'] = [{ value: v, primary: true }];
      else if (low === 'name.formatted') merged['displayName'] = v;
      else if (low.endsWith(':department') || low === 'department') merged[ENT] = { ...rec(merged[ENT]), department: v };
      else if (low.endsWith(':manager') || low === 'manager') merged[ENT] = { ...rec(merged[ENT]), manager: typeof v === 'string' ? { value: v } : v };
      // other paths carry facts OmniOps does not keep (PPL-002), so they are accepted and ignored
    }
    const r = await toIncoming(ctx, merged, p);
    if (!r.ok) return r.res;
    return outcomeRes(ctx, 'scim', await ctx.people.upsert(ctx.st, ctx.tenantId, ctx.settings, r.inc, 'scim'), 200, groups);
  }
  if (method === 'DELETE') {
    // A deleted person is deactivated, never erased, so the audit trail keeps its subject (ROL-015).
    if (p.active) await ctx.people.announceLeavers(ctx.st, ctx.tenantId, 'scim', [await ctx.people.deactivate(ctx.st, p, 'scim')]);
    for (const g of await groups()) if (g.members.includes(p.key)) await ctx.st.putConfig(GP + g.id, { ...g, members: g.members.filter((m) => m !== p.key) });
    return { status: 204, json: null };
  }
  return scimError(405, 'Method not allowed.');
}

/** Re-reads which SCIM groups each of these people is in and lets the group table decide their access. */
async function recompute(ctx: ScimCtx, keys: string[], gs: GroupRecord[]): Promise<void> {
  for (const k of new Set(keys)) {
    const p = await ctx.people.get(ctx.st, k);
    if (!p || !p.active) continue;
    const names = gs.filter((g) => g.members.includes(k)).map((g) => g.displayName);
    await ctx.people.upsert(ctx.st, ctx.tenantId, ctx.settings, { userName: p.userName, displayName: p.displayName, ...(p.email ? { email: p.email } : {}), groups: names, active: true }, 'scim');
  }
}

async function groupsRoute(ctx: ScimCtx, method: string, id: string | undefined, q: { get(k: string): string | null }, body: any, groups: () => Promise<GroupRecord[]>): Promise<Res> {
  const save = (g: GroupRecord) => ctx.st.putConfig(GP + g.id, g);
  const memberKeys = async (v: unknown): Promise<string[] | Res> => {
    const keys: string[] = [];
    for (const m of Array.isArray(v) ? v : []) {
      const ref = text(rec(m)['value']);
      if (!ref || !(await ctx.people.get(ctx.st, ref))) return scimError(400, `Member ${String(ref)} is not a user of this organisation.`, 'invalidValue');
      keys.push(ref);
    }
    return keys;
  };
  if (!id) {
    if (method === 'GET') {
      const f = parseFilter(q.get('filter'));
      if (f === 'bad' || (f && f.attr !== 'displayname')) return scimError(400, 'Only filters of the form displayName eq "value" are supported for groups.', 'invalidFilter');
      return page((await groups()).filter((g) => !f || g.displayName.toLowerCase() === f.value.toLowerCase()), q, groupResource);
    }
    if (method === 'POST') {
      const b = rec(body); const name = text(b['displayName']);
      if (!name) return scimError(400, 'displayName is required.', 'invalidValue');
      if ((await groups()).some((g) => g.displayName.toLowerCase() === name.toLowerCase())) return scimError(409, `A group named ${name} already exists.`, 'uniqueness');
      const m = await memberKeys(b['members']); if (!Array.isArray(m)) return m;
      const now = ctx.now().toISOString();
      const g: GroupRecord = { id: randomUUID(), displayName: name, members: [...new Set(m)], createdAt: now, updatedAt: now, ...(text(b['externalId']) ? { externalId: text(b['externalId'])! } : {}) };
      await save(g); await recompute(ctx, g.members, await groups());
      return { status: 201, json: groupResource(g) };
    }
    return scimError(405, 'Method not allowed.');
  }
  const g = (await groups()).find((x) => x.id === id);
  if (!g) return scimError(404, 'No such group.');
  if (method === 'GET') return { status: 200, json: groupResource(g) };
  const touched = [...g.members];
  let next: GroupRecord = { ...g, updatedAt: ctx.now().toISOString() };
  if (method === 'PUT') {
    const b = rec(body); const m = await memberKeys(b['members'] ?? []); if (!Array.isArray(m)) return m;
    next = { ...next, displayName: text(b['displayName']) ?? g.displayName, members: [...new Set(m)] };
  } else if (method === 'PATCH') {
    const ops = Array.isArray(rec(body)['Operations']) ? (rec(body)['Operations'] as unknown[]).map(rec) : null;
    if (!ops) return scimError(400, 'A patch needs an Operations list.', 'invalidSyntax');
    let members = [...g.members];
    for (const op of ops) {
      const verb = String(op['op'] ?? '').toLowerCase(); const path = text(op['path']) ?? ''; const low = path.toLowerCase();
      if (!['add', 'replace', 'remove'].includes(verb)) return scimError(400, `Unknown operation ${String(op['op'])}.`, 'invalidSyntax');
      if (low === 'displayname') { const n = text(op['value']); if (n) next.displayName = n; continue; }
      if (low.startsWith('members') || (!path && op['value'] && rec(op['value'])['members'])) {
        const filt = /members\[value eq "([^"]+)"\]/i.exec(path);
        if (verb === 'remove') {
          const rm = filt ? [filt[1]!] : (Array.isArray(op['value']) ? (op['value'] as unknown[]).map((m) => text(rec(m)['value']) ?? '') : members);
          members = members.filter((m) => !rm.includes(m));
          continue;
        }
        const list = await memberKeys(path ? op['value'] : rec(op['value'])['members']); if (!Array.isArray(list)) return list;
        members = verb === 'replace' ? [...new Set(list)] : [...new Set([...members, ...list])];
      }
    }
    next.members = members;
  } else if (method === 'DELETE') {
    await ctx.st.deleteConfig(GP + g.id);
    await recompute(ctx, touched, await groups());
    return { status: 204, json: null };
  } else return scimError(405, 'Method not allowed.');
  await save(next);
  await recompute(ctx, [...touched, ...next.members], await groups());
  return { status: 200, json: groupResource(next) };
}
