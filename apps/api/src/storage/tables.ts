import { createHash } from 'node:crypto';

/**
 * The tables that hold one tenant's data, the same ten in the SQLite store (apps/api/src/store.ts) and in PostgreSQL
 * (db/migrations/0002_tenant_partitioned_schema.sql). Moving a tenant between databases copies exactly these, row by row
 * (ARC-018, ARC-027, DEC-38).
 */
export interface TableSpec {
  name: string;
  /** Columns after tenant_id, in the order they are exported and checksummed. A column named json holds JSON text. */
  columns: string[];
  /** Columns that identify a row within a tenant, used to put rows in a fixed order. */
  key: string[];
  /** Columns that hold numbers (everything else is text). */
  numeric?: string[];
}

export const TENANT_TABLES: TableSpec[] = [
  { name: 'types', columns: ['id', 'json'], key: ['id'] },
  { name: 'runs', columns: ['run_id', 'type_id', 'started_at', 'json'], key: ['run_id'], numeric: ['started_at'] },
  { name: 'stale', columns: ['asset_id', 'json'], key: ['asset_id'] },
  { name: 'notifications', columns: ['id', 'to_user', 'created_at', 'json'], key: ['id'] },
  { name: 'tenant_config', columns: ['key', 'json'], key: ['key'] },
  { name: 'role_grants', columns: ['user_id', 'role'], key: ['user_id', 'role'] },
  { name: 'mcp', columns: ['id', 'json'], key: ['id'] },
  { name: 'uploads', columns: ['id', 'submitted_at', 'json'], key: ['id'] },
  { name: 'managed', columns: ['type_id', 'key', 'json'], key: ['type_id', 'key'] },
  { name: 'audit', columns: ['id', 'at', 'json'], key: ['id'] },
];

export type Row = Record<string, string | number>;
/** Every row of one tenant, by table name. */
export type TenantRows = Record<string, Row[]>;
export interface TableSummary { count: number; checksum: string }

/** JSON text with object keys in a fixed order, so the same data gives the same text in any database. */
export function canonicalJson(text: string): string {
  const order = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(order);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, order(x)]));
    return v;
  };
  return JSON.stringify(order(JSON.parse(text)));
}

/** Row count and SHA-256 of each table's rows, independent of row order and of how the database writes JSON. */
export function summarize(rows: TenantRows): Record<string, TableSummary> {
  const out: Record<string, TableSummary> = {};
  for (const spec of TENANT_TABLES) {
    const lines = (rows[spec.name] ?? []).map((r) => spec.columns.map((c) => (c === 'json' ? canonicalJson(String(r[c])) : String(r[c]))).join('\u001f'));
    lines.sort();
    out[spec.name] = { count: lines.length, checksum: createHash('sha256').update(lines.join('\n')).digest('hex') };
  }
  return out;
}

/** The first difference between two summaries as a plain sentence, or null when they are identical. */
export function firstDifference(a: Record<string, TableSummary>, b: Record<string, TableSummary>): string | null {
  for (const spec of TENANT_TABLES) {
    const x = a[spec.name]!, y = b[spec.name]!;
    if (x.count !== y.count) return `${spec.name}: ${x.count} rows at the source, ${y.count} at the destination`;
    if (x.checksum !== y.checksum) return `${spec.name}: the rows differ (checksums do not match)`;
  }
  return null;
}
