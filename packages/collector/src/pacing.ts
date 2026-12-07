import type { Clock, Sleep } from './contract.ts';

/** Token bucket pacing for source calls (DAT-016). One bucket per connection and tenant. */
export class TokenBucket {
  private tokens: number;
  private last: number;
  private callsPerHour: number;
  private clock: Clock;
  private sleep: Sleep;
  private burst: number;
  constructor(callsPerHour: number, clock: Clock, sleep: Sleep, burst = Math.max(1, Math.floor(callsPerHour / 60))) {
    this.callsPerHour = callsPerHour; this.clock = clock; this.sleep = sleep; this.burst = burst;
    this.tokens = burst;
    this.last = clock.now();
  }
  private refill(): void {
    const now = this.clock.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 3_600_000) * this.callsPerHour);
    this.last = now;
  }
  /** Wait for a token and return how long it waited. */
  async take(): Promise<number> {
    this.refill();
    if (this.tokens >= 1) { this.tokens -= 1; return 0; }
    const waitMs = Math.ceil(((1 - this.tokens) / this.callsPerHour) * 3_600_000);
    await this.sleep(waitMs);
    this.refill();
    this.tokens = Math.max(0, this.tokens - 1);
    return waitMs;
  }
}

/** Random delay so many runs do not start together (DAT-016). */
export const jitterMs = (rand: () => number, maxMs: number): number => Math.floor(rand() * maxMs);

/** JOB-030: one run per source and scope at a time. */
export class LeaseStore {
  private held = new Map<string, number>();
  private clock: Clock;
  constructor(clock: Clock) { this.clock = clock; }
  tryAcquire(key: string, ttlMs: number): boolean {
    const now = this.clock.now();
    const until = this.held.get(key);
    if (until !== undefined && until > now) return false;
    this.held.set(key, now + ttlMs);
    return true;
  }
  release(key: string): void { this.held.delete(key); }
}

/** JOB-029: alert after N consecutive failed scheduled runs, or when a source is overdue. */
export interface FailureAlert { typeId: string; consecutiveFailures: number; lastGoodAt: number | null }
export class FailureTracker {
  private fails = new Map<string, number>();
  private lastGood = new Map<string, number>();
  private threshold: number;
  constructor(threshold = 3) { this.threshold = threshold; }
  record(typeId: string, success: boolean, at: number): FailureAlert | null {
    if (success) { this.fails.set(typeId, 0); this.lastGood.set(typeId, at); return null; }
    const n = (this.fails.get(typeId) ?? 0) + 1;
    this.fails.set(typeId, n);
    return n >= this.threshold ? { typeId, consecutiveFailures: n, lastGoodAt: this.lastGood.get(typeId) ?? null } : null;
  }
  /** No successful run for 3 times the normal interval counts as overdue even without errors. */
  overdue(typeId: string, now: number, intervalMs: number): boolean {
    const g = this.lastGood.get(typeId);
    return g === undefined ? false : now - g > 3 * intervalMs;
  }
}
