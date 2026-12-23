/* People group: People directory (PPL, read only), Teams with team data health (TEAM). */
import { post } from '../api.js';
import { session, can } from '../session.js';
import { esc, N, usd, ico, head, panel, callout, ledger, tbl, pill, plural, fmtDate, ago, btn, guarded, kv, unknown, csvText, download, $ } from '../util.js';
import { toast, drawer, formDialog } from '../ui.js';
import { sampleStrip } from './command.js';

const P = { q: '', status: 'all', sort: 'name' };
const name = (people, id) => (people.find((p) => p.id === id) || {}).name || null;
const PST = { active: ['good', 'Active'], 'on-leave': ['warn', 'On leave'], left: ['unk', 'Has left'] };

const peopleView = {
  id: 'people', realm: 'tenant', group: 'People', label: 'People directory', icon: 'user',
  needs: { p: '/v1/people', t: '/v1/teams' },
  render(d) {
    const all = d.p.people || [], q = P.q.trim().toLowerCase();
    const left = all.filter((x) => x.status === 'left'), onTeam = new Set((d.t.teams || []).flatMap((t) => t.memberIds));
    const leftOn = left.filter((x) => onTeam.has(x.id)).length;
    let rows = all.filter((x) => (P.status === 'all' || x.status === P.status) && (!q || [x.name, x.email, x.title, x.team, x.city].some((v) => (v || '').toLowerCase().includes(q))));
    const key = { name: (x) => x.name, team: (x) => x.team, level: (x) => x.level, title: (x) => x.title }[P.sort];
    rows = rows.slice().sort((a, b) => { const x = key(a), y = key(b); if (x == null || x === '') return y == null || y === '' ? 0 : 1; if (y == null || y === '') return -1; return String(x).localeCompare(String(y), undefined, { numeric: true }); });
    const ans = all.length ? `${N(all.length)} ${plural(all.length, 'person is', 'people are')} in the directory; ${leftOn} who ${plural(leftOn, 'has', 'have')} left ${plural(leftOn, 'is', 'are')} still on a team.` : 'The directory is empty.';
    return `${head({ crumb: 'People', answer: ans, sub: 'Work facts only: name, work email, title, team, level. Where a fact is missing it says Unknown.' })}${sampleStrip(d.p)}
    ${panel({ title: 'Directory', acts: btn('Export CSV', { act: 'ppl-export', sm: 1, icon: 'download' }), body: `<div class="filters"><label class="vh" for="p-q">Search people</label><input id="p-q" type="search" data-input="pq" placeholder="Search name, email, title, team" value="${esc(P.q)}" autocomplete="off">
      <label class="vh" for="p-s">Status</label><select id="p-s" data-input="ps"><option value="all">Any status</option>${Object.entries(PST).map(([k, v]) => `<option value="${k}" ${P.status === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select>
      <label class="vh" for="p-o">Sort by</label><select id="p-o" data-input="po">${[['name', 'Name'], ['team', 'Team'], ['level', 'Level'], ['title', 'Title']].map(([k, l]) => `<option value="${k}" ${P.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="muted sm" role="status" aria-live="polite">${rows.length === all.length ? `${all.length} ${plural(all.length, 'person', 'people')}` : `${rows.length} of ${all.length} people`}</span></div>` +
      tbl({ label: 'People directory', cols: [{ h: 'Name' }, { h: 'Title' }, { h: 'Team' }, { h: 'Level' }, { h: 'Status' }, { h: 'City' }], rows: rows.map((x) => [`<button type="button" class="rowlink" data-act="ppl-open" data-id="${esc(x.id)}">${esc(x.name)}</button><span class="sub2">${esc(x.email)}</span>`, unknown(x.title), unknown(x.team), unknown(x.level), pill(...(PST[x.status] || ['neutral', x.status])), unknown(x.city)]), empty: ['No one matches', 'Clear the search or status to see more.'] }) })}`;
  },
};
const peopleActions = {
  'in:pq': (t, ctx) => { P.q = t.value; ctx.repaint(); }, 'in:ps': (t, ctx) => { P.status = t.value; ctx.repaint(); }, 'in:po': (t, ctx) => { P.sort = t.value; ctx.repaint(); },
  'ppl-export': (t, ctx) => { const d = ctx.data.p; download('omniops-people' + (d.sample ? '-SAMPLE' : '') + '.csv', csvText([['Name', 'Email', 'Title', 'Team', 'Level', 'Status', 'City'], ...d.people.map((x) => [x.name, x.email, x.title ?? 'Unknown', x.team ?? 'Unknown', x.level ?? 'Unknown', x.status, x.city ?? 'Unknown'])])); toast('Downloaded the people list.'); },
  'ppl-open': (t, ctx) => {
    const people = ctx.data.p.people, x = people.find((y) => y.id === t.dataset.id); if (!x) return;
    const teams = (ctx.data.t.teams || []).filter((tm) => tm.memberIds.includes(x.id)).map((tm) => tm.name);
    drawer(x.name, `${pill(...(PST[x.status] || ['neutral', x.status]))}${kv([['Title', unknown(x.title)], ['Work email', esc(x.email)], ['City', unknown(x.city)], ['Manager', unknown(name(people, x.managerId))], ['Level', unknown(x.level)], ['Team', unknown(x.team)], ['On teams', teams.length ? esc(teams.join(', ')) : '<span class="muted">None</span>']])}<p class="sm muted">Read only. The directory comes from the identity provider.</p>`);
  },
};

/* ---------- Teams ---------- */
const FKIND = { 'team-without-lead': 'No lead', 'single-member-team': 'One member', 'member-left': 'Member has left', 'member-not-in-directory': 'Member not in directory', 'duplicate-teams': 'Possible duplicate', 'person-on-many-teams': 'On many teams', 'no-on-call': 'No on-call', 'team-without-systems': 'No systems', 'team-missing-in-source': 'Missing in a source', 'field-disagreement': 'Sources disagree' };
function ordered(teams) {
  const kids = (id) => teams.filter((t) => (t.parentTeamId || null) === id), out = [], seen = new Set();
  const walk = (t, depth) => { if (seen.has(t.id)) return; seen.add(t.id); out.push([t, depth]); kids(t.id).forEach((c) => walk(c, depth + 1)); };
  teams.filter((t) => !t.parentTeamId || !teams.some((x) => x.id === t.parentTeamId)).forEach((t) => walk(t, 0));
  teams.forEach((t) => walk(t, 0));
  return out;
}
const confPill = (c) => (c.overdue ? pill('crit', c.daysOverdue > 0 ? `Overdue by ${c.daysOverdue} ${plural(c.daysOverdue, 'day')}` : 'Confirmation due now') : c.last ? pill(c.last.result === 'corrected' ? 'info' : 'good', `${c.last.result === 'corrected' ? 'Corrected' : 'Confirmed'} ${ago(c.last.at)}`) : pill('unk', 'Never confirmed'));
const teamsView = {
  id: 'teams', realm: 'tenant', group: 'People', label: 'Teams', icon: 'layers',
  needs: { t: '/v1/teams', p: '/v1/people' },
  render(d) {
    const t = d.t, people = d.p.people || [], teams = t.teams || [], s = t.summary || { problems: 0, teams: 0 };
    const ans = teams.length ? (s.problems ? `${s.problems} ${plural(s.problems, 'problem')} across ${s.teams} ${plural(s.teams, 'team')} need attention.` : `${teams.length} ${plural(teams.length, 'team')}; no data problems were found.`) : 'No teams have been recorded yet.';
    return `${head({ crumb: 'People', answer: ans, sub: 'Teams come from several sources that can disagree. Each team is confirmed by its lead on a schedule.' })}${sampleStrip(t)}
    ${panel({ title: 'Organisation structure', q: 'Parents come before their sub-teams. Open a team for its problems, members and sources.', body: tbl({ label: 'Teams', cols: [{ h: 'Team' }, { h: 'Lead' }, { h: 'Members', num: 1 }, { h: 'Cost centre' }, { h: 'Systems', num: 1 }, { h: 'Cost a month', num: 1 }, { h: 'Confirmation' }], rows: ordered(teams).map(([x, depth]) => [`<span class="ind" data-ind="${depth}"><button type="button" class="rowlink" data-act="team-open" data-id="${esc(x.id)}">${esc(x.name)}</button></span>`, unknown(name(people, x.leadId)), N(x.memberIds.length), unknown(x.costCentre), N(x.systems), usd(x.monthlyCost), confPill(x.confirmation)]), empty: ['No teams', 'Teams appear once a directory sync or import has run.'] }) })}
    ${panel({ title: 'Team data health', q: 'Problems found by comparing teams, people and systems.', body: tbl({ label: 'Team data problems', cols: [{ h: 'Problem' }, { h: 'Teams' }, { h: 'Detail' }], rows: (t.findings || []).map((f) => [pill('warn', FKIND[f.kind] || f.kind), esc(f.teamIds.map((id) => (teams.find((x) => x.id === id) || {}).name || id).join(', ') || 'Not held by OmniOps'), esc(f.detail)]), empty: ['No problems found', 'Teams, people and systems agree.'] }) })}
    ${(t.sources || []).length ? `<p class="sm muted">Sources compared: ${t.sources.map((x) => `${esc(x.source)} (read ${ago(x.observedAt)})`).join('; ')}.</p>` : ''}`;
  },
};
const teamActions = {
  'team-open': (t, ctx) => {
    const d = ctx.data, tm = d.t.teams.find((x) => x.id === t.dataset.id), people = d.p.people; if (!tm) return;
    const me = session.me, canConfirm = tm.leadId === me.id ? { ok: true } : can('team.confirm'), canEdit = can('team.edit');
    const probs = (d.t.findings || []).filter((f) => f.teamIds.includes(tm.id));
    drawer(tm.name, `${confPill(tm.confirmation)}
    ${probs.length ? `<h3>Open problems</h3><ul class="plt-ul">${probs.map((f) => `<li>${esc(f.detail)}</li>`).join('')}</ul>` : '<p class="muted">No open problems.</p>'}
    ${kv([['Lead', unknown(name(people, tm.leadId))], ['Parent team', unknown((d.t.teams.find((x) => x.id === tm.parentTeamId) || {}).name)], ['Cost centre', unknown(tm.costCentre)], ['Systems', N(tm.systems)], ['Cost a month', usd(tm.monthlyCost)], ['Last confirmation', tm.confirmation.last ? `${esc(tm.confirmation.last.result)} by ${esc(tm.confirmation.last.by)}, ${fmtDate(tm.confirmation.last.at)}${tm.confirmation.last.note ? ': ' + esc(tm.confirmation.last.note) : ''}` : 'Never']])}
    <h3>Members (${tm.memberIds.length})</h3><ul class="plt-ul">${tm.memberIds.map((id) => `<li>${esc(name(people, id) || id)}${name(people, id) ? '' : ' <span class="muted">(not in directory)</span>'}</li>`).join('') || '<li class="muted">No members</li>'}</ul>
    <h3>Where each fact comes from</h3>${Object.keys(tm.sources || {}).length ? tbl({ label: 'Sources', cols: [{ h: 'Field' }, { h: 'Source' }, { h: 'Read' }], rows: Object.entries(tm.sources).map(([f, s]) => [esc(f), esc(s.source), ago(s.observedAt)]) }) : '<p class="muted">No source is recorded.</p>'}
    <div class="pacts drawer-acts">${guarded('Confirm or correct this team', canConfirm, { act: 'team-confirm', id: tm.id, kind: 'primary' })}${guarded('Edit team', canEdit, { act: 'team-edit', id: tm.id })}</div>`);
  },
  'team-confirm': (t, ctx) => {
    const tm = ctx.data.t.teams.find((x) => x.id === t.dataset.id);
    formDialog({ title: 'Confirm ' + tm.name, intro: '<p class="sm muted">Say whether the team\u2019s record is right today. A correction needs a note saying what changed.</p>', fields: [{ id: 'r', label: 'Is the record right?', type: 'select', options: [['confirmed', 'Yes, it is right'], ['corrected', 'No, it needed correcting']] }, { id: 'n', label: 'Note', type: 'textarea', hint: 'Required when you corrected something.' }], confirm: 'Save confirmation',
      onSubmit: async (v) => { if (v.r === 'corrected' && !v.n) throw new Error('Say what you corrected in the note.'); await post(`/v1/teams/${encodeURIComponent(tm.id)}/confirm`, { result: v.r, ...(v.n ? { note: v.n } : {}) }); toast('Confirmation saved.'); await ctx.refresh(); } });
  },
  'team-edit': (t, ctx) => {
    const tm = ctx.data.t.teams.find((x) => x.id === t.dataset.id), people = ctx.data.p.people.filter((p) => p.status !== 'left');
    formDialog({ title: 'Edit ' + tm.name, fields: [{ id: 'name', label: 'Team name', value: tm.name, required: 'A team needs a name.' }, { id: 'lead', label: 'Lead', type: 'select', value: tm.leadId || '', options: [['', 'No lead'], ...people.map((p) => [p.id, p.name])] }, { id: 'cc', label: 'Cost centre', value: tm.costCentre || '' }], confirm: 'Save changes',
      onSubmit: async (v) => { await post('/v1/teams', { teamId: tm.id, fields: { name: v.name, leadId: v.lead || null, costCentre: v.cc || null } }); toast('Team updated.'); await ctx.refresh(); } });
  },
};
export const peopleViews = [peopleView, teamsView];
export { peopleActions as _p };
const merged = { ...peopleActions, ...teamActions };
export { merged as peopleActionsAll };
