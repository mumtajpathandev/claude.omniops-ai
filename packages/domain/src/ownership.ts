/**
 * Ownership, tagging and trend calculations (MASTER-PRD MET-002; release 1.1 requirements OWN-001 to OWN-012 and
 * TRD-001 to TRD-010 in docs/prd/_fragment-ownership-trends.md). Pure functions only: no clock, no I/O.
 * Missing evidence is never counted as a pass (PRN-002): a blank owner is unowned, and an empty population has no percentage.
 */

/** The tags every asset must carry (OWN-003). */
export const REQUIRED_TAGS = ['owner', 'team', 'environment', 'costCentre', 'tier'] as const;
export type RequiredTag = (typeof REQUIRED_TAGS)[number];
export type TagSet = Partial<Record<RequiredTag, string | null | undefined>>;

/** Placeholder owner values that mean nobody owns it. */
const NO_OWNER = new Set(['', '-', '—', 'unassigned', 'unknown', 'none', 'n/a']);

/** True when the value names a real owner. Blank and placeholder values are not owners. */
export function hasOwner(owner: string | null | undefined): boolean {
  if (owner == null) return false;
  return !NO_OWNER.has(owner.trim().toLowerCase());
}

/** A percentage rounded to one decimal place; null when there is nothing to measure (never 0, never NaN). */
export function coveragePct(part: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((Math.min(Math.max(part, 0), total) / total) * 1000) / 10;
}

export interface Coverage { total: number; covered: number; pct: number | null }

/** Ownership coverage (MET-002): the share of items that have an owner. */
export function ownershipCoverage(items: readonly { owner?: string | null }[]): Coverage {
  const covered = items.filter((i) => hasOwner(i.owner)).length;
  return { total: items.length, covered, pct: coveragePct(covered, items.length) };
}

/** The required tags this item does not have, in the fixed order of REQUIRED_TAGS. */
export function missingTags(tags: TagSet): RequiredTag[] {
  return REQUIRED_TAGS.filter((t) => (t === 'owner' ? !hasOwner(tags[t]) : !(tags[t] ?? '').toString().trim()));
}

export interface TagCoverage extends Coverage { missingByTag: Record<RequiredTag, number> }

/** Required-tag coverage: an item is complete only when it carries every required tag. */
export function tagCoverage(items: readonly TagSet[]): TagCoverage {
  const missingByTag = Object.fromEntries(REQUIRED_TAGS.map((t) => [t, 0])) as Record<RequiredTag, number>;
  let covered = 0;
  for (const i of items) {
    const m = missingTags(i);
    if (m.length === 0) covered++;
    for (const t of m) missingByTag[t]++;
  }
  return { total: items.length, covered, pct: coveragePct(covered, items.length), missingByTag };
}

export interface UnownedSpend { amount: number; count: number; total: number; pct: number | null }

/** Monthly spend that has no owner, and its share of all spend. */
export function unownedSpend(items: readonly { owner?: string | null; cost: number }[]): UnownedSpend {
  const un = items.filter((i) => !hasOwner(i.owner));
  const amount = un.reduce((a, i) => a + i.cost, 0);
  const total = items.reduce((a, i) => a + i.cost, 0);
  return { amount, count: un.length, total, pct: coveragePct(amount, total) };
}

/** Tier 0 and Tier 1 items with no owner: the ones that fail the owner criterion of their tier's standard (TIR-002). */
export function orphanedCritical<T extends { tier: number | null; owner?: string | null }>(items: readonly T[]): T[] {
  return items.filter((i) => i.tier != null && i.tier <= 1 && !hasOwner(i.owner));
}

export type Direction = 'up' | 'down' | 'flat';
export type Judgement = 'better' | 'worse' | 'unchanged';
export interface Delta { abs: number; pct: number | null; direction: Direction }

/** Change from the previous month to this one. pct is null when the previous value was zero (no base to compare). */
export function monthDelta(current: number, previous: number): Delta {
  const abs = Math.round((current - previous) * 1000) / 1000;
  const pct = previous === 0 ? null : Math.round((abs / Math.abs(previous)) * 1000) / 10;
  return { abs, pct, direction: abs > 0 ? 'up' : abs < 0 ? 'down' : 'flat' };
}

/**
 * Whether a change is better or worse depends on the measure: more verified saving is better, more overdue work is worse.
 * A change smaller than `tolerance` counts as unchanged, so noise is not reported as a trend.
 */
export function trendJudgement(delta: number, goodWhen: 'up' | 'down', tolerance = 0): Judgement {
  if (Math.abs(delta) <= tolerance) return 'unchanged';
  return (delta > 0) === (goodWhen === 'up') ? 'better' : 'worse';
}

/** Direction of a whole series: compares the last value with the first. Fewer than two points is flat. */
export function seriesDirection(values: readonly number[], tolerance = 0): Direction {
  if (values.length < 2) return 'flat';
  const d = values[values.length - 1]! - values[0]!;
  return Math.abs(d) <= tolerance ? 'flat' : d > 0 ? 'up' : 'down';
}

/** Words for a direction, so a trend is never shown by an arrow or colour alone (CHT-003). */
export function directionWords(direction: Direction, judgement: Judgement): string {
  if (direction === 'flat') return 'no change';
  return `${direction === 'up' ? 'up' : 'down'}, ${judgement === 'better' ? 'better' : judgement === 'worse' ? 'worse' : 'no change in standing'}`;
}
