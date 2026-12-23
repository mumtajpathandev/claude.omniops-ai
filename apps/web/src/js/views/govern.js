/* Governance group: Cost program (PRG), Tier compliance (TIR), Ownership and tagging (OWN). Reads and writes go to the API; the server's answer is final. */
import { post } from '../api.js';
import { session, can } from '../session.js';
import { esc, N, usd, pc, ico, head, panel, callout, ledger, tbl, pill, plural, fmtDate, btn, guarded, kv, seg, unknown, csvText, download } from '../util.js';
import { toast, drawer, formDialog, confirmDialog } from '../ui.js';
import { sampleStrip, tierMeter } from './command.js';

const KINDS = [['stale', 'Retire stale assets'], ['rightsize', 'Right-size'], ['commitment', 'Commitment coverage'], ['other', 'Other']];
const STATUS = { proposed: ['neutral', 'Proposed'], assigned: ['info', 'Handed out'], 'in-progress': ['info', 'In progress'], delivered: ['warn', 'Delivered, not verified'], verified: ['good', 'Verified'], cancelled: ['unk', 'Cancelled'] };
const F = { prog: 'open', tierN: 'all', team: 'all', verdict: 'all', own: 'attention' };
const personName = (people, id) => { const p = (people || []).find((x) => x.id === id); return p ? p.name : id ? id : null; };

/* ---------- Cost program ---------- */
function initActions(i, d, me) {
  const owner = i.ownerId && i.ownerId === me.id, mgr = can('program.delegate');
  const adv = owner || mgr.ok ? { ok: true } : { ok: false, reason: 'Only the owner of this initiative, or someone who can hand out work, can update its progress.' };
  const out = [];
  if (['proposed', 'assigned'].includes(i.status)) out.push(guarded('Hand out', mgr, { act: 'init-delegate', id: i.id, sm: 1, quiet: 1 }));
  if (i.status === 'assigned') out.push(guarded('Start', adv, { act: 'init-start', id: i.id, sm: 1, quiet: 1 }));
  if (i.status === 'in-progress') out.push(guarded('Mark delivered', adv, { act: 'init-deliver', id: i.id, sm: 1, quiet: 1 }));
  if (i.status === 'delivered') {
    const c = can('program.confirm'); const self = i.ownerId === me.id;
    out.push(guarded('Confirm saving', self ? { ok: false, reason: 'You own this initiative, so someone else must confirm its saving.' } : c, { act: 'init-verify', id: i.id, sm: 1, quiet: 1, kind: 'primary' }));
  }
  if (!['verified', 'cancelled'].includes(i.status)) out.push(guarded('Cancel', adv, { act: 'init-cancel', id: i.id, sm: 1, quiet: 1, kind: 'ghost' }));
  return out.join(' ');
}
const programView = {
  id: 'programs', realm: 'tenant', group: 'Governance', label: 'Cost program', icon: 'coins',
  needs: { init: '/v1/initiatives', roll: '/v1/program/rollup', people: '/v1/people', teams: '/v1/teams' },
  render(d) {
    const me = session.me, r = d.roll, list = d.init.initiatives || [], people = d.people.people || [];
    const shown = list.filter((i) => F.prog === 'all' || (F.prog === 'open' && !['verified', 'cancelled'].includes(i.status)) || (F.prog === 'overdue' && i.overdue) || (F.prog === 'mine' && i.ownerId === me.id));
    const answer = list.length ? `${usd(r.verified)} a month of the ${usd(r.target)} target saving is verified; ${r.overdue} ${plural(r.overdue, 'initiative is', 'initiatives are')} overdue.` : 'No cost-saving initiatives exist yet.';
    const rows = shown.map((i) => {
      const [k, l] = STATUS[i.status] || ['neutral', i.status];
      return [`<b>${esc(i.title)}</b><span class="sub2">${esc(KINDS.find((x) => x[0] === i.kind)?.[1] || i.kind)} · ${esc(i.team || 'No team')}</span>`,
        pill(k, l) + (i.overdue ? ' ' + pill('crit', 'Overdue') : ''),
        unknown(personName(people, i.ownerId)), i.dueDate ? fmtDate(i.dueDate) : '<span class="muted">Not set</span>',
        usd(i.targetMonthly), i.verifiedMonthly != null ? usd(i.verifiedMonthly) : '<span class="muted">Not yet verified</span>', `<div class="rowacts">${initActions(i, d, me)}</div>`];
    });
    const mgr = can('program.delegate');
    return `${head({ crumb: 'Governance', answer, sub: 'Verified saving is confirmed against a billing report. Targets are estimates. The two are never added together.', actions: guarded('New initiative', mgr, { act: 'init-new', kind: 'primary', icon: 'plus' }) })}
    ${sampleStrip(d.init)}
    ${ledger([{ label: 'Verified saving a month', value: usd(r.verified), note: 'Confirmed against billing' }, { label: 'Target a month', value: usd(r.target), note: 'Estimate, not yet saved' }, { label: 'In flight', value: N(r.inFlight), note: `${plural(r.inFlight, 'initiative')} handed out, in progress or delivered; ${r.open} proposed and waiting` }, { label: 'Overdue', value: N(r.overdue), note: 'Past their due date and not verified' }])}
    ${panel({ title: 'Initiatives', q: 'Hand work out, update progress, then have an L5 who is not the owner confirm the saving.', acts: seg('prog', [['open', 'Open'], ['overdue', 'Overdue'], ['mine', 'Mine'], ['all', 'All']], F.prog), body: tbl({ label: 'Initiatives', cols: [{ h: 'Initiative' }, { h: 'Status' }, { h: 'Owner' }, { h: 'Due' }, { h: 'Target a month', num: 1 }, { h: 'Verified a month', num: 1 }, { h: '' }], rows, empty: list.length ? ['Nothing matches this filter', 'Choose All to see every initiative.'] : ['No initiatives yet', mgr.ok ? 'Use New initiative to start one.' : 'Someone who can hand out work (L4 or above) creates them.'] }) })}`;
  },
};
const byId = (ctx, id) => (ctx.data.init.initiatives || []).find((x) => x.id === id);
const mutate = async (ctx, path, body, msg) => { await post(path, body); toast(msg); await ctx.refresh(); };
const GA = {
  'seg': (t, ctx) => { F[t.dataset.k] = t.dataset.v; ctx.repaint(); },
  'init-new': (t, ctx) => {
    const teams = (ctx.data.teams.teams || []).map((x) => [x.name, x.name]);
    formDialog({ title: 'New cost-saving initiative', fields: [
      { id: 'title', label: 'Title', required: 'Give the initiative a title.' },
      { id: 'kind', label: 'Kind', type: 'select', options: KINDS },
      { id: 'team', label: 'Team', type: 'select', options: teams.length ? teams : [['', 'No teams yet']], hint: 'The team that will own the saving.' },
      { id: 'target', label: 'Target saving a month (US dollars)', type: 'number', min: 1, step: '1', required: 'Enter an estimated monthly saving above zero.', hint: 'An estimate. It becomes a verified saving only after billing confirms it.' },
      { id: 'note', label: 'Note', type: 'textarea' }], confirm: 'Create initiative',
    onSubmit: async (v) => { await post('/v1/initiatives', { title: v.title, kind: v.kind, team: v.team, targetMonthly: Number(v.target), ...(v.note ? { note: v.note } : {}) }); toast('Initiative created. Hand it out to an owner next.'); await ctx.refresh(); } });
  },
  'init-delegate': (t, ctx) => {
    const i = byId(ctx, t.dataset.id), people = (ctx.data.people.people || []).filter((p) => p.status !== 'left');
    formDialog({ title: 'Hand out: ' + i.title, intro: '<p class="sm muted">The owner becomes responsible for delivering the saving. Nothing is changed in your cloud accounts.</p>', fields: [
      { id: 'owner', label: 'Owner', type: 'select', options: [['', 'Choose a person'], ...people.map((p) => [p.id, p.name + (p.team ? ' · ' + p.team : '')])], required: 'Choose who will own this initiative.' },
      { id: 'due', label: 'Due date', type: 'date', required: 'Choose a due date.' }], confirm: 'Hand out',
    onSubmit: async (v) => { await post(`/v1/initiatives/${encodeURIComponent(i.id)}/delegate`, { ownerId: v.owner, dueDate: v.due }); toast('Handed out.'); await ctx.refresh(); } });
  },
  'init-start': (t, ctx) => mutate(ctx, `/v1/initiatives/${encodeURIComponent(t.dataset.id)}/advance`, { to: 'in-progress' }, 'Marked in progress.'),
  'init-deliver': (t, ctx) => mutate(ctx, `/v1/initiatives/${encodeURIComponent(t.dataset.id)}/advance`, { to: 'delivered' }, 'Marked delivered. An L5 who is not the owner can now confirm the saving.'),
  'init-cancel': (t, ctx) => { const i = byId(ctx, t.dataset.id); confirmDialog({ title: 'Cancel this initiative?', body: `<p>${esc(i.title)} will be cancelled. It stays in the history. This does not change any cloud resource.</p>`, confirm: 'Cancel initiative', kind: 'danger', onConfirm: async () => { await post(`/v1/initiatives/${encodeURIComponent(i.id)}/advance`, { to: 'cancelled' }); toast('Initiative cancelled.'); await ctx.refresh(); } }); },
  'init-verify': (t, ctx) => {
    const i = byId(ctx, t.dataset.id);
    formDialog({ title: 'Confirm saving: ' + i.title, intro: `<p class="sm muted">A saving is verified only when a billing report shows it. Target was ${usd(i.targetMonthly)} a month.</p>`, fields: [
      { id: 'src', label: 'Billing report that shows it', required: 'Name the billing report, for example the cloud billing export and month.' },
      { id: 'amt', label: 'Measured saving a month (US dollars)', type: 'number', min: 0, step: '1', required: 'Enter the measured monthly saving.' }], confirm: 'Confirm saving',
    onSubmit: async (v) => { await post(`/v1/initiatives/${encodeURIComponent(i.id)}/verify`, { billingSource: v.src, measuredMonthly: Number(v.amt) }); toast('Saving verified.'); await ctx.refresh(); } });
  },
};

/* ---------- Tier compliance ---------- */
const TIERN = ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3'];
const VERD = { meets: ['good', 'Meets standard'], fails: ['crit', 'Fails standard'], unproven: ['unk', 'Not proven'] };
const tiersView = {
  id: 'tiers', realm: 'tenant', group: 'Governance', label: 'Tier compliance', icon: 'shield',
  needs: { s: '/v1/systems', std: '/v1/tiers/standard' },
  render(d) {
    const s = d.s, all = s.systems || [], t01 = all.filter((x) => x.tier <= 1), meets = t01.filter((x) => x.verdict === 'meets').length;
    const teams = [...new Set(all.map((x) => x.team).filter(Boolean))].sort();
    const shown = all.filter((x) => (F.tierN === 'all' || String(x.tier) === F.tierN) && (F.team === 'all' || x.team === F.team) && (F.verdict === 'all' || x.verdict === F.verdict));
    const ans = t01.length ? `${meets} of ${t01.length} Tier 0 and Tier 1 systems meet their standard; ${t01.filter((x) => x.verdict === 'fails').length} fail and ${t01.filter((x) => x.verdict === 'unproven').length} are not proven.` : all.length ? `${all.length} ${plural(all.length, 'system is', 'systems are')} tiered; none is Tier 0 or Tier 1.` : 'No tiered systems have been imported yet.';
    const roll = (s.rollup || []).filter((r) => r.systems > 0);
    return `${head({ crumb: 'Governance', answer: ans, sub: 'A system meets its tier only when every criterion is proven. A missing record is \u201cnot proven\u201d, never a pass.' })}${sampleStrip(s)}
    ${panel({ title: 'Roll-up by tier', q: 'Green meets, hatched is not proven, red fails.', body: tbl({ label: 'Tier roll-up', cols: [{ h: 'Tier' }, { h: 'Systems', num: 1 }, { h: 'Meeting', num: 1 }, { h: 'Share' }, { h: 'Not proven', num: 1 }, { h: 'Failing', num: 1 }], rows: roll.map((r) => [`<b>${TIERN[r.tier]}</b>`, N(r.systems), N(r.meeting) + ` (${pc(r.pct)})`, tierMeter(r), N(r.unproven), N(r.failing)]), empty: ['No tiered systems', 'Import systems with a criticality (Bulk uploads).'] }) })}
    ${panel({ title: 'Runbook coverage', q: 'A runbook counts as in date when reviewed within its tier\u2019s limit.', body: tbl({ label: 'Runbook coverage', cols: [{ h: 'Tier' }, { h: 'Systems', num: 1 }, { h: 'With a runbook', num: 1 }, { h: 'In date', num: 1 }], rows: (s.runbookCoverage || []).filter((r) => r.systems > 0).map((r) => [`<b>${TIERN[r.tier]}</b>`, N(r.systems), N(r.withRunbook), N(r.inDate)]), empty: ['No runbook records', ''] }) })}
    ${panel({ title: 'Systems', q: 'Open a system to see each criterion with its evidence and who fixes it.', acts: `<label class="vh" for="f-tier">Tier</label><select id="f-tier" data-input="tierf" data-k="tierN"><option value="all">All tiers</option>${[0, 1, 2, 3].map((n) => `<option value="${n}" ${F.tierN === String(n) ? 'selected' : ''}>${TIERN[n]}</option>`).join('')}</select>
      <label class="vh" for="f-team">Team</label><select id="f-team" data-input="tierf" data-k="team"><option value="all">All teams</option>${teams.map((x) => `<option ${F.team === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <label class="vh" for="f-verdict">Result</label><select id="f-verdict" data-input="tierf" data-k="verdict"><option value="all">Any result</option>${Object.entries(VERD).map(([k, v]) => `<option value="${k}" ${F.verdict === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select>`,
      body: `<p class="sm muted" role="status" aria-live="polite">${shown.length} of ${all.length} systems shown.</p>` + tbl({ label: 'Systems', cols: [{ h: 'System' }, { h: 'Tier' }, { h: 'Team' }, { h: 'Owner' }, { h: 'Result' }, { h: 'Gaps', num: 1 }, { h: 'Cost a month', num: 1 }], rows: shown.map((x) => { const bad = (x.checks || []).filter((c) => c.status !== 'pass').length; return [`<button type="button" class="rowlink" data-act="sys-open" data-id="${esc(x.id)}">${esc(x.name)}</button>`, TIERN[x.tier], unknown(x.team), unknown(x.owner), pill(...VERD[x.verdict] || ['neutral', x.verdict]), N(bad), usd(x.cost)]; }), empty: ['No systems match', 'Clear a filter to see more.'] }) })}
    ${panel({ title: 'The standard for each tier', q: 'What a system must show to meet its tier.', body: (d.std.tiers || []).map((t) => `<details><summary><b>${esc(t.name || TIERN[t.tier])}</b> · ${esc(t.meaning || '')}</summary><ul class="plt-ul">${t.criteria.map((c) => `<li>${esc(c.label)}${c.maxDays != null ? ` (within ${c.maxDays} days)` : ''}</li>`).join('')}</ul></details>`).join('') || '<p class="muted">Not available.</p>' })}`;
  },
};
const TA = {
  'in:tierf': (t, ctx) => { F[t.dataset.k] = t.value; ctx.repaint(); },
  'sys-open': (t, ctx) => {
    const x = ctx.data.s.systems.find((y) => y.id === t.dataset.id); if (!x) return;
    const ico2 = { pass: ['good', 'Pass'], fail: ['crit', 'Fail'], unknown: ['unk', 'Not proven'] };
    drawer(x.name, `<p>${pill(...VERD[x.verdict] || ['neutral', x.verdict])} <span class="muted">${TIERN[x.tier]} · ${esc(x.team || 'No team')}</span></p>
    ${kv([['Owner', unknown(x.owner)], ['Cost a month', usd(x.cost)], ['Runbook', unknown(x.runbook)]])}
    <h3>Criteria</h3>${tbl({ label: 'Criteria', cols: [{ h: 'Criterion' }, { h: 'Result' }, { h: 'Evidence' }], rows: (x.checks || []).map((c) => [`<b>${esc(c.label)}</b>`, pill(...(ico2[c.status] || ['neutral', c.status])), esc(c.detail || '')]) })}
    <p class="sm muted">Who fixes a gap: the system\u2019s owner${x.owner ? ' (' + esc(x.owner) + ')' : ', once one is assigned (see Ownership and tagging)'}.</p>`);
  },
};

/* ---------- Ownership ---------- */
const OWNS = { confirmed: ['good', 'Confirmed'], unconfirmed: ['warn', 'Not confirmed'], unowned: ['crit', 'No owner'] };
const ownershipView = {
  id: 'ownership', realm: 'tenant', group: 'Governance', label: 'Ownership and tagging', icon: 'user',
  needs: { o: '/v1/ownership', people: '/v1/people' },
  render(d) {
    const o = d.o, items = o.items || [], cov = o.coverage || {}, un = o.unownedSpend || {}, tg = o.tags || {};
    const need = items.filter((i) => i.ownerStatus !== 'confirmed'), shown = F.own === 'all' ? items : need;
    const order = (a, b) => (a.ownerStatus === 'unowned' ? 0 : 1) - (b.ownerStatus === 'unowned' ? 0 : 1) || a.tier - b.tier || b.cost - a.cost;
    const ans = items.length ? `${pc(cov.pct)} of systems have a confirmed owner; ${usd(un.amount)} a month of system spend has none.` : 'Ownership cannot be measured yet: no systems have been imported.';
    const miss = Object.entries(tg.missingByTag || {}).sort((a, b) => b[1] - a[1]);
    const ct = can('team.confirm'), ce = can('team.edit');
    return `${head({ crumb: 'Governance', answer: ans, sub: 'An owner is confirmed when someone accountable says so. A name alone is not proof.' })}${sampleStrip(o)}
    ${ledger([{ label: 'Ownership coverage', value: pc(cov.pct), note: `${cov.covered ?? 0} of ${cov.total ?? 0} systems` }, { label: 'Required-tag coverage', value: tg.total ? pc(tg.pct) : 'Unknown', note: miss.length ? `Most often missing: ${esc(miss[0][0])}` : tg.total ? 'All tags present' : 'No tag records' }, { label: 'Unowned spend a month', value: usd(un.amount), note: `${un.count ?? 0} systems, ${pc(un.pct)} of system spend` }, { label: 'Critical with no owner', value: N((o.orphanedCritical || []).length), note: 'Tier 0 and Tier 1 systems that fail their standard' }])}
    ${panel({ title: 'Fix list', q: 'Unowned first, then by tier, then by cost.', acts: seg('own', [['attention', 'Needs attention'], ['all', 'All systems']], F.own), body: tbl({ label: 'Ownership fix list', cols: [{ h: 'System' }, { h: 'Tier' }, { h: 'Team' }, { h: 'Owner' }, { h: 'Status' }, { h: 'Cost a month', num: 1 }, { h: '' }], rows: shown.slice().sort(order).map((i) => [`<b>${esc(i.name)}</b>${(o.orphanedCritical || []).includes(i.id) ? '<span class="sub2">Fails its tier standard: no owner</span>' : ''}`, 'Tier ' + i.tier, unknown(i.team), unknown(i.owner), pill(...(OWNS[i.ownerStatus] || ['neutral', i.ownerStatus])), usd(i.cost),
        `<div class="rowacts">${i.ownerStatus === 'unconfirmed' ? guarded('Confirm owner', ct, { act: 'own-confirm', id: i.id, sm: 1, quiet: 1 }) : ''}${i.ownerStatus === 'unowned' ? guarded('Assign owner', ce, { act: 'own-assign', id: i.id, sm: 1, quiet: 1 }) : ''}</div>`]), empty: items.length ? ['Every system has a confirmed owner', ''] : ['Nothing to show', 'Import systems to measure ownership.'] }) + (!ct.ok || !ce.ok ? `<p class="why">${ico('lock', 14)}<span>${esc(!ct.ok ? ct.reason : ce.reason)}</span></p>` : '') })}`;
  },
};
const OA = {
  'own-confirm': async (t, ctx) => { await post(`/v1/ownership/${encodeURIComponent(t.dataset.id)}/confirm`, {}); toast('Owner confirmed.'); await ctx.refresh(); },
  'own-assign': (t, ctx) => {
    const i = ctx.data.o.items.find((x) => x.id === t.dataset.id), people = (ctx.data.people.people || []).filter((p) => p.status !== 'left');
    formDialog({ title: 'Assign an owner: ' + i.name, fields: [{ id: 'owner', label: 'Owner', type: 'select', options: [['', 'Choose a person'], ...people.map((p) => [p.name, p.name + (p.team ? ' · ' + p.team : '')])], required: 'Choose an owner.' }], confirm: 'Assign owner',
      onSubmit: async (v) => { await post(`/v1/ownership/${encodeURIComponent(i.id)}/assign`, { owner: v.owner }); toast('Owner assigned. They still need to confirm it.'); await ctx.refresh(); } });
  },
};

export const governViews = [programView, tiersView, ownershipView];
export const governActions = { ...GA, ...TA, ...OA };
