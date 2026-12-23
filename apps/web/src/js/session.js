/* The signed-in identity as /v1/me reports it. Client checks only decide whether a button looks enabled and what it says; the server decides every request. */
export const session = { me: null };
const RANK = { L1: 1, L2: 2, L3: 3, L4: 4, L5: 5 };
export const rank = () => (session.me && RANK[session.me.level]) || 0;
const who = () => (session.me ? `You are ${session.me.level || 'signed in'}${session.me.roles && session.me.roles.length ? ' with ' + session.me.roles.join(', ') : ''}.` : '');
const WHY = {
  'program.delegate': () => `Handing out cost-saving work needs level L4 or above, or the tenant administrator role. ${who()}`,
  'program.confirm': () => `Confirming a verified saving needs an L5 who does not own the initiative. ${who()}`,
  'team.edit': () => `Changing a team or an owner needs level L4 or above, or the tenant administrator role. ${who()}`,
  'team.confirm': () => `Only the team\u2019s lead, someone at L4 or above, or a tenant administrator can confirm a team or an owner. ${who()}`,
  'level.L3': () => `Deciding on a cost recommendation needs level L3 or above. ${who()}`,
  'platform.tenants.create': () => 'Creating a tenant needs the platform administrator role.',
};
export function can(action, extra) {
  const me = session.me;
  if (!me) return { ok: false, reason: 'Sign in first.' };
  if (action === 'level.L3') return rank() >= 3 ? { ok: true } : { ok: false, reason: WHY[action]() };
  if (extra === 'or-self') return { ok: true };
  const p = me.permissions || {};
  return p[action] ? { ok: true } : { ok: false, reason: (WHY[action] || (() => `Your role does not allow this (${action}).`))() };
}
export const setMe = (m) => { session.me = m; };
