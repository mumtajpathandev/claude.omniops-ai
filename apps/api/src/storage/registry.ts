import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

/**
 * The platform-level tenant registry (ARC-013, DEC-38): which database holds each tenant's data. It is its own small store,
 * separate from every tenant's data. The PostgreSQL version is the tenant_registry table in
 * db/migrations/0003_control_plane.sql (PostgresTenantRegistry in postgres.ts).
 */
/** The reference of the shared (pooled) database. It resolves to DATABASE_URL (PostgreSQL) or OMNIOPS_DB (SQLite) (storage/select.ts). */
export const POOLED_TARGET = 'vault:db/pooled';
export type Tier = 'pooled' | 'dedicated' | 'own-cloud';
export type TenantStatus = 'active' | 'suspended' | 'offboarding';
export interface TenantEntry {
  tenantId: string;
  displayName?: string;
  tier: Tier;
  /** A vault reference such as vault:db/acme. Never a connection string: the server resolves the reference from its secret store. */
  databaseTarget: string;
  region: string;
  /** The value stored in every tenant_id column and set as app.tenant_id. Today it is the tenant id; the field exists so a rename or merge has a place. */
  partitionKey: string;
  status: TenantStatus;
  statusReason?: string;
  /** Reference to this tenant's encryption key in the key service (ARC-019). Cleared when the key's erasure is requested (ARC-020). */
  encryptionKeyRef: string | null;
  /** While a move is being copied: the destination. Nobody reads or writes the tenant meanwhile. */
  moveStage?: 'copying';
  moveTarget?: string;
  /** After a move, the database it left. The data stays there until someone confirms the move (confirmMove). */
  previousTarget?: string;
  keyEraseRequestedAt?: string;
  erasedAt?: string;
}
export interface PlatformAuditEntry { id: string; at: string; tenantId: string; actor: string; action: string; detail: Record<string, unknown> }

export interface TenantRegistry {
  get(tenantId: string): Promise<TenantEntry | null>;
  list(): Promise<TenantEntry[]>;
  /** Inserts or replaces. Callers validate first (validateEntry). */
  put(e: TenantEntry): Promise<void>;
  audit(e: Omit<PlatformAuditEntry, 'id' | 'at'>, at: Date): Promise<void>;
  listAudit(tenantId?: string): Promise<PlatformAuditEntry[]>;
}

const REF = /^vault:[A-Za-z0-9_./-]+$/;
const KEY_REF = /^(vault|kms):[A-Za-z0-9_./-]+$/;
export const TIERS: Tier[] = ['pooled', 'dedicated', 'own-cloud'];
export const STATUSES: TenantStatus[] = ['active', 'suspended', 'offboarding'];

/** A plain reason when the entry is not acceptable, otherwise null. */
export function validateEntry(e: TenantEntry): string | null {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(e.tenantId)) return 'The tenant id must be 1 to 63 letters, digits, dots, dashes or underscores, starting with a letter or digit.';
  if (!TIERS.includes(e.tier)) return `The tier must be one of ${TIERS.join(', ')}.`;
  if (!STATUSES.includes(e.status)) return `The status must be one of ${STATUSES.join(', ')}.`;
  for (const [what, ref] of [['database target', e.databaseTarget], ['move target', e.moveTarget], ['previous target', e.previousTarget]] as const) {
    if (ref === undefined) continue;
    if (/:\/\/|@|password|passwd|pwd=/i.test(ref)) return `The ${what} looks like a connection string. Store it in the vault and give a reference such as vault:db/acme.`;
    if (!REF.test(ref)) return `The ${what} must be a vault reference such as vault:db/acme.`;
  }
  if (!e.region.trim()) return 'The region is required.';
  if (e.partitionKey !== e.tenantId) return 'The partition key must equal the tenant id.';
  if (e.encryptionKeyRef !== null && !KEY_REF.test(e.encryptionKeyRef)) return 'The encryption key must be a reference such as kms:keys/acme or vault:keys/acme, or empty once erased.';
  return null;
}

function entryAudit(e: Omit<PlatformAuditEntry, 'id' | 'at'>, at: Date): PlatformAuditEntry { return { ...e, id: randomUUID(), at: at.toISOString() }; }

/** For tests and single-process runs. */
export class InMemoryTenantRegistry implements TenantRegistry {
  private entries = new Map<string, TenantEntry>();
  private log: PlatformAuditEntry[] = [];
  async get(id: string) { const e = this.entries.get(id); return e ? { ...e } : null; }
  async list() { return [...this.entries.values()].sort((a, b) => a.tenantId.localeCompare(b.tenantId)).map((e) => ({ ...e })); }
  async put(e: TenantEntry) { this.entries.set(e.tenantId, { ...e }); }
  async audit(e: Omit<PlatformAuditEntry, 'id' | 'at'>, at: Date) { this.log.push(entryAudit(e, at)); }
  async listAudit(tenantId?: string) { return this.log.filter((a) => tenantId === undefined || a.tenantId === tenantId); }
}

/** A registry kept in its own SQLite file (local runs). */
export class SqliteTenantRegistry implements TenantRegistry {
  private db: DatabaseSync;
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tenant_registry (tenant_id TEXT PRIMARY KEY, json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS platform_audit (id TEXT PRIMARY KEY, at TEXT NOT NULL, tenant_id TEXT NOT NULL, json TEXT NOT NULL);
    `);
  }
  async get(id: string) { const r = this.db.prepare('SELECT json FROM tenant_registry WHERE tenant_id = ?').get(id); return r ? (JSON.parse(r.json) as TenantEntry) : null; }
  async list() { return this.db.prepare('SELECT json FROM tenant_registry ORDER BY tenant_id').all().map((r) => JSON.parse(r.json) as TenantEntry); }
  async put(e: TenantEntry) { this.db.prepare('INSERT OR REPLACE INTO tenant_registry (tenant_id, json) VALUES (?, ?)').run(e.tenantId, JSON.stringify(e)); }
  async audit(e: Omit<PlatformAuditEntry, 'id' | 'at'>, at: Date) {
    const a = entryAudit(e, at);
    this.db.prepare('INSERT INTO platform_audit (id, at, tenant_id, json) VALUES (?, ?, ?, ?)').run(a.id, a.at, a.tenantId, JSON.stringify(a));
  }
  async listAudit(tenantId?: string) {
    const rows = tenantId === undefined ? this.db.prepare('SELECT json FROM platform_audit ORDER BY at, id').all() : this.db.prepare('SELECT json FROM platform_audit WHERE tenant_id = ? ORDER BY at, id').all(tenantId);
    return rows.map((r) => JSON.parse(r.json) as PlatformAuditEntry);
  }
  close(): void { this.db.close(); }
}
