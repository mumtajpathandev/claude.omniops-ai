/**
 * Cost-reduction program: initiatives that are handed out, tracked and verified (MASTER-PRD PRG-001 to PRG-008).
 * A saving counts as realized only at `verified`, confirmed against billing by someone other than the owner (FIN-003).
 */
export type InitiativeStatus = 'proposed' | 'assigned' | 'in-progress' | 'delivered' | 'verified' | 'cancelled';

export interface Initiative {
  id: string; title: string; kind: 'stale' | 'rightsize' | 'commitment' | 'other'; team: string;
  /** Owner of the work; null until handed out. */
  ownerId: string | null; dueDate: string | null;
  targetMonthly: number; verifiedMonthly: number | null;
  status: InitiativeStatus; billingSource?: string; note?: string;
}

const NEXT: Record<InitiativeStatus, InitiativeStatus[]> = {
  proposed: ['assigned', 'cancelled'], assigned: ['in-progress', 'proposed', 'cancelled'], 'in-progress': ['delivered', 'cancelled'],
  delivered: ['verified', 'in-progress'], verified: [], cancelled: ['proposed'],
};

export type ProgramResult = { ok: true; initiative: Initiative } | { ok: false; code: string; message: string };
const fail = (code: string, message: string): ProgramResult => ({ ok: false, code, message });

export function delegate(i: Initiative, ownerId: string, dueDate: string): ProgramResult {
  if (!ownerId) return fail('OWNER_REQUIRED', 'Choose who will do the work.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return fail('DATE_REQUIRED', 'Choose a due date.');
  if (!NEXT[i.status].includes('assigned')) return fail('BAD_STATE', `An initiative that is ${i.status} cannot be handed out.`);
  return { ok: true, initiative: { ...i, ownerId, dueDate, status: 'assigned' } };
}

export function advance(i: Initiative, to: 'in-progress' | 'delivered' | 'cancelled'): ProgramResult {
  if (!NEXT[i.status].includes(to)) return fail('BAD_STATE', `An initiative that is ${i.status} cannot move to ${to}.`);
  if (!i.ownerId) return fail('OWNER_REQUIRED', 'Hand it to an owner first.');
  return { ok: true, initiative: { ...i, status: to } };
}

/** Confirm the saving. Needs the billing source and the measured monthly saving; the figure is never taken on trust (FIN-003, PRN-013). */
export function verify(i: Initiative, confirmedBy: string, billingSource: string, measuredMonthly: number): ProgramResult {
  if (i.status !== 'delivered') return fail('BAD_STATE', 'Only delivered work can be verified.');
  if (confirmedBy === i.ownerId) return fail('SELF_APPROVAL', 'The owner cannot confirm their own saving.');
  if (!billingSource.trim()) return fail('SOURCE_REQUIRED', 'Name the billing report that shows the reduction.');
  if (!Number.isFinite(measuredMonthly) || measuredMonthly < 0) return fail('AMOUNT_INVALID', 'Enter the measured monthly saving, zero or more.');
  return { ok: true, initiative: { ...i, status: 'verified', verifiedMonthly: measuredMonthly, billingSource: billingSource.trim() } };
}

export interface ProgramRollup { target: number; verified: number; inFlight: number; open: number; overdue: number; byTeam: { team: string; target: number; verified: number; initiatives: number; overdue: number }[] }

/** Target is what is promised (not cancelled); verified is what billing confirmed. Estimates and verified amounts are never added (PRN-013). */
export function programRollup(list: Initiative[], today: string): ProgramRollup {
  const live = list.filter((i) => i.status !== 'cancelled');
  const late = (i: Initiative) => i.status !== 'verified' && i.dueDate !== null && i.dueDate < today;
  const teams = [...new Set(live.map((i) => i.team))].sort();
  return {
    target: live.reduce((a, i) => a + i.targetMonthly, 0),
    verified: live.reduce((a, i) => a + (i.status === 'verified' ? (i.verifiedMonthly ?? 0) : 0), 0),
    inFlight: live.filter((i) => ['assigned', 'in-progress', 'delivered'].includes(i.status)).length,
    open: live.filter((i) => i.status === 'proposed').length,
    overdue: live.filter(late).length,
    byTeam: teams.map((team) => {
      const t = live.filter((i) => i.team === team);
      return { team, initiatives: t.length, target: t.reduce((a, i) => a + i.targetMonthly, 0), verified: t.reduce((a, i) => a + (i.status === 'verified' ? (i.verifiedMonthly ?? 0) : 0), 0), overdue: t.filter(late).length };
    }),
  };
}
