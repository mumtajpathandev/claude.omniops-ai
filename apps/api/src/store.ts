import { DatabaseSync } from 'node:sqlite';
import type { AuditEvent, StaleRecord } from '@omniops/domain';
import type { TypeDefinition } from '@omniops/catalog';
import type { RunRecord } from '@omniops/collector';
import type { Notification } from '@omniops/notify';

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
  /** Removes only rows whose id starts with `prefix`. Used to unload sample data without touching real data. */
  deleteByIdPrefix(prefix: string): number {
    const like = `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
    let n = 0;
    for (const [table, col] of [['types', 'id'], ['runs', 'run_id'], ['stale', 'asset_id'], ['audit', 'id']] as const) {
      n += Number(this.db.prepare(`DELETE FROM ${table} WHERE ${col} LIKE ? ESCAPE '\\'`).run(like).changes);
    }
    return n;
  }
  close(): void { this.db.close(); }
}
