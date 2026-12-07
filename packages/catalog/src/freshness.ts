import { AFREQ, guidanceFor } from './frequency.ts';
import type { FreshnessMode } from './types.ts';

/** DAT-024 to DAT-028: balance real time against load. */
export interface Load { budgetUsedPct: number; collectorCpuPct?: number; queueDepthPct?: number }
export type Level = 0 | 1 | 2;

export interface FreshnessState { level: Level; /** ms of the last change */ changedAt: number }
export interface FreshnessConfig { family: string; frequency: string; mode: FreshnessMode }
export interface Plan {
  level: Level;
  /** null when events carry the changes. */
  pollIntervalMinutes: number | null;
  eventBatchSeconds: number | null;
  deferFullReconciliation: boolean;
  reason: string;
}

export const pressureOf = (l: Load): number => Math.max(l.budgetUsedPct, l.collectorCpuPct ?? 0, l.queueDepthPct ?? 0);

/** Under 50 full speed; 50 to 80 one step slower; over 80 slower again (DAT-025). */
export const levelFor = (pressure: number): Level => (pressure < 50 ? 0 : pressure <= 80 ? 1 : 2);

/** Hysteresis: speeding up needs pressure 10 points under the boundary for `holdMs` (DAT-025). */
export const DEFAULT_HOLD_MS = 10 * 60_000;

export function nextState(prev: FreshnessState, load: Load, nowMs: number, holdMs = DEFAULT_HOLD_MS): FreshnessState {
  const p = pressureOf(load);
  const want = levelFor(p);
  if (want > prev.level) return { level: want, changedAt: nowMs };
  if (want < prev.level) {
    const boundary = prev.level === 2 ? 80 : 50;
    const calm = p < boundary - 10 && nowMs - prev.changedAt >= holdMs;
    return calm ? { level: want, changedAt: nowMs } : prev;
  }
  return prev;
}

export function plan(cfg: FreshnessConfig, level: Level, pressure: number): Plan {
  const g = guidanceFor(cfg.family);
  const configured = AFREQ[cfg.frequency] ?? 60;
  const mult = [1, 2, 4][level]!;
  const reason = level === 0 ? 'Load is low' : `Load is ${Math.round(pressure)}%, so ${level === 1 ? 'polling backs off one step' : 'reads are slowed and combined'}`;
  const batch = level === 0 ? null : level === 1 ? 60 : 300;
  const defer = level === 2;

  if (cfg.mode === 'scheduled') {
    const m = configured === 0 ? g.fastestSafeMinutes * 3 : configured;
    return { level: 0, pollIntervalMinutes: m, eventBatchSeconds: null, deferFullReconciliation: false, reason: 'Scheduled mode: fixed interval' };
  }
  const usesEvents = g.eventCapable && (cfg.mode === 'realtime' || configured === 0);
  if (cfg.mode === 'realtime') {
    return usesEvents
      ? { level, pollIntervalMinutes: 60, eventBatchSeconds: batch, deferFullReconciliation: defer, reason }
      : { level, pollIntervalMinutes: g.fastestSafeMinutes, eventBatchSeconds: null, deferFullReconciliation: defer, reason: 'No event feed: fastest safe polling' };
  }
  if (usesEvents) return { level, pollIntervalMinutes: 60, eventBatchSeconds: batch, deferFullReconciliation: defer, reason };
  const base = configured === 0 ? g.fastestSafeMinutes * 3 : configured;
  return { level, pollIntervalMinutes: Math.max(base, g.fastestSafeMinutes) * mult, eventBatchSeconds: null, deferFullReconciliation: defer, reason };
}

/** DAT-026: what gets shed first when resources are short. Time-critical types are shed last and never dropped. */
export interface Sheddable { id: string; criticality: 'Low' | 'Medium' | 'High' | 'Critical'; changesPerDay: number; timeCritical: boolean }
const CRIT = { Low: 0, Medium: 1, High: 2, Critical: 3 } as const;
export function shedOrder(types: Sheddable[]): string[] {
  return [...types]
    .sort((a, b) => Number(a.timeCritical) - Number(b.timeCritical) || CRIT[a.criticality] - CRIT[b.criticality] || a.changesPerDay - b.changesPerDay)
    .map((t) => t.id);
}
