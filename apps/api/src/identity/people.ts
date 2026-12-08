import { auditEvent, type AuditEvent, type RoleName } from '@omniops/domain';
import type { Directory } from '../auth.ts';
import type { Store } from '../store.ts';
import { evaluateGroups } from './settings.ts';
import type { IdentitySettings, Level, PersonRecord } from './types.ts';

export interface PeopleEnv { store: Store; directory: Directory; audit: (e: AuditEvent) => void; now: () => Date }

/** What a source tells us about one person. `groups` left out means this source says nothing about groups, so the groups it gave earlier stay. */
export interface Incoming {
  externalId?: string; userName: string; email?: string; displayName: string;
  title?: string; manager?: string; department?: string; groups?: string[]; active: boolean;
}
export type Outcome = 'added' | 'reactivated' | 'changed' | 'unchanged' | 'left' | 'rejected';
export interface LeaverNote { name: string; removedRoles: RoleName[]; superAdminKept: boolean }

const PERSON = 'idp-person:';
export const keyFor = (email: string | undefined, userName: string): string => (email || userName).trim().toLowerCase().replace(/[^a-z0-9@._+-]/g, '_').slice(0, 200);
const domainOf = (v: string | undefined): string | undefined => (v && v.includes('@') ? v.split('@').pop()!.toLowerCase() : undefined);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** People the organisation's directory has told us about (ROL-014, ROL-015). Only this class writes them; it keeps the in-memory directory and the role grants in step. */
export class People {
  private env: PeopleEnv;
  constructor(env: PeopleEnv) { this.env = env; }

  list(tenantId: string): PersonRecord[] { return this.env.store.listConfigByPrefix<PersonRecord>(tenantId, PERSON).map((r) => r.value); }
  get(tenantId: string, key: string): PersonRecord | null { return this.env.store.getConfig<PersonRecord>(tenantId, PERSON + key); }
  /** Finds by key, then by user name or email (a person known from one source is the same person in another). */
  find(tenantId: string, k: { userName?: string; email?: string }): PersonRecord | null {
    const lu = k.userName?.toLowerCase(); const le = k.email?.toLowerCase();
    return this.list(tenantId).find((p) => (lu !== undefined && (p.userName.toLowerCase() === lu || p.email?.toLowerCase() === lu)) || (le !== undefined && (p.email?.toLowerCase() === le || p.userName.toLowerCase() === le))) ?? null;
  }
  private put(p: PersonRecord): void { this.env.store.putConfig(p.tenantId, PERSON + p.key, p); }
  private toDirectory(p: PersonRecord): void {
    if (p.active) this.env.directory.set(p.id, { id: p.id, tenantId: p.tenantId, role: p.level, ...(p.email ? { email: p.email } : {}) });
    else this.env.directory.delete(p.id);
  }
  /** Loads everyone who is still active into the in-memory directory after a restart. */
  hydrate(): number {
    let n = 0;
    for (const r of this.env.store.listAllConfigByPrefix<PersonRecord>(PERSON)) if (r.value.active) { this.toDirectory(r.value); n++; }
    return n;
  }
  /** The sign-in hook's answer: who this principal id is, if the directory vouches for them and they have not left. */
  identify(id: string): { tenantId: string; email?: string; level: Level } | undefined {
    const i = id.indexOf(':'); if (i < 1) return undefined;
    const p = this.get(id.slice(0, i), id.slice(i + 1));
    return p && p.active && p.id === id ? { tenantId: p.tenantId, level: p.level, ...(p.email ? { email: p.email } : {}) } : undefined;
  }

  private groupsOf(p: PersonRecord): string[] { return [...new Set(Object.values(p.groupsBySource).flat())]; }

  /** Applies level and roles from groups. Gives what the table says; takes back only what a group gave and nobody gave by hand since (ROL-015). */
  private applyAccess(p: PersonRecord, s: IdentitySettings): string[] {
    const notes: string[] = [];
    const { level, roles } = evaluateGroups(s.groupMapping, this.groupsOf(p));
    if (level !== p.level) { notes.push(`Level ${p.level} to ${level}`); p.level = level; }
    const held = this.env.store.rolesFor(p.tenantId, p.id);
    const at = this.env.now().toISOString();
    const gave: RoleName[] = []; const took: RoleName[] = [];
    for (const r of roles) if (!held.includes(r)) { this.env.store.grant(p.tenantId, p.id, r); p.idpRoles.push({ role: r, at }); gave.push(r); }
    const audit = this.env.store.listAudit(p.tenantId);
    for (const e of [...p.idpRoles]) {
      if (roles.includes(e.role)) continue;
      const byHand = audit.some((a) => a.action === 'tenant.role-grant' && a.target === p.id && a.detail === `Given ${e.role}` && a.at >= e.at);
      if (!byHand) { this.env.store.revoke(p.tenantId, p.id, e.role); took.push(e.role); }
      p.idpRoles = p.idpRoles.filter((x) => x.role !== e.role);
    }
    if (gave.length) notes.push(`Roles given by group: ${gave.join(', ')}`);
    if (took.length) notes.push(`Roles removed because the group no longer applies: ${took.join(', ')}`);
    return notes;
  }

  /** Adds or updates one person from a source, or removes access when the source says they are inactive. Idempotent: the same input twice changes nothing (IDN-009). */
  upsert(tenantId: string, s: IdentitySettings, inc: Incoming, source: string): { person: PersonRecord | null; outcome: Outcome; leaver?: LeaverNote; reason?: string } {
    const email = inc.email?.trim().toLowerCase() || undefined;
    const existing = this.find(tenantId, { userName: inc.userName, ...(email ? { email } : {}) });
    if (!inc.active) {
      if (!existing || !existing.active) return { person: existing, outcome: 'unchanged' };
      const leaver = this.deactivate(existing, source);
      return { person: this.get(tenantId, existing.key), outcome: 'left', leaver };
    }
    const dom = domainOf(email) ?? domainOf(inc.userName);
    if (s.allowedEmailDomains.length && dom && !s.allowedEmailDomains.includes(dom)) return { person: existing, outcome: 'rejected', reason: `${email ?? inc.userName} is outside this organisation’s allowed email domains.` };
    const now = this.env.now().toISOString();
    const before = existing ? structuredCopy(existing) : null;
    const key = existing?.key ?? keyFor(email, inc.userName);
    const p: PersonRecord = existing ?? {
      id: `${tenantId}:${key}`, tenantId, key, userName: inc.userName, displayName: inc.displayName, groupsBySource: {}, sources: [],
      active: true, level: 'L1', idpRoles: [], createdAt: now, updatedAt: now,
    };
    const wasActive = existing?.active ?? false;
    p.userName = inc.userName; p.active = true; delete p.leftAt;
    if (email) p.email = email;
    if (inc.externalId) p.externalId = inc.externalId;
    p.displayName = inc.displayName;
    for (const k of ['title', 'manager', 'department'] as const) { const v = inc[k]; if (v !== undefined) { if (v) p[k] = v; else delete p[k]; } }
    if (inc.groups) p.groupsBySource[source] = [...new Set(inc.groups.map((g) => g.trim()).filter(Boolean))].sort();
    if (!p.sources.includes(source)) p.sources.push(source);
    const notes = this.applyAccess(p, s);
    const outcome: Outcome = !existing ? 'added' : !wasActive ? 'reactivated' : 'changed';
    const unchangedNow = before && wasActive && same({ ...before, updatedAt: '' }, { ...p, updatedAt: '' });
    if (unchangedNow) return { person: p, outcome: 'unchanged' };
    p.updatedAt = now;
    this.put(p); this.toDirectory(p);
    if (outcome !== 'changed' || notes.length) {
      this.env.audit(auditEvent(tenantId, `identity:${source}`, outcome === 'added' ? 'identity.joiner' : outcome === 'reactivated' ? 'identity.rejoiner' : 'identity.access-changed', p.id,
        `${outcome === 'added' ? 'First seen; viewer by default (L1, no roles)' : outcome === 'reactivated' ? 'Back in the directory' : 'Access changed'}${notes.length ? `. ${notes.join('. ')}` : ''}`, this.env.now()));
    }
    return { person: p, outcome };
  }

  /** Remembers when someone last signed in (shown to administrators; not part of the access decision). */
  markSignIn(p: PersonRecord): void { this.put({ ...p, lastSignInAt: this.env.now().toISOString() }); }

  /** Removes access at once: out of the directory, every named role taken away (except the one super administrator, who must be handed over by a person), audit kept (ROL-015). */
  deactivate(p: PersonRecord, source: string): LeaverNote {
    const roles = this.env.store.rolesFor(p.tenantId, p.id);
    const removedRoles: RoleName[] = [];
    for (const r of roles) if (r !== 'tenant-super-admin') { this.env.store.revoke(p.tenantId, p.id, r); removedRoles.push(r); }
    const now = this.env.now().toISOString();
    const next: PersonRecord = { ...p, active: false, level: 'L1', idpRoles: [], groupsBySource: {}, leftAt: now, updatedAt: now };
    this.put(next); this.toDirectory(next);
    const superAdminKept = roles.includes('tenant-super-admin');
    this.env.audit(auditEvent(p.tenantId, `identity:${source}`, 'identity.leaver', p.id,
      `Access removed (${source}). Roles removed: ${removedRoles.join(', ') || 'none'}.${superAdminKept ? ' Still recorded as super administrator: platform support must hand the role over.' : ''}`, this.env.now()));
    return { name: p.displayName, removedRoles, superAdminKept };
  }

  /** One email to tenant administrators per batch of leavers, not one per person (IDN-012). */
  announceLeavers(tenantId: string, source: string, leavers: LeaverNote[]): void {
    if (!leavers.length) return;
    const detail = leavers.map((l) => `${l.name}${l.removedRoles.length ? ` (roles removed: ${l.removedRoles.join(', ')})` : ''}${l.superAdminKept ? ' (WAS SUPER ADMINISTRATOR: hand the role over)' : ''}`).join('; ').slice(0, 900);
    this.env.audit(auditEvent(tenantId, `identity:${source}`, 'identity.leavers', `${leavers.length} ${leavers.length === 1 ? 'person' : 'people'}`, `Access removed for: ${detail}`, this.env.now()));
  }

  /** After a settings change: everyone still active is checked against the new group table. */
  reevaluate(tenantId: string, s: IdentitySettings): number {
    let n = 0;
    for (const p of this.list(tenantId).filter((x) => x.active)) {
      const notes = this.applyAccess(p, s);
      if (!notes.length) continue;
      p.updatedAt = this.env.now().toISOString(); this.put(p); this.toDirectory(p); n++;
      this.env.audit(auditEvent(tenantId, 'identity:settings', 'identity.access-changed', p.id, `Access changed. ${notes.join('. ')}`, this.env.now()));
    }
    return n;
  }
}

function structuredCopy<T>(v: T): T { return JSON.parse(JSON.stringify(v)) as T; }
