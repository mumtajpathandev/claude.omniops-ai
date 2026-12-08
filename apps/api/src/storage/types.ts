import type { AuditEvent, RoleName, StaleRecord } from '@omniops/domain';
import type { TypeDefinition } from '@omniops/catalog';
import type { RunRecord } from '@omniops/collector';
import type { Notification, Prefs, ExecutiveFacts } from '@omniops/notify';
import type { McpEntry } from '@omniops/mcp';
import type { UploadRecord } from '../store.ts';
import type { TenantRows } from './tables.ts';

/**
 * Everything the API keeps for ONE tenant, as the handlers see it (DEC-38, ARC-025, ARC-027).
 * There is no tenant id in any signature: a TenantStorage is bound to one tenant by StorageRouter.forTenant, so a handler
 * cannot name another tenant's data. Every method is asynchronous because a PostgreSQL implementation waits for the network;
 * the SQLite implementation answers at once. Same behaviour as apps/api/src/store.ts, method for method.
 */
export interface TenantStorage {
  putType(t: TypeDefinition): Promise<void>;
  getType(id: string): Promise<TypeDefinition | null>;
  listTypes(): Promise<TypeDefinition[]>;
  putRun(r: RunRecord): Promise<void>;
  listRuns(typeId: string): Promise<RunRecord[]>;
  putStale(s: StaleRecord): Promise<void>;
  getStale(assetId: string): Promise<StaleRecord | null>;
  listStale(): Promise<StaleRecord[]>;
  addAudit(e: AuditEvent): Promise<void>;
  listAudit(): Promise<AuditEvent[]>;
  /** Returns false when this notification already exists, so a replayed event never sends twice. */
  addNotification(n: Notification): Promise<boolean>;
  updateNotification(n: Notification): Promise<void>;
  listNotifications(userId: string): Promise<Notification[]>;
  getNotification(id: string): Promise<Notification | null>;
  getPrefs(userId: string): Promise<Prefs | null>;
  putPrefs(userId: string, p: Prefs): Promise<void>;
  getScorecard(): Promise<Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'> | null>;
  putScorecard(c: Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'>): Promise<void>;
  getMailConfig(): Promise<import('@omniops/notify').MailConfig | null>;
  putMailConfig(c: import('@omniops/notify').MailConfig): Promise<void>;
  listGrants(): Promise<{ userId: string; role: RoleName }[]>;
  rolesFor(userId: string): Promise<RoleName[]>;
  grant(userId: string, role: RoleName): Promise<void>;
  revoke(userId: string, role: RoleName): Promise<boolean>;
  /** One transaction: there is never zero or two super administrators. */
  transferSuperAdmin(userId: string): Promise<void>;
  putMcp(e: McpEntry): Promise<void>;
  getMcp(id: string): Promise<McpEntry | null>;
  listMcp(): Promise<McpEntry[]>;
  getManaged(typeId: string, key: string): Promise<Record<string, string> | null>;
  listManaged(typeId: string): Promise<{ key: string; values: Record<string, string> }[]>;
  putManaged(typeId: string, key: string, values: Record<string, string>): Promise<void>;
  deleteManaged(typeId: string, key: string): Promise<void>;
  putUpload(u: UploadRecord): Promise<void>;
  getUpload(id: string): Promise<UploadRecord | null>;
  listUploads(): Promise<UploadRecord[]>;
  /** Removes only this tenant's rows whose id starts with `prefix` (unloads sample data). Audit rows are included only where audit may be purged (auditAppendOnly). */
  deleteByIdPrefix(prefix: string): Promise<number>;
  getConfig<T>(key: string): Promise<T | null>;
  putConfig(key: string, value: unknown): Promise<void>;
  deleteConfig(key: string): Promise<void>;
  listConfigByPrefix<T>(prefix: string): Promise<{ key: string; value: T }[]>;
  /** Removes this tenant's rows from every table the application may delete from. Complete erasure of a pooled PostgreSQL tenant is the offboarding procedure (db/migrations/0004). */
  deleteTenant(): Promise<number>;
}

/** The same operations with the tenant id first. This is what a database implementation provides; the router binds the id. */
export type ForTenant<T> = { [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (tenantId: string, ...a: A) => R : never };

/** A database that holds the data of one or more tenants (a "database target"). Not handed to handlers; only the router holds it. */
export interface Storage extends ForTenant<TenantStorage> {
  /** True where audit rows can never be changed or removed by the application (PostgreSQL, SEC-006). */
  readonly auditAppendOnly: boolean;
  /** Every row of a tenant, for a move between databases (ARC-018). */
  exportTenant(tenantId: string): Promise<TenantRows>;
  /** Writes exported rows. Rows already there with the same key are replaced. */
  importTenant(tenantId: string, rows: TenantRows): Promise<void>;
  close(): Promise<void>;
}

/** Every TenantStorage method name, checked at compile time against the interface so none can be forgotten. */
export const TENANT_METHODS = Object.keys({
  putType: 0, getType: 0, listTypes: 0, putRun: 0, listRuns: 0, putStale: 0, getStale: 0, listStale: 0, addAudit: 0, listAudit: 0,
  addNotification: 0, updateNotification: 0, listNotifications: 0, getNotification: 0, getPrefs: 0, putPrefs: 0, getScorecard: 0,
  putScorecard: 0, getMailConfig: 0, putMailConfig: 0, listGrants: 0, rolesFor: 0, grant: 0, revoke: 0, transferSuperAdmin: 0,
  putMcp: 0, getMcp: 0, listMcp: 0, getManaged: 0, listManaged: 0, putManaged: 0, deleteManaged: 0, putUpload: 0, getUpload: 0,
  listUploads: 0, deleteByIdPrefix: 0, getConfig: 0, putConfig: 0, deleteConfig: 0, listConfigByPrefix: 0, deleteTenant: 0,
} satisfies Record<keyof TenantStorage, 0>) as (keyof TenantStorage)[];

/** A record that names a tenant must name the one it is written for (ARC-007): a mix-up is refused, never stored. */
export function own<T extends { tenantId: string }>(tenantId: string, r: T): T {
  if (r.tenantId !== tenantId) throw new Error(`Refused: a record of tenant ${r.tenantId} cannot be written for tenant ${tenantId}.`);
  return r;
}
