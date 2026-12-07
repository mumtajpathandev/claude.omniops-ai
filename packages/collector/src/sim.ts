import { SourceError, type Connector, type ConnectorDeclaration, type Page, type ReadRequest, type SourceRecord } from './contract.ts';

export interface SimOptions {
  pageSize?: number;
  order?: 'asc' | 'desc' | 'shuffled';
  /** Source clock minus collector clock, in ms. */
  skewMs?: number;
  clockNow?: () => number;
  deletions?: ConnectorDeclaration['deletionSemantics'];
  maxLateMs?: number;
}

/** Test double for a source with scriptable failures. Used for the Appendix G scenarios. */
export class SimConnector implements Connector {
  declaration: ConnectorDeclaration;
  records: SourceRecord[] = [];
  /** Calls (1-based, counted across the connector's life) that should fail with the given error. */
  script = new Map<number, SourceError>();
  calls = 0;
  private opt: SimOptions;
  constructor(opt: SimOptions = {}) {
    this.opt = opt;
    this.declaration = {
      id: 'sim', schemaVersion: 'v1', callBudgetPerHour: 1500, minIntervalMinutes: 1, supportsEvents: false,
      deletionSemantics: opt.deletions ?? 'full-read-only',
      watermark: { field: 'updated_at', clock: 'source', timezone: 'UTC', monotonic: false, resolutionMs: 1, maxLateMs: opt.maxLateMs ?? 60_000 },
    };
  }
  put(r: SourceRecord): void {
    const i = this.records.findIndex((x) => x.id === r.id);
    if (i >= 0) this.records[i] = r; else this.records.push(r);
  }
  remove(id: string): void { this.records = this.records.filter((r) => r.id !== id); }
  async sourceNow(): Promise<number> { return (this.opt.clockNow?.() ?? 0) + (this.opt.skewMs ?? 0); }
  async readPage(req: ReadRequest): Promise<Page> {
    this.calls++;
    const err = this.script.get(this.calls);
    if (err) throw err;
    let rows = this.records.filter((r) => req.since === null || r.updatedAt >= req.since);
    const order = this.opt.order ?? 'asc';
    if (order === 'asc') rows = [...rows].sort((a, b) => a.updatedAt - b.updatedAt);
    else if (order === 'desc') rows = [...rows].sort((a, b) => b.updatedAt - a.updatedAt);
    else rows = [...rows].sort((a, b) => ((a.id.charCodeAt(a.id.length - 1) * 7919) % 13) - ((b.id.charCodeAt(b.id.length - 1) * 7919) % 13));
    const size = this.opt.pageSize ?? 100;
    const start = req.cursor ? Number(req.cursor) : 0;
    const slice = rows.slice(start, start + size);
    const next = start + size < rows.length ? String(start + size) : undefined;
    return { records: slice, ...(next ? { nextCursor: next } : {}) };
  }
}
