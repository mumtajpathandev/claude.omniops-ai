/* Intelligence group: Commitment coverage (advisory only) and Cost recommendations (a decision queue). OmniOps never buys or changes a commitment. */
import { post } from '../api.js';
import { session, can } from '../session.js';
import { esc, N, usd, pc, ico, head, panel, callout, ledger, tbl, pill, plural, fmtDate, btn, guarded, kv, unknown, seg } from '../util.js';
import { toast, drawer, formDialog } from '../ui.js';
import { sampleStrip } from './command.js';

const KIND = { reservation: 'Reservation', 'savings-plan': 'Savings plan', 'committed-use': 'Committed use' };
const RKIND = { commitment: 'Commitment', rightsize: 'Right-size', idle: 'Idle resource', 'storage-tier': 'Storage tier' };
const RST = { proposed: ['info', 'Proposed'], accepted: ['good', 'Accepted'], deferred: ['warn', 'Deferred'], rejected: ['unk', 'Rejected'], 'handed-out': ['good', 'Handed out'] };
const F = { rec: 'open' };
const CONF = { low: 'Low confidence', medium: 'Medium confidence', high: 'High confidence' };

const commitView = {
  id: 'commit', realm: 'tenant', group: 'Intelligence', label: 'Commitment coverage', icon: 'coins',
  needs: { c: '/v1/commitments' },
  render(d) {
    const c = d.c, s = c.summary || {}, fam = c.families || [], exp = c.expiring || [];
    const ans = s.coveragePct != null ? `${pc(s.coveragePct, 1)} of steady cloud spend is covered by a commitment; ${usd(s.wastedMonthly)} a month of committed spend went unused.` : 'Coverage cannot be measured: there is no steady usage on record.';
    return `${head({ crumb: 'Intelligence', answer: ans, sub: 'Advisory only. OmniOps shows coverage and expiry; buying or renewing happens in your cloud console.' })}${sampleStrip(c)}
    ${ledger([{ label: 'Coverage of steady spend', value: s.coveragePct != null ? pc(s.coveragePct, 1) : 'Unknown', note: `${usd(s.committedMonthly)} committed of ${usd(s.steadyMonthly)} steady a month` }, { label: 'Utilisation', value: s.utilizationPct != null ? pc(s.utilizationPct, 1) : 'Unknown', note: 'Share of committed spend actually used' }, { label: 'Uncovered steady spend', value: usd(s.uncoveredMonthly), note: 'A month, still at on-demand rates' }, { label: 'Committed but unused', value: usd(s.wastedMonthly), note: 'A month' }])}
    ${panel({ title: 'Coverage by family', q: 'Steady usage is the lowest level seen, not the average.', body: tbl({ label: 'Coverage by family', cols: [{ h: 'Family' }, { h: 'Steady a month', num: 1 }, { h: 'Committed', num: 1 }, { h: 'Coverage', num: 1 }, { h: 'Utilisation', num: 1 }, { h: 'Uncovered', num: 1 }, { h: 'Note' }], rows: fam.map((f) => [`<b>${esc(f.family)}</b>`, usd(f.steadyMonthly), usd(f.committedMonthly), f.coveragePct != null ? pc(f.coveragePct, 1) : 'Unknown', f.utilizationPct != null ? pc(f.utilizationPct, 1) : 'Unknown', usd(f.uncoveredMonthly), f.overCommitted ? pill('warn', 'Over-committed') : '']), empty: ['No usage on record', 'Coverage appears once usage is imported.'] }) })}
    ${panel({ title: 'Ending soon', q: 'Commitments ending within 90 days, soonest first.', body: tbl({ label: 'Expiring commitments', cols: [{ h: 'Commitment' }, { h: 'Type' }, { h: 'Ends' }, { h: 'Status' }, { h: 'Utilisation', num: 1 }, { h: 'Advice' }], rows: exp.map((e) => [`<b>${esc(e.family)}</b><span class="sub2">${esc(e.id)}</span>`, KIND[e.kind] || e.kind, fmtDate(e.endDate), e.status === 'lapsed' ? pill('crit', 'Lapsed') : pill('warn', `${e.daysLeft} days left`), e.utilizationPct != null ? pc(e.utilizationPct, 1) : 'Unknown', esc(e.advice)]), empty: ['Nothing ends in the next 90 days', ''] }) })}
    <p class="sm muted">${esc(c.note || '')} <a href="#/costrecs">Open Cost recommendations</a></p>`;
  },
};

function recActions(r, d) {
  const L3 = can('level.L3'), del = can('program.delegate');
  const done = ['rejected', 'handed-out'].includes(r.status) || r.expired;
  if (done) return '<span class="muted sm">' + (r.expired && !['rejected', 'handed-out'].includes(r.status) ? 'Expired. It can be proposed again.' : 'Decided.') + '</span>';
  const out = [];
  if (['proposed', 'deferred'].includes(r.status)) out.push(guarded('Accept', L3, { act: 'rec-accept', id: r.id, sm: 1, quiet: 1, kind: 'primary' }), guarded('Defer', L3, { act: 'rec-defer', id: r.id, sm: 1, quiet: 1 }), guarded('Reject', L3, { act: 'rec-reject', id: r.id, sm: 1, quiet: 1, kind: 'ghost' }));
  if (r.status === 'accepted') out.push(guarded('Hand out as initiative', del, { act: 'rec-init', id: r.id, sm: 1, quiet: 1, kind: 'primary' }));
  return `<div class="rowacts">${out.join(' ')}</div>`;
}
const recsView = {
  id: 'costrecs', realm: 'tenant', group: 'Intelligence', label: 'Cost recommendations', icon: 'spark',
  needs: { r: '/v1/cost-recommendations', t: '/v1/teams' },
  render(d) {
    const rs = d.r.recommendations || [], open = rs.filter((r) => ['proposed', 'deferred', 'accepted'].includes(r.status) && !r.expired);
    const shown = rs.filter((r) => F.rec === 'all' || (F.rec === 'open' && open.includes(r)));
    const L3 = can('level.L3');
    const ans = rs.length ? `${open.length} ${plural(open.length, 'recommendation is', 'recommendations are')} waiting, with an estimated ${usd(d.r.estimatedMonthly)} a month if all were carried out.` : 'There are no cost recommendations yet.';
    return `${head({ crumb: 'Intelligence', answer: ans, sub: 'Every figure is an estimate with its assumptions beside it. A saving becomes real only when billing confirms it in the Cost program.', actions: guarded('Propose a commitment', L3, { act: 'rec-new', icon: 'plus' }) })}${sampleStrip(d.r)}
    ${d.r.label ? `<p class="sm muted">${esc(d.r.label)}</p>` : ''}
    ${panel({ title: 'Recommendations', acts: seg('rec', [['open', 'Waiting'], ['all', 'All']], F.rec), body: tbl({ label: 'Cost recommendations', cols: [{ h: 'Recommendation' }, { h: 'Status' }, { h: 'Estimated a month', num: 1 }, { h: 'Confidence' }, { h: 'Expires' }, { h: '' }], rows: shown.map((r) => [`<button type="button" class="rowlink" data-act="rec-open" data-id="${esc(r.id)}">${esc(r.title)}</button><span class="sub2">${esc(RKIND[r.kind] || r.kind)} · ${esc(r.scope)}</span>`, pill(...(r.expired ? ['unk', 'Expired'] : RST[r.status] || ['neutral', r.status])) + (r.deferredUntil ? `<span class="sub2">until ${fmtDate(r.deferredUntil)}</span>` : ''), `<span class="est">${usd(r.estimate.monthly)}</span><span class="sub2">estimate</span>`, esc(CONF[r.confidence] || r.confidence), fmtDate(r.expiresAt), recActions(r, d)]), empty: rs.length ? ['Nothing is waiting', 'Choose All to see decided ones.'] : ['No recommendations', 'They appear when usage and commitment data are imported.'] }) + (!L3.ok ? `<p class="why">${ico('lock', 14)}<span>${esc(L3.reason)}</span></p>` : '') })}`;
  },
};
const rec = (ctx, id) => ctx.data.r.recommendations.find((x) => x.id === id);
const url = (id, a) => `/v1/cost-recommendations/${encodeURIComponent(id)}/${a}`;
const actions = {
  'rec-open': (t, ctx) => {
    const r = rec(ctx, t.dataset.id);
    drawer(r.title, `${pill(...(RST[r.status] || ['neutral', r.status]))}<p class="sm muted">${esc(RKIND[r.kind] || r.kind)} · ${esc(r.scope)}. Estimate of ${usd(r.estimate.monthly)} a month, ${esc(CONF[r.confidence] || r.confidence).toLowerCase()}.</p>
    <h3>Evidence</h3><ul class="plt-ul">${(r.evidence || []).map((e) => `<li>${esc(e)}</li>`).join('') || '<li class="muted">None recorded</li>'}</ul>
    <h3>Assumptions</h3><ul class="plt-ul">${(r.assumptions || []).map((e) => `<li>${esc(e)}</li>`).join('') || '<li class="muted">None recorded</li>'}</ul>
    <h3>History</h3>${(r.log || []).length ? tbl({ label: 'History', cols: [{ h: 'When' }, { h: 'Who' }, { h: 'What' }, { h: 'Note' }], rows: r.log.map((l) => [fmtDate(l.at), esc(l.by), esc(l.action), esc(l.note || '')]) }) : '<p class="muted">No decisions yet.</p>'}
    <p class="sm muted">OmniOps does not buy, renew or change anything. Carrying this out happens in your cloud console.</p>`);
  },
  'rec-accept': (t, ctx) => formDialog({ title: 'Accept this recommendation', fields: [{ id: 'why', label: 'Reason', type: 'textarea', hint: 'Optional. Kept in the history.' }], confirm: 'Accept', onSubmit: async (v) => { await post(url(t.dataset.id, 'accept'), v.why ? { reason: v.why } : {}); toast('Accepted. You can now hand it out as an initiative.'); await ctx.refresh(); } }),
  'rec-defer': (t, ctx) => formDialog({ title: 'Defer this recommendation', fields: [{ id: 'until', label: 'Decide again on', type: 'date', required: 'Choose a date.' }, { id: 'why', label: 'Reason', type: 'textarea' }], confirm: 'Defer', onSubmit: async (v) => { await post(url(t.dataset.id, 'defer'), { until: v.until, ...(v.why ? { reason: v.why } : {}) }); toast('Deferred.'); await ctx.refresh(); } }),
  'rec-reject': (t, ctx) => formDialog({ title: 'Reject this recommendation', fields: [{ id: 'why', label: 'Reason', type: 'textarea', required: 'A rejection needs a reason.' }], confirm: 'Reject', kind: 'danger', onSubmit: async (v) => { await post(url(t.dataset.id, 'reject'), { reason: v.why }); toast('Rejected.'); await ctx.refresh(); } }),
  'rec-init': (t, ctx) => {
    const teams = (ctx.data.t.teams || []).map((x) => [x.name, x.name]);
    formDialog({ title: 'Hand out as a cost initiative', intro: '<p class="sm muted">Creates an initiative in the Cost program for the team you choose. It starts as proposed.</p>', fields: [{ id: 'team', label: 'Team', type: 'select', options: teams.length ? teams : [['', 'No teams yet']], required: 'Choose a team.' }], confirm: 'Create initiative',
      onSubmit: async (v) => { await post(url(t.dataset.id, 'create-initiative'), { team: v.team }); toast('Initiative created in the Cost program.'); await ctx.refresh(); } });
  },
  'rec-new': (t, ctx) => formDialog({ title: 'Propose a commitment', intro: '<p class="sm muted">The server checks the numbers against real usage and refuses a commitment that is already covered or has no usage behind it.</p>', fields: [
    { id: 'family', label: 'Family (for example compute)', required: 'Name the family.' }, { id: 'kind', label: 'Type', type: 'select', options: Object.entries(KIND) },
    { id: 'term', label: 'Term', type: 'select', options: [['12', '12 months'], ['36', '36 months']] }, { id: 'pay', label: 'Payment', type: 'select', options: [['no-upfront', 'No upfront'], ['partial-upfront', 'Partial upfront'], ['all-upfront', 'All upfront']] },
    { id: 'commit', label: 'Monthly commitment (US dollars)', type: 'number', min: 1, step: '1', required: 'Enter the monthly amount.' }, { id: 'disc', label: 'Discount against on-demand (percent)', type: 'number', min: 0, step: '0.1', required: 'Enter the discount you were quoted.' }, { id: 'why', label: 'Why', type: 'textarea' }], confirm: 'Propose',
    onSubmit: async (v) => { await post('/v1/cost-recommendations', { family: v.family, kind: v.kind, termMonths: Number(v.term), payment: v.pay, monthlyCommit: Number(v.commit), discountPct: Number(v.disc), ...(v.why ? { why: v.why } : {}) }); toast('Recommendation added.'); await ctx.refresh(); } }),
};
export const intelViews = [commitView, recsView];
export const intelActions = actions;
