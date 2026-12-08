import { randomUUID } from 'node:crypto';
import type { RoleName } from '@omniops/domain';
import type { TypeDefinition } from '@omniops/catalog';
import type { RunRecord } from '@omniops/collector';
import type { StaleRecord, AuditEvent } from '@omniops/domain';
import type { Notification, Prefs, MailConfig, ExecutiveFacts } from '@omniops/notify';
import type { McpEntry } from '@omniops/mcp';
import type { UploadRecord } from '../store.ts';
import { own, type Storage } from './types.ts';
import { TENANT_TABLES, type Row, type TableSpec, type TenantRows } from './tables.ts';
import type { PlatformAuditEntry, TenantEntry, TenantRegistry } from './registry.ts';

/*
 * PostgreSQL implementation of Storage (DEC-38, DEC-36, ARC-016, ARC-017, ARC-025).
 * STATUS: NOT RUN against a PostgreSQL server by this repository's own test run: it is unit-tested with a fake client that
 * records SQL (apps/api/test/storage-postgres.test.ts) and is meant to run against PostgreSQL 16 in CI through the same
 * contract suite as SQLite (apps/api/test/storage-contract.ts, workflow job postgres-adapter).
 * It needs no npm package: the caller injects any object with query(text, params), such as a `pg` Pool.
 */

export interface SqlResult { rows: any[]; rowCount?: number | null }
export interface SqlConnection { query(text: string, params?: unknown[]): Promise<SqlResult> }
/**
 * What the adapter needs from a database driver. A `pg` Pool satisfies it as it is. If `connect` exists the adapter checks a
 * connection out for each transaction and releases it. Without `connect` the object must be ONE connection, and the adapter
 * then runs one transaction at a time on it.
 */
export interface SqlClient extends SqlConnection { connect?(): Promise<SqlConnection & { release(): void }> }

interface Tx { rows(text: string, params?: unknown[]): Promise<any[]>; count(text: string, params?: unknown[]): Promise<number> }
const js = (v: unknown): string => JSON.stringify(v);
const parse = <T>(rows: any[]): T[] => rows.map((r) => JSON.parse(r.json as string) as T);
const first = <T>(rows: any[]): T | null => (rows[0] ? (JSON.parse(rows[0].json as string) as T) : null);
const likeOf = (prefix: string): string => `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
const C = 'COLLATE "C"'; // byte order, as SQLite sorts, whatever the database's locale

export class PostgresStorage implements Storage {
  readonly auditAppendOnly = true;
  private readonly client: SqlClient;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(client: SqlClient) { this.client = client; }

  /**
   * Every statement runs here: BEGIN, then set_config('app.tenant_id', id, true) (the transaction-local form of SET LOCAL),
   * then the work, then COMMIT. Row-level security reads that setting, so a statement outside this function would see
   * no rows at all (ARC-016, ARC-017). The tenant id also appears in every WHERE clause, as a second guard.
   */
  private async tx<T>(tenantId: string, work: (q: Tx) => Promise<T>): Promise<T> {
    if (!tenantId) throw new Error('A tenant id is required to reach the database.');
    const conn = this.client.connect ? await this.client.connect() : null;
    const run: SqlConnection = conn ?? this.client;
    const q: Tx = {
      rows: async (text, params) => (await run.query(text, params)).rows,
      count: async (text, params) => (await run.query(text, params)).rowCount ?? 0,
    };
    const exec = async (): Promise<T> => {
      await run.query('BEGIN');
      try {
        await run.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        const out = await work(q);
        await run.query('COMMIT');
        return out;
      } catch (e) {
        await run.query('ROLLBACK').catch(() => undefined);
        throw e;
      } finally { conn?.release(); }
    };
    if (conn) return exec();
    const next = this.chain.then(exec, exec); // one connection: one transaction at a time
    this.chain = next.catch(() => undefined);
    return next;
  }

  async putType(t: string, x: TypeDefinition) { own(t, x); await this.tx(t, (q) => q.count('INSERT INTO types (tenant_id, id, json) VALUES ($1, $2, $3::jsonb) ON CONFLICT (tenant_id, id) DO UPDATE SET json = EXCLUDED.json', [t, x.id, js(x)])); }
  async getType(t: string, id: string) { return this.tx(t, async (q) => first<TypeDefinition>(await q.rows('SELECT json::text AS json FROM types WHERE tenant_id = $1 AND id = $2', [t, id]))); }
  async listTypes(t: string) { return this.tx(t, async (q) => parse<TypeDefinition>(await q.rows(`SELECT json::text AS json FROM types WHERE tenant_id = $1 ORDER BY id ${C}`, [t]))); }

  async putRun(t: string, r: RunRecord) {
    own(t, r);
    await this.tx(t, async (q) => {
      // the primary key includes started_ts (the month partition key), so replace by run id rather than ON CONFLICT
      await q.count('DELETE FROM runs WHERE tenant_id = $1 AND run_id = $2', [t, r.runId]);
      await q.count('INSERT INTO runs (tenant_id, run_id, type_id, started_at, started_ts, json) VALUES ($1, $2, $3, $4, to_timestamp($5::double precision / 1000.0), $6::jsonb)', [t, r.runId, r.typeId, r.startedAt, r.startedAt, js(r)]);
    });
  }
  async listRuns(t: string, typeId: string) { return this.tx(t, async (q) => parse<RunRecord>(await q.rows('SELECT json::text AS json FROM runs WHERE tenant_id = $1 AND type_id = $2 ORDER BY started_at DESC', [t, typeId]))); }

  async putStale(t: string, s: StaleRecord) { own(t, s); await this.tx(t, (q) => q.count('INSERT INTO stale (tenant_id, asset_id, json) VALUES ($1, $2, $3::jsonb) ON CONFLICT (tenant_id, asset_id) DO UPDATE SET json = EXCLUDED.json', [t, s.assetId, js(s)])); }
  async getStale(t: string, assetId: string) { return this.tx(t, async (q) => first<StaleRecord>(await q.rows('SELECT json::text AS json FROM stale WHERE tenant_id = $1 AND asset_id = $2', [t, assetId]))); }
  async listStale(t: string) { return this.tx(t, async (q) => parse<StaleRecord>(await q.rows(`SELECT json::text AS json FROM stale WHERE tenant_id = $1 ORDER BY asset_id ${C}`, [t]))); }

  async addAudit(t: string, e: AuditEvent) { own(t, e); await this.tx(t, (q) => q.count('INSERT INTO audit (tenant_id, id, at, json) VALUES ($1, $2, $3::timestamptz, $4::jsonb)', [t, e.id, e.at, js(e)])); }
  async listAudit(t: string) { return this.tx(t, async (q) => parse<AuditEvent>(await q.rows(`SELECT json::text AS json FROM audit WHERE tenant_id = $1 ORDER BY at DESC, id ${C}`, [t]))); }

  async addNotification(t: string, n: Notification) { own(t, n); return this.tx(t, async (q) => (await q.count('INSERT INTO notifications (tenant_id, id, to_user, created_at, json) VALUES ($1, $2, $3, $4, $5::jsonb) ON CONFLICT (tenant_id, id) DO NOTHING', [t, n.id, n.to, n.createdAt, js(n)])) === 1); }
  async updateNotification(t: string, n: Notification) { own(t, n); await this.tx(t, (q) => q.count('UPDATE notifications SET json = $3::jsonb WHERE tenant_id = $1 AND id = $2', [t, n.id, js(n)])); }
  async listNotifications(t: string, userId: string) { return this.tx(t, async (q) => parse<Notification>(await q.rows(`SELECT json::text AS json FROM notifications WHERE tenant_id = $1 AND to_user = $2 ORDER BY created_at ${C} DESC, id ${C}`, [t, userId]))); }
  async getNotification(t: string, id: string) { return this.tx(t, async (q) => first<Notification>(await q.rows('SELECT json::text AS json FROM notifications WHERE tenant_id = $1 AND id = $2', [t, id]))); }

  async getConfig(t: string, key: string): Promise<unknown> { return this.tx(t, async (q) => first<unknown>(await q.rows('SELECT json::text AS json FROM tenant_config WHERE tenant_id = $1 AND key = $2', [t, key]))); }
  async putConfig(t: string, key: string, value: unknown) { await this.tx(t, (q) => q.count('INSERT INTO tenant_config (tenant_id, key, json) VALUES ($1, $2, $3::jsonb) ON CONFLICT (tenant_id, key) DO UPDATE SET json = EXCLUDED.json', [t, key, js(value)])); }
  async deleteConfig(t: string, key: string) { await this.tx(t, (q) => q.count('DELETE FROM tenant_config WHERE tenant_id = $1 AND key = $2', [t, key])); }
  async listConfigByPrefix(t: string, prefix: string): Promise<{ key: string; value: unknown }[]> {
    return this.tx(t, async (q) => (await q.rows(`SELECT key, json::text AS json FROM tenant_config WHERE tenant_id = $1 AND key LIKE $2 ESCAPE '\\' ORDER BY key ${C}`, [t, likeOf(prefix)]))
      .map((r) => ({ key: r.key as string, value: JSON.parse(r.json as string) as unknown })));
  }
  async getPrefs(t: string, userId: string) { return (await this.getConfig(t, `prefs:${userId}`)) as Prefs | null; }
  async putPrefs(t: string, userId: string, p: Prefs) { await this.putConfig(t, `prefs:${userId}`, p); }
  async getScorecard(t: string) { return (await this.getConfig(t, 'scorecard')) as Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'> | null; }
  async putScorecard(t: string, c: Pick<ExecutiveFacts, 'spend' | 'saving' | 'tiers' | 'overdue'>) { await this.putConfig(t, 'scorecard', c); }
  async getMailConfig(t: string) { return (await this.getConfig(t, 'mail')) as MailConfig | null; }
  async putMailConfig(t: string, c: MailConfig) { await this.putConfig(t, 'mail', c); }

  async listGrants(t: string) {
    return this.tx(t, async (q) => (await q.rows(`SELECT user_id, role FROM role_grants WHERE tenant_id = $1 ORDER BY role ${C}, user_id ${C}`, [t])).map((r) => ({ userId: r.user_id as string, role: r.role as RoleName })));
  }
  async rolesFor(t: string, userId: string) { return this.tx(t, async (q) => (await q.rows(`SELECT role FROM role_grants WHERE tenant_id = $1 AND user_id = $2 ORDER BY role ${C}`, [t, userId])).map((r) => r.role as RoleName)); }
  async grant(t: string, userId: string, role: RoleName) { await this.tx(t, (q) => q.count('INSERT INTO role_grants (tenant_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [t, userId, role])); }
  async revoke(t: string, userId: string, role: RoleName) { return this.tx(t, async (q) => (await q.count('DELETE FROM role_grants WHERE tenant_id = $1 AND user_id = $2 AND role = $3', [t, userId, role])) === 1); }
  async transferSuperAdmin(t: string, userId: string) {
    await this.tx(t, async (q) => {
      await q.count("UPDATE role_grants SET role = 'tenant-admin' WHERE tenant_id = $1 AND role = 'tenant-super-admin'", [t]);
      await q.count("DELETE FROM role_grants WHERE tenant_id = $1 AND user_id = $2 AND role = 'tenant-admin'", [t, userId]);
      await q.count("INSERT INTO role_grants (tenant_id, user_id, role) VALUES ($1, $2, 'tenant-super-admin')", [t, userId]);
    });
  }

  async putMcp(t: string, e: McpEntry) { own(t, e); await this.tx(t, (q) => q.count('INSERT INTO mcp (tenant_id, id, json) VALUES ($1, $2, $3::jsonb) ON CONFLICT (tenant_id, id) DO UPDATE SET json = EXCLUDED.json', [t, e.id, js(e)])); }
  async getMcp(t: string, id: string) { return this.tx(t, async (q) => first<McpEntry>(await q.rows('SELECT json::text AS json FROM mcp WHERE tenant_id = $1 AND id = $2', [t, id]))); }
  async listMcp(t: string) { return this.tx(t, async (q) => parse<McpEntry>(await q.rows(`SELECT json::text AS json FROM mcp WHERE tenant_id = $1 ORDER BY id ${C}`, [t]))); }

  async getManaged(t: string, typeId: string, key: string) { return this.tx(t, async (q) => first<Record<string, string>>(await q.rows('SELECT json::text AS json FROM managed WHERE tenant_id = $1 AND type_id = $2 AND key = $3', [t, typeId, key]))); }
  async listManaged(t: string, typeId: string) {
    return this.tx(t, async (q) => (await q.rows(`SELECT key, json::text AS json FROM managed WHERE tenant_id = $1 AND type_id = $2 ORDER BY key ${C}`, [t, typeId])).map((r) => ({ key: r.key as string, values: JSON.parse(r.json as string) as Record<string, string> })));
  }
  async putManaged(t: string, typeId: string, key: string, values: Record<string, string>) { await this.tx(t, (q) => q.count('INSERT INTO managed (tenant_id, type_id, key, json) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (tenant_id, type_id, key) DO UPDATE SET json = EXCLUDED.json', [t, typeId, key, js(values)])); }
  async deleteManaged(t: string, typeId: string, key: string) { await this.tx(t, (q) => q.count('DELETE FROM managed WHERE tenant_id = $1 AND type_id = $2 AND key = $3', [t, typeId, key])); }

  async putUpload(t: string, u: UploadRecord) { own(t, u); await this.tx(t, (q) => q.count('INSERT INTO uploads (tenant_id, id, submitted_at, json) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (tenant_id, id) DO UPDATE SET submitted_at = EXCLUDED.submitted_at, json = EXCLUDED.json', [t, u.id, u.submittedAt, js(u)])); }
  async getUpload(t: string, id: string) { return this.tx(t, async (q) => first<UploadRecord>(await q.rows('SELECT json::text AS json FROM uploads WHERE tenant_id = $1 AND id = $2', [t, id]))); }
  async listUploads(t: string) { return this.tx(t, async (q) => parse<UploadRecord>(await q.rows(`SELECT json::text AS json FROM uploads WHERE tenant_id = $1 ORDER BY submitted_at ${C} DESC, id ${C}`, [t]))); }

  /** Audit is append-only in PostgreSQL (SEC-006), so sample audit rows are not removed; the other tables are. */
  async deleteByIdPrefix(t: string, prefix: string) {
    return this.tx(t, async (q) => {
      let n = 0;
      for (const [table, col] of [['types', 'id'], ['runs', 'run_id'], ['stale', 'asset_id'], ['mcp', 'id'], ['uploads', 'id']] as const) {
        n += await q.count(`DELETE FROM ${table} WHERE tenant_id = $1 AND ${col} LIKE $2 ESCAPE '\\'`, [t, likeOf(prefix)]);
      }
      return n;
    });
  }
  /** Deletes the rows the application role may delete. Audit rows stay; erasing them is the offboarding procedure (db/migrations/0004). */
  async deleteTenant(t: string) {
    return this.tx(t, async (q) => {
      let n = 0;
      for (const spec of TENANT_TABLES) if (spec.name !== 'audit') n += await q.count(`DELETE FROM ${spec.name} WHERE tenant_id = $1`, [t]);
      return n;
    });
  }

  async exportTenant(t: string): Promise<TenantRows> {
    return this.tx(t, async (q) => {
      const out: TenantRows = {};
      for (const spec of TENANT_TABLES) {
        const cols = spec.columns.map((c) => selectColumn(spec, c)).join(', ');
        const rows = await q.rows(`SELECT ${cols} FROM ${spec.name} WHERE tenant_id = $1 ORDER BY ${spec.key.map((k) => `${k} ${C}`).join(', ')}`, [t]);
        out[spec.name] = rows.map((r) => Object.fromEntries(spec.columns.map((c) => [c, spec.numeric?.includes(c) ? Number(r[c]) : (r[c] as string)])) as Row);
      }
      return out;
    });
  }
  async importTenant(t: string, rows: TenantRows) {
    await this.tx(t, async (q) => {
      for (const spec of TENANT_TABLES) for (const r of rows[spec.name] ?? []) await q.count(...importStatement(spec, t, r));
    });
  }
  async close() { await (this.client as { end?: () => Promise<void> }).end?.(); }
}

/** How a column is read for export so that every database yields the same text. */
function selectColumn(spec: TableSpec, c: string): string {
  if (c === 'json') return 'json::text AS json';
  if (spec.name === 'audit' && c === 'at') return `to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at`;
  if (spec.numeric?.includes(c)) return `${c}::double precision AS ${c}`;
  return c;
}

function importStatement(spec: TableSpec, t: string, r: Row): [string, unknown[]] {
  const vals = spec.columns.map((c) => r[c]);
  const holes = spec.columns.map((c, i) => (c === 'json' ? `$${i + 2}::jsonb` : `$${i + 2}`));
  if (spec.name === 'runs') {
    return [`INSERT INTO runs (tenant_id, run_id, type_id, started_at, started_ts, json) VALUES ($1, $2, $3, $4, to_timestamp($5::double precision / 1000.0), $6::jsonb) ON CONFLICT DO NOTHING`, [t, r['run_id'], r['type_id'], r['started_at'], r['started_at'], r['json']]];
  }
  if (spec.name === 'audit') return ['INSERT INTO audit (tenant_id, id, at, json) VALUES ($1, $2, $3::timestamptz, $4::jsonb) ON CONFLICT DO NOTHING', [t, r['id'], r['at'], r['json']]];
  const update = spec.columns.filter((c) => !spec.key.includes(c)).map((c) => `${c} = EXCLUDED.${c}`);
  const conflict = update.length ? `DO UPDATE SET ${update.join(', ')}` : 'DO NOTHING';
  return [`INSERT INTO ${spec.name} (tenant_id, ${spec.columns.join(', ')}) VALUES ($1, ${holes.join(', ')}) ON CONFLICT (tenant_id, ${spec.key.join(', ')}) ${conflict}`, [t, ...vals]];
}

/** The tenant registry in the control-plane database (db/migrations/0003_control_plane.sql). Connect as omniops_platform. */
export class PostgresTenantRegistry implements TenantRegistry {
  private readonly client: SqlConnection;
  constructor(client: SqlConnection) { this.client = client; }
  private static readonly COLS = `tenant_id, display_name, tier, database_target, region, partition_key, status, status_reason, encryption_key_ref,
    move_stage, move_target, previous_target,
    to_char(key_erase_requested_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS key_erase_requested_at,
    to_char(erased_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS erased_at`;
  private static entry(r: any): TenantEntry {
    const e: TenantEntry = { tenantId: r.tenant_id, tier: r.tier, databaseTarget: r.database_target, region: r.region, partitionKey: r.partition_key, status: r.status, encryptionKeyRef: r.encryption_key_ref ?? null };
    if (r.display_name) e.displayName = r.display_name;
    if (r.status_reason) e.statusReason = r.status_reason;
    if (r.move_stage) e.moveStage = r.move_stage;
    if (r.move_target) e.moveTarget = r.move_target;
    if (r.previous_target) e.previousTarget = r.previous_target;
    if (r.key_erase_requested_at) e.keyEraseRequestedAt = r.key_erase_requested_at;
    if (r.erased_at) e.erasedAt = r.erased_at;
    return e;
  }
  async get(id: string) { const r = await this.client.query(`SELECT ${PostgresTenantRegistry.COLS} FROM tenant_registry WHERE tenant_id = $1`, [id]); return r.rows[0] ? PostgresTenantRegistry.entry(r.rows[0]) : null; }
  async list() { return (await this.client.query(`SELECT ${PostgresTenantRegistry.COLS} FROM tenant_registry ORDER BY tenant_id COLLATE "C"`)).rows.map((r) => PostgresTenantRegistry.entry(r)); }
  async put(e: TenantEntry) {
    await this.client.query(
      `INSERT INTO tenant_registry (tenant_id, display_name, tier, database_target, region, partition_key, status, status_reason, encryption_key_ref, move_stage, move_target, previous_target, key_erase_requested_at, erased_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::timestamptz, $14::timestamptz)
       ON CONFLICT (tenant_id) DO UPDATE SET display_name = EXCLUDED.display_name, tier = EXCLUDED.tier, database_target = EXCLUDED.database_target, region = EXCLUDED.region,
         partition_key = EXCLUDED.partition_key, status = EXCLUDED.status, status_reason = EXCLUDED.status_reason, encryption_key_ref = EXCLUDED.encryption_key_ref,
         move_stage = EXCLUDED.move_stage, move_target = EXCLUDED.move_target, previous_target = EXCLUDED.previous_target,
         key_erase_requested_at = EXCLUDED.key_erase_requested_at, erased_at = EXCLUDED.erased_at, updated_at = now()`,
      [e.tenantId, e.displayName ?? null, e.tier, e.databaseTarget, e.region, e.partitionKey, e.status, e.statusReason ?? null, e.encryptionKeyRef, e.moveStage ?? null, e.moveTarget ?? null, e.previousTarget ?? null, e.keyEraseRequestedAt ?? null, e.erasedAt ?? null]);
  }
  async audit(e: Omit<PlatformAuditEntry, 'id' | 'at'>, at: Date) {
    await this.client.query('INSERT INTO platform_audit (tenant_id, id, at, actor, action, detail) VALUES ($1, $2, $3::timestamptz, $4, $5, $6::jsonb)', [e.tenantId, randomUUID(), at.toISOString(), e.actor, e.action, js(e.detail)]);
  }
  async listAudit(tenantId?: string) {
    const cols = `tenant_id, id, to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at, actor, action, detail::text AS detail`;
    const r = tenantId === undefined ? await this.client.query(`SELECT ${cols} FROM platform_audit ORDER BY at, id`) : await this.client.query(`SELECT ${cols} FROM platform_audit WHERE tenant_id = $1 ORDER BY at, id`, [tenantId]);
    return r.rows.map((x) => ({ tenantId: x.tenant_id, id: x.id, at: x.at, actor: x.actor, action: x.action, detail: JSON.parse(x.detail) as Record<string, unknown> }));
  }
}
