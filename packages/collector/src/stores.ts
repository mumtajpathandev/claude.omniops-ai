import { createHash } from 'node:crypto';
import type { SourceRecord } from './contract.ts';

export interface WatermarkState { watermark: number | null; lastSuccessRunId: string | null; lastSuccessAt: number | null }

/** Per source and scope watermark (JOB-011). Keys always include the tenant (ARC-007). */
export class WatermarkStore {
  private m = new Map<string, WatermarkState>();
  private key = (tenantId: string, typeId: string, scope: string) => `${tenantId}|${typeId}|${scope}`;
  get(tenantId: string, typeId: string, scope: string): WatermarkState {
    return this.m.get(this.key(tenantId, typeId, scope)) ?? { watermark: null, lastSuccessRunId: null, lastSuccessAt: null };
  }
  set(tenantId: string, typeId: string, scope: string, s: WatermarkState): void { this.m.set(this.key(tenantId, typeId, scope), s); }
  reset(tenantId: string, typeId: string, scope: string): void { this.m.delete(this.key(tenantId, typeId, scope)); }
}

export interface UpsertCounts { created: number; changed: number; unchanged: number }
export interface StoredRecord { id: string; updatedAt: number; hash: string; data: Record<string, unknown>; missing: boolean }

const hashData = (r: SourceRecord) => createHash('sha256').update(JSON.stringify([r.updatedAt, r.data, !!r.deleted])).digest('hex');

/** Idempotent, tenant-scoped record sink: a record is identified by (tenant, type, id). */
export class RecordSink {
  private rows = new Map<string, StoredRecord>();
  private key = (t: string, ty: string, id: string) => `${t}|${ty}|${id}`;
  upsert(tenantId: string, typeId: string, records: SourceRecord[]): UpsertCounts & { changedIds: string[] } {
    const c: UpsertCounts = { created: 0, changed: 0, unchanged: 0 };
    const changedIds: string[] = [];
    for (const r of records) {
      const k = this.key(tenantId, typeId, r.id);
      const hash = hashData(r);
      const prev = this.rows.get(k);
      if (!prev) { c.created++; changedIds.push(r.id); }
      else if (prev.hash === hash && !prev.missing) { c.unchanged++; continue; }
      else if (prev.updatedAt > r.updatedAt) { c.unchanged++; continue; }
      else { c.changed++; changedIds.push(r.id); }
      this.rows.set(k, { id: r.id, updatedAt: r.updatedAt, hash, data: r.data, missing: false });
    }
    return { ...c, changedIds };
  }
  /** After a full read: records not seen are marked missing, never deleted (JOB-015). */
  markMissing(tenantId: string, typeId: string, seen: Set<string>): string[] {
    const gone: string[] = [];
    for (const [k, v] of this.rows) {
      if (k.startsWith(`${tenantId}|${typeId}|`) && !seen.has(v.id) && !v.missing) { v.missing = true; gone.push(v.id); }
    }
    return gone;
  }
  list(tenantId: string, typeId: string): StoredRecord[] {
    return [...this.rows.entries()].filter(([k]) => k.startsWith(`${tenantId}|${typeId}|`)).map(([, v]) => v);
  }
}
