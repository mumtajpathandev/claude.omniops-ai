/** Connector contract (MASTER-PRD API-005, JOB-027). */
export interface WatermarkSpec {
  /** Source field the watermark follows, for example "updated_at". */
  field: string;
  /** Whose clock: the source's, never the collector's (JOB-027). */
  clock: 'source' | 'collector';
  timezone: 'UTC';
  /** Do values only ever increase? */
  monotonic: boolean;
  resolutionMs: number;
  /** How late a record can arrive after its own timestamp. */
  maxLateMs: number;
}

export interface ConnectorDeclaration {
  id: string;
  schemaVersion: string;
  watermark: WatermarkSpec;
  /** Calls per hour this connection allows this tenant (DAT-016). */
  callBudgetPerHour: number;
  minIntervalMinutes: number;
  supportsEvents: boolean;
  /** "feed": the source reports deletions. "full-read-only": only a full read can see them (JOB-015). */
  deletionSemantics: 'feed' | 'full-read-only';
}

export interface SourceRecord { id: string; updatedAt: number; data: Record<string, unknown>; deleted?: boolean }
export interface Page { records: SourceRecord[]; nextCursor?: string }
export interface ReadRequest { scope: string; since: number | null; cursor?: string }

export interface Connector {
  declaration: ConnectorDeclaration;
  readPage(req: ReadRequest): Promise<Page>;
  /** The source's own current time, when it can tell us (for skew measurement, JOB-028). */
  sourceNow?(): Promise<number>;
}

/** Error classes used for retry decisions (JOB-023). */
export class SourceError extends Error {
  errorClass: 'rate-limit' | 'timeout' | 'source-error' | 'access' | 'data';
  retryAfterMs?: number;
  constructor(errorClass: 'rate-limit' | 'timeout' | 'source-error' | 'access' | 'data', message: string, retryAfterMs?: number) {
    super(message);
    this.errorClass = errorClass;
    if (retryAfterMs !== undefined) this.retryAfterMs = retryAfterMs;
  }
}
export const isTransient = (e: unknown): boolean =>
  e instanceof SourceError && (e.errorClass === 'timeout' || e.errorClass === 'source-error');
export const isAccess = (e: unknown): boolean => e instanceof SourceError && e.errorClass === 'access';
export const isRateLimit = (e: unknown): e is SourceError => e instanceof SourceError && e.errorClass === 'rate-limit';

export interface Clock { now(): number }
export type Sleep = (ms: number) => Promise<void>;
