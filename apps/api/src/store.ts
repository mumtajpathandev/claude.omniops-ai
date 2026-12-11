import { DatabaseSync } from 'node:sqlite';
import type { AuditEvent, RoleName, StaleRecord } from '@omniops/domain';
import type { BulkOptions, BulkPlan, TypeDefinition } from '@omniops/catalog';
import type { RunRecord } from '@omniops/collector';
import type { MailConfig, Notification, Prefs, ExecutiveFacts } from '@omniops/notify';
import type { McpEntry } from '@omniops/mcp';
import { TENANT_TABLES, type TenantRows } from './storage/tables.ts';

/** A bulk upload and where it is in review (MASTER-PRD DAT-034, DAT-035, Appendix K). */
export interface UploadRecord {
  id: string; tenantId: string; typeId: string; typeName: string; fileName: string; fileHash: string;
  submittedBy: string; submittedAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'undone' | 'refused';
  options: BulkOptions; table: string[][]; plan: BulkPlan; planHash: string;
  decidedBy?: string; decidedAt?: string; reason?: string;
  /** What approval wrote, per asset, so the batch can be undone. before is null when the asset was created. */
  applied?: { key: string; before: Record<string, string> | null; after: Record<string, string> }[];
  /** The file exactly as it arrived (base64), kept as evidence with its hash (DAT-035). */
  fileBase64: string;
  /** Every step of the run, in order, with times (DAT-035, JOB-020 style). Never edited, only appended. */
  log: { at: string; level: 'info' | 'warning' | 'error'; step: string; message: string }[];
  /** Assets an undo left alone because they changed again after the upload. */
  skipped?: string[];
}

/**
 * Tenant-scoped persistence. Every method takes the tenant id and every query filters on it,
 * so a handler cannot read or write another tenant's rows by mistake (ARC-007).
 * The PostgreSQL version of this schema, with row-level security, is db/migrations/0001_init.sql.
 */
export class Store {
  private db: DatabaseSync;
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS types (tenant_id TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
      CREATE TABLE IF NOT EXISTS runs (tenant_id TEXT NOT NULL, run_id TEXT NOT NULL, type_id TEXT NOT NULL, started_at INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, run_id));
      CREATE TABLE IF NOT EXISTS stale (tenant_id TEXT NOT NULL, asset_id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, asset_id));
      CREATE TABLE IF NOT EXISTS notifications (tenant_id TEXT NOT NULL, id TEXT NOT NULL, to_user TEXT NOT NULL, created_at TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
      CREATE TABLE IF NOT EXISTS tenant_config (tenant_id TEXT NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, key));
      CREATE TABLE IF NOT EXISTS role_grants (tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (tenant_id, user_id, role));
      CREATE TABLE IF NOT EXISTS mcp (tenant_id TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
      CREATE TABLE IF NOT EXISTS uploads (tenant_id TEXT NOT NULL, id TEXT NOT NULL, submitted_at TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
      CREATE TABLE IF NOT EXISTS managed (tenant_id TEXT NOT NULL, type_id TEXT NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, type_id, key));
      CREATE TABLE IF NOT EXISTS audit (tenant_id TEXT NOT NULL, id TEXT NOT NULL, at TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tenant_id, id));
    `);
  }
  putType(t: TypeDefinition): void {
    this.db.prepare('INSERT OR REPLACE INTO types (tenant_id, id, json) VALUES (?, ?, ?)').run(t.tenantId, t.id, JSON.stringify(t));
  }
  getType(tenantId: string, id: string): TypeDefinition | null {
    const r = this.db.prepare('SELECT json FROM types WHERE tenant_id = ? AND id = ?').get(tenantId, id);
    return r ? (JSON.parse(r.json) as TypeDefinition) : null;
  }
  listTypes(tenantId: string): TypeDefinition[] {
    return this.db.prepare('SELECT json FROM types WHERE tenant_id = ? ORDER BY id').all(tenantId).map((r) => JSON.parse(r.json) as TypeDefinition);
  }
  putRun(r: RunRecord): void {
    this.db.prepare('INSERT OR REPLACE INTO runs (tenant_id, run_id, type_id, started_at, json) VALUES (?, ?, ?, ?, ?)').run(r.tenantId, r.runId, r.typeId, r.startedAt, JSON.stringify(r));
  }
  listRuns(tenantId: string, typeId: string): RunRecord[] {
    return this.db.prepare('SELECT json FROM runs WHERE tenant_id = ? AND type_id = ? ORDER BY started_at DESC').all(tenantId, typeId).map((r) => JSON.parse(r.json) as RunRecord);
  }
  putStale(s: StaleRecord): void {
    this.db.prepare('INSERT OR REPLACE INTO stale (tenant_id, asset_id, json) VALUES (?, ?, ?)').run(s.tenantId, s.assetId, JSON.stringify(s));
  }
  getStale(tenantId: string, assetId: string): StaleRecord | null {
    const r = this.db.prepare('SELECT json FROM stale WHERE tenant_id = ? AND asset_id = ?').get(tenantId, assetId);
    return r ? (JSON.parse(r.json) as StaleRecord) : null;
  }
  listStale(tenantId: string): StaleRecord[] {
    return this.db.prepare('SELECT json FROM stale WHERE tenant_id = ? ORDER BY asset_id').all(tenantId).map((r) => JSON.parse(r.json) as StaleRecord);
  }
  addAudit(e: AuditEvent): void {
    this.db.prepare('INSERT INTO audit (tenant_id, id, at, json) VALUES (?, ?, ?, ?)').run(e.tenantId, e.id, e.at, JSON.stringify(e));
  }
  listAudit(tenantId: string): AuditEvent[] {
    return this.db.prepare('SELECT json FROM audit WHERE tenant_id = ? ORDER BY at DESC, id').all(tenantId).map((r) => JSON.parse(r.json) as AuditEvent);
  }
  /** Returns false when this notification already exists, so a replayed event never sends twice. */
  addNotification(n: Notification): boolean {
    return Number(this.db.prepare('INSERT OR IGNORE INTO notifications (tenant_id, id, to_user, created_at, json) VALUES (?, ?, ?, ?, ?)').run(n.tenantId, n.id, n.to, n.createdAt, JSON.stringify(n)).changes) === 1;
  }
  updateNotification(n: Notification): void {
    this.db.prepare('UPDATE notifications SET json = ? WHERE tenant_id = ? AND id = ?').run(JSON.stringify(n), n.tenantId, n.id);
  }
  listNotifications(tenantId: string, userId: string): Notification[] {
    return this.db.prepare('SELECT json FROM notifications WHERE tenant_id = ? AND to_user = ? ORDER BY created_at DESC, id').all(tenantId, userId).map((r) => JSON.parse(r.json) as Notification);
  }
  getPrefs(tenantId: string, userId: string): Prefs | null {
    const r = this.db.prepare('SELECT json FROM tenant_config WHERE tenant_id = ? AND key = ?').get(tenantId, `prefs:${userId}`);
    return r ? (JSON.parse(r.json) as Prefs) : null;
  }
  putPrefs(tenantId: string, userId: string, p: Prefs): void {
    this.db.prepare('INSERT OR REPLACE INTO tenant_config (tenant_id, key, json) VALUES (?, ?, ?)').run(tenantId, `prefs:${userId}`, JSON.stringify(p));
  }
  getNotification(tenantId: string, id: string): Notification | null {
    const r = this.db.prepare('SELECT json FROM notifications WHERE tenant_id = ? AND id = ?').get(tenantId, id);
    return r ? (JSON.parse(r.json) as Notification) : null;
  }
  /** The tenant-wide scorecard figures the executive digest reports: spend, saving, tier compliance, overdue work (DIG-002). */
  getScorecard(tenantId: string): Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'> | null {
    const r = this.db.prepare("SELECT json FROM tenant_config WHERE tenant_id = ? AND key = 'scorecard'").get(tenantId);
    return r ? (JSON.parse(r.json) as Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'>) : null;
  }
  putScorecard(tenantId: string, c: Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'>): void {
    this.db.prepare("INSERT OR REPLACE INTO tenant_config (tenant_id, key, json) VALUES (?, 'scorecard', ?)").run(tenantId, JSON.stringify(c));
  }
  getMailConfig(tenantId: string): MailConfig | null {
    const r = this.db.prepare("SELECT json FROM tenant_config WHERE tenant_id = ? AND key = 'mail'").get(tenantId);
    return r ? (JSON.parse(r.json) as MailConfig) : null;
  }
  putMailConfig(tenantId: string, c: MailConfig): void {
    this.db.prepare("INSERT OR REPLACE INTO tenant_config (tenant_id, key, json) VALUES (?, 'mail', ?)").run(tenantId, JSON.stringify(c));
  }
  /** Roles people hold in a tenant. A person can hold any number (ROL-012). The super administrator role is held by exactly one person (ROL-010). */
  listGrants(tenantId: string): { userId: string; role: RoleName }[] {
    return this.db.prepare('SELECT user_id, role FROM role_grants WHERE tenant_id = ? ORDER BY role, user_id').all(tenantId)
      .map((r) => ({ userId: r.user_id as string, role: r.role as RoleName }));
  }
  rolesFor(tenantId: string, userId: string): RoleName[] {
    return this.db.prepare('SELECT role FROM role_grants WHERE tenant_id = ? AND user_id = ? ORDER BY role').all(tenantId, userId).map((r) => r.role as RoleName);
  }
  grant(tenantId: string, userId: string, role: RoleName): void {
    this.db.prepare('INSERT OR IGNORE INTO role_grants (tenant_id, user_id, role) VALUES (?, ?, ?)').run(tenantId, userId, role);
  }
  revoke(tenantId: string, userId: string, role: RoleName): boolean {
    return Number(this.db.prepare('DELETE FROM role_grants WHERE tenant_id = ? AND user_id = ? AND role = ?').run(tenantId, userId, role).changes) === 1;
  }
  /** Gives the super administrator role to one person and leaves the previous holder an ordinary tenant administrator. One transaction, so there is never zero or two. */
  transferSuperAdmin(tenantId: string, userId: string): void {
    this.db.exec('BEGIN');
    this.db.prepare("UPDATE role_grants SET role = 'tenant-admin' WHERE tenant_id = ? AND role = 'tenant-super-admin'").run(tenantId);
    this.db.prepare("DELETE FROM role_grants WHERE tenant_id = ? AND user_id = ? AND role = 'tenant-admin'").run(tenantId, userId);
    this.db.prepare("INSERT INTO role_grants (tenant_id, user_id, role) VALUES (?, ?, 'tenant-super-admin')").run(tenantId, userId);
    this.db.exec('COMMIT');
  }
  putMcp(e: McpEntry): void {
    this.db.prepare('INSERT OR REPLACE INTO mcp (tenant_id, id, json) VALUES (?, ?, ?)').run(e.tenantId, e.id, JSON.stringify(e));
  }
  getMcp(tenantId: string, id: string): McpEntry | null {
    const r = this.db.prepare('SELECT json FROM mcp WHERE tenant_id = ? AND id = ?').get(tenantId, id);
    return r ? (JSON.parse(r.json) as McpEntry) : null;
  }
  listMcp(tenantId: string): McpEntry[] {
    return this.db.prepare('SELECT json FROM mcp WHERE tenant_id = ? ORDER BY id').all(tenantId).map((r) => JSON.parse(r.json) as McpEntry);
  }
  /** Values of managed fields that people own (set by approved bulk uploads), by asset key (DAT-030). */
  /** Values people own for an asset (managed fields), by field id. Written only by an approved bulk upload (DAT-030, DAT-034). */
  getManaged(tenantId: string, typeId: string, key: string): Record<string, string> | null {
    const r = this.db.prepare('SELECT json FROM managed WHERE tenant_id = ? AND type_id = ? AND key = ?').get(tenantId, typeId, key);
    return r ? (JSON.parse(r.json) as Record<string, string>) : null;
  }
  listManaged(tenantId: string, typeId: string): { key: string; values: Record<string, string> }[] {
    return this.db.prepare('SELECT key, json FROM managed WHERE tenant_id = ? AND type_id = ? ORDER BY key').all(tenantId, typeId)
      .map((r) => ({ key: r.key as string, values: JSON.parse(r.json) as Record<string, string> }));
  }
  putManaged(tenantId: string, typeId: string, key: string, values: Record<string, string>): void {
    this.db.prepare('INSERT OR REPLACE INTO managed (tenant_id, type_id, key, json) VALUES (?, ?, ?, ?)').run(tenantId, typeId, key, JSON.stringify(values));
  }
  deleteManaged(tenantId: string, typeId: string, key: string): void {
    this.db.prepare('DELETE FROM managed WHERE tenant_id = ? AND type_id = ? AND key = ?').run(tenantId, typeId, key);
  }
  putUpload(u: UploadRecord): void {
    this.db.prepare('INSERT OR REPLACE INTO uploads (tenant_id, id, submitted_at, json) VALUES (?, ?, ?, ?)').run(u.tenantId, u.id, u.submittedAt, JSON.stringify(u));
  }
  getUpload(tenantId: string, id: string): UploadRecord | null {
    const r = this.db.prepare('SELECT json FROM uploads WHERE tenant_id = ? AND id = ?').get(tenantId, id);
    return r ? (JSON.parse(r.json) as UploadRecord) : null;
  }
  listUploads(tenantId: string): UploadRecord[] {
    return this.db.prepare('SELECT json FROM uploads WHERE tenant_id = ? ORDER BY submitted_at DESC, id').all(tenantId).map((r) => JSON.parse(r.json) as UploadRecord);
  }
  /** Removes only rows whose id starts with `prefix`. Used to unload sample data without touching real data. */
  deleteByIdPrefix(prefix: string, tenantId?: string): number {
    const like = `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
    let n = 0;
    for (const [table, col] of [['types', 'id'], ['runs', 'run_id'], ['stale', 'asset_id'], ['audit', 'id'], ['mcp', 'id'], ['uploads', 'id']] as const) {
      n += Number(tenantId === undefined
        ? this.db.prepare(`DELETE FROM ${table} WHERE ${col} LIKE ? ESCAPE '\\'`).run(like).changes
        : this.db.prepare(`DELETE FROM ${table} WHERE ${col} LIKE ? ESCAPE '\\' AND tenant_id = ?`).run(like, tenantId).changes);
    }
    return n;
  }
  /** A small JSON setting kept for one tenant, such as the people of a sample tenant. */
  getConfig<T>(tenantId: string, key: string): T | null {
    const r = this.db.prepare('SELECT json FROM tenant_config WHERE tenant_id = ? AND key = ?').get(tenantId, key);
    return r ? (JSON.parse(r.json) as T) : null;
  }
  putConfig(tenantId: string, key: string, value: unknown): void {
    this.db.prepare('INSERT OR REPLACE INTO tenant_config (tenant_id, key, json) VALUES (?, ?, ?)').run(tenantId, key, JSON.stringify(value));
  }
  /** Tenants that have a setting with this key. */
  tenantsWithConfig(key: string): string[] {
    return this.db.prepare('SELECT tenant_id FROM tenant_config WHERE key = ? ORDER BY tenant_id').all(key).map((r) => r.tenant_id as string);
  }
  deleteConfig(tenantId: string, key: string): void {
    this.db.prepare('DELETE FROM tenant_config WHERE tenant_id = ? AND key = ?').run(tenantId, key);
  }
  /** Settings of one tenant whose key starts with a prefix (identity: directory people, sync runs). */
  listConfigByPrefix<T>(tenantId: string, prefix: string): { key: string; value: T }[] {
    const like = `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
    return this.db.prepare("SELECT key, json FROM tenant_config WHERE tenant_id = ? AND key LIKE ? ESCAPE '\\' ORDER BY key").all(tenantId, like)
      .map((r) => ({ key: r.key as string, value: JSON.parse(r.json) as T }));
  }
  /** The same across all tenants. Only for lookups that must find the tenant first (sign-in by email domain, SCIM token, login state). */
  listAllConfigByPrefix<T>(prefix: string): { tenantId: string; key: string; value: T }[] {
    const like = `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
    return this.db.prepare("SELECT tenant_id, key, json FROM tenant_config WHERE key LIKE ? ESCAPE '\\' ORDER BY tenant_id, key").all(like)
      .map((r) => ({ tenantId: r.tenant_id as string, key: r.key as string, value: JSON.parse(r.json) as T }));
  }
  /** Removes every row of one tenant from every table. Used only to unload a sample tenant (SMP-006). */
  deleteTenant(tenantId: string): number {
    let n = 0;
    for (const table of ['types', 'runs', 'stale', 'notifications', 'tenant_config', 'role_grants', 'mcp', 'uploads', 'managed', 'audit']) {
      n += Number(this.db.prepare(`DELETE FROM ${table} WHERE tenant_id = ?`).run(tenantId).changes);
    }
    return n;
  }
  /** Every row of one tenant, table by table (storage/tables.ts). Used to move a tenant to another database. */
  exportTenant(tenantId: string): TenantRows {
    const out: TenantRows = {};
    for (const t of TENANT_TABLES) {
      out[t.name] = this.db.prepare(`SELECT ${t.columns.join(', ')} FROM ${t.name} WHERE tenant_id = ? ORDER BY ${t.key.join(', ')}`).all(tenantId) as TenantRows[string];
    }
    return out;
  }
  /** Writes rows exported by exportTenant (from this or another database) in one transaction. */
  importTenant(tenantId: string, rows: TenantRows): void {
    this.db.exec('BEGIN');
    try {
      for (const t of TENANT_TABLES) {
        const stmt = this.db.prepare(`INSERT OR REPLACE INTO ${t.name} (tenant_id, ${t.columns.join(', ')}) VALUES (?, ${t.columns.map(() => '?').join(', ')})`);
        for (const r of rows[t.name] ?? []) stmt.run(tenantId, ...t.columns.map((c) => r[c]));
      }
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  /** Every tenant id that has at least one row in any table. Used once at startup to register the tenants of an existing SQLite file. */
  tenantIds(): string[] {
    const ids = new Set<string>();
    for (const t of TENANT_TABLES) for (const r of this.db.prepare(`SELECT DISTINCT tenant_id FROM ${t.name}`).all()) ids.add(r.tenant_id as string);
    return [...ids].sort();
  }
  close(): void { this.db.close(); }
}
