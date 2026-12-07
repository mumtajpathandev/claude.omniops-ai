/** Discovery frequency guidance and guardrails (DAT-015, DAT-016, MASTER-PRD Appendix D). */
export const AFREQ: Record<string, number> = {
  'Every minute': 1,
  'Event-driven where the source supports it': 0,
  'Every 5 minutes': 5,
  'Every 15 minutes': 15,
  'Every 30 minutes': 30,
  Hourly: 60,
  'Every 6 hours': 360,
  Daily: 1440,
};
export const EVENT_DRIVEN = 'Event-driven where the source supports it';

/** Calls per hour a tenant may use per connection until the connector declares otherwise. */
export const DEFAULT_CALL_BUDGET = 1500;
export const PAGE_SIZE = 100;

export interface FamilyGuidance { recommended: string; fastestSafeMinutes: number; note: string; eventCapable: boolean }

export const GUIDANCE: Record<string, FamilyGuidance> = {
  repo: { recommended: 'Every 15 minutes', fastestSafeMinutes: 5, eventCapable: true, note: 'Webhooks cover pushes and pull requests; the scheduled read catches what events missed.' },
  k8s: { recommended: EVENT_DRIVEN, fastestSafeMinutes: 1, eventCapable: true, note: 'Watch the cluster API and re-list every 15 minutes to repair missed events.' },
  compute: { recommended: 'Every 15 minutes', fastestSafeMinutes: 5, eventCapable: true, note: 'Cloud describe calls are throttled per account and region; prefer change events.' },
  db: { recommended: 'Hourly', fastestSafeMinutes: 15, eventCapable: false, note: 'Configuration rarely changes; collect health and metrics separately.' },
  storage: { recommended: 'Every 6 hours', fastestSafeMinutes: 60, eventCapable: false, note: 'Listing large buckets is slow and billed; use the provider inventory report.' },
  kafka: { recommended: 'Every 5 minutes', fastestSafeMinutes: 1, eventCapable: true, note: 'Layout changes slowly; consumer lag is a metric read more often.' },
  cache: { recommended: 'Every 15 minutes', fastestSafeMinutes: 5, eventCapable: false, note: 'Settings change rarely; hit rate and evictions come from monitoring.' },
  network: { recommended: 'Hourly', fastestSafeMinutes: 15, eventCapable: false, note: 'Slow-changing; check certificate expiry at least daily.' },
  jobs: { recommended: 'Every 15 minutes', fastestSafeMinutes: 5, eventCapable: true, note: 'Read results as they finish where the scheduler offers events.' },
  incidents: { recommended: EVENT_DRIVEN, fastestSafeMinutes: 1, eventCapable: true, note: 'Time-critical; use webhooks from the incident tool.' },
  costs: { recommended: 'Daily', fastestSafeMinutes: 360, eventCapable: false, note: 'Billing exports are daily.' },
  logs: { recommended: 'Every 5 minutes', fastestSafeMinutes: 1, eventCapable: false, note: 'Volume and cost are the limit; filter at the source.' },
  custom: { recommended: 'Hourly', fastestSafeMinutes: 15, eventCapable: false, note: 'Start hourly and read changes only; go faster only with evidence.' },
};
export const guidanceFor = (family: string): FamilyGuidance => GUIDANCE[family] ?? GUIDANCE['custom']!;

export const minutesLabel = (n: number): string => (n === 1 ? '1 minute' : `${n} minutes`);

export interface FreqCheck { ok: boolean; message: string; callsPerHour: number }

/** Refuse unsafe frequencies with a reason; warn near the budget (DAT-015). */
export function checkFrequency(family: string, frequency: string, expectedCount: number, budget = DEFAULT_CALL_BUDGET): FreqCheck {
  const g = guidanceFor(family);
  const minutes = AFREQ[frequency];
  if (minutes === undefined) return { ok: false, message: `Unknown frequency “${frequency}”.`, callsPerHour: 0 };
  if (minutes === 0) {
    return { ok: true, message: 'Event-driven: changes arrive as they happen. A scheduled reconciliation still runs.', callsPerHour: 0 };
  }
  if (minutes < g.fastestSafeMinutes) {
    return { ok: false, callsPerHour: 0, message: `${frequency} is faster than this source can sustain. The fastest safe interval is every ${minutesLabel(g.fastestSafeMinutes)}. ${g.note}` };
  }
  const calls = Math.ceil(expectedCount / PAGE_SIZE) * (60 / minutes);
  if (calls > budget) {
    return { ok: false, callsPerHour: calls, message: `${frequency} for about ${expectedCount} items needs about ${Math.round(calls)} calls an hour. The safe share is ${budget}. Read less often, or use events.` };
  }
  if (calls > budget * 0.5) {
    return { ok: true, callsPerHour: calls, message: `This uses about ${Math.round(calls)} of ${budget} safe calls an hour. Other collectors share the budget, so runs may be delayed.` };
  }
  return { ok: true, message: '', callsPerHour: calls };
}
