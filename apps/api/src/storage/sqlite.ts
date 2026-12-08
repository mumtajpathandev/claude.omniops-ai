import type { RoleName } from '@omniops/domain';
import { own, type Storage } from './types.ts';
import type { TenantRows } from './tables.ts';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Store } from '../store.ts';
import type { TargetOpener } from './router.ts';

/**
 * The SQLite store (apps/api/src/store.ts) behind the Storage interface: same code, same rows, no behaviour change
 * (ARC-025: the dev store stays for local runs and fast tests). One instance is one database file; a pooled target holds
 * many tenants in it and a dedicated target holds one (DEC-38, ARC-027).
 */
export class SqliteStorage implements Storage {
  readonly auditAppendOnly = false;
  readonly store: Store;
  constructor(pathOrStore: string | Store = ':memory:') { this.store = typeof pathOrStore === 'string' ? new Store(pathOrStore) : pathOrStore; }

  private own = own;
  async putType(t: string, x: Parameters<Store['putType']>[0]) { this.store.putType(this.own(t, x)); }
  async getType(t: string, id: string) { return this.store.getType(t, id); }
  async listTypes(t: string) { return this.store.listTypes(t); }
  async putRun(t: string, r: Parameters<Store['putRun']>[0]) { this.store.putRun(this.own(t, r)); }
  async listRuns(t: string, typeId: string) { return this.store.listRuns(t, typeId); }
  async putStale(t: string, s: Parameters<Store['putStale']>[0]) { this.store.putStale(this.own(t, s)); }
  async getStale(t: string, assetId: string) { return this.store.getStale(t, assetId); }
  async listStale(t: string) { return this.store.listStale(t); }
  async addAudit(t: string, e: Parameters<Store['addAudit']>[0]) { this.store.addAudit(this.own(t, e)); }
  async listAudit(t: string) { return this.store.listAudit(t); }
  async addNotification(t: string, n: Parameters<Store['addNotification']>[0]) { return this.store.addNotification(this.own(t, n)); }
  async updateNotification(t: string, n: Parameters<Store['updateNotification']>[0]) { this.store.updateNotification(this.own(t, n)); }
  async listNotifications(t: string, userId: string) { return this.store.listNotifications(t, userId); }
  async getNotification(t: string, id: string) { return this.store.getNotification(t, id); }
  async getPrefs(t: string, userId: string) { return this.store.getPrefs(t, userId); }
  async putPrefs(t: string, userId: string, p: Parameters<Store['putPrefs']>[2]) { this.store.putPrefs(t, userId, p); }
  async getScorecard(t: string) { return this.store.getScorecard(t); }
  async putScorecard(t: string, c: Parameters<Store['putScorecard']>[1]) { this.store.putScorecard(t, c); }
  async getMailConfig(t: string) { return this.store.getMailConfig(t); }
  async putMailConfig(t: string, c: Parameters<Store['putMailConfig']>[1]) { this.store.putMailConfig(t, c); }
  async listGrants(t: string) { return this.store.listGrants(t); }
  async rolesFor(t: string, userId: string) { return this.store.rolesFor(t, userId); }
  async grant(t: string, userId: string, role: RoleName) { this.store.grant(t, userId, role); }
  async revoke(t: string, userId: string, role: RoleName) { return this.store.revoke(t, userId, role); }
  async transferSuperAdmin(t: string, userId: string) { this.store.transferSuperAdmin(t, userId); }
  async putMcp(t: string, e: Parameters<Store['putMcp']>[0]) { this.store.putMcp(this.own(t, e)); }
  async getMcp(t: string, id: string) { return this.store.getMcp(t, id); }
  async listMcp(t: string) { return this.store.listMcp(t); }
  async getManaged(t: string, typeId: string, key: string) { return this.store.getManaged(t, typeId, key); }
  async listManaged(t: string, typeId: string) { return this.store.listManaged(t, typeId); }
  async putManaged(t: string, typeId: string, key: string, values: Record<string, string>) { this.store.putManaged(t, typeId, key, values); }
  async deleteManaged(t: string, typeId: string, key: string) { this.store.deleteManaged(t, typeId, key); }
  async putUpload(t: string, u: Parameters<Store['putUpload']>[0]) { this.store.putUpload(this.own(t, u)); }
  async getUpload(t: string, id: string) { return this.store.getUpload(t, id); }
  async listUploads(t: string) { return this.store.listUploads(t); }
  async deleteByIdPrefix(t: string, prefix: string) { return this.store.deleteByIdPrefix(prefix, t); }
  async getConfig(t: string, key: string): Promise<unknown> { return this.store.getConfig(t, key); }
  async putConfig(t: string, key: string, value: unknown) { this.store.putConfig(t, key, value); }
  async deleteConfig(t: string, key: string) { this.store.deleteConfig(t, key); }
  async listConfigByPrefix(t: string, prefix: string): Promise<{ key: string; value: unknown }[]> { return this.store.listConfigByPrefix(t, prefix); }
  async deleteTenant(t: string) { return this.store.deleteTenant(t); }
  async exportTenant(t: string): Promise<TenantRows> { return this.store.exportTenant(t); }
  async importTenant(t: string, rows: TenantRows) { this.store.importTenant(t, rows); }
  async close() { this.store.close(); }
}

/**
 * Opens the SQLite file a vault reference names: one file per dedicated tenant, or one shared file for a pooled target.
 * `resolve` turns vault:db/acme into a path (main.ts reads VAULT_DB_ACME); ':memory:' is a private in-memory database.
 */
export function sqliteOpener(resolve: (ref: string) => string | undefined): TargetOpener {
  return async (ref) => {
    const path = resolve(ref);
    if (!path) throw new Error(`the reference ${ref} is not set up on this server`);
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    return new SqliteStorage(path);
  };
}
