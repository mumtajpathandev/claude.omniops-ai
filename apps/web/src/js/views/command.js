/* Command group: Executive scorecard (EXE-001..003, UX-025) and Trends (TRD-001, UX).
   Everything on these screens comes from the API; nothing is estimated in the browser except sentences built from the numbers shown. */
import { esc, N, usd, pc, ico, head, panel, callout, ledger, meter, tbl, pill, plural, fmtDate, btn } from '../util.js';

export const sampleStrip = (d) => (d && d.sample ? callout('warn', '<b>SAMPLE DATA.</b> This organisation holds the labelled Acme Demo sample. The figures below are invented and are not real results.', 'info') : '');

const TIER_NAMES = ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3'];
const tierRow = (r) => {
  const n = r.systems || 0, meets = r.meeting || 0, unproven = r.unproven || 0, fails = r.failing != null ? r.failing : Math.max(0, n - meets - unproven);
  return { n, meets, unproven, fails };
};
export function tierMeter(r) {
  const { n, meets, unproven, fails } = tierRow(r);
  if (!n) return '<span class="muted">No systems</span>';
  return meter([{ p: meets / n * 100, c: 'var(--good)' }, { p: unproven / n * 100, h: 1 }, { p: fails / n * 100, c: 'var(--crit)' }], `${meets} of ${n} meet the standard, ${unproven} not proven, ${fails} fail`);
}

function scorecardAnswer(sc, sys) {
  const parts = [];
  const t = (sc.tiers || []).filter((x) => x.tier <= 1);
  if (t.length) { const m = t.reduce((a, x) => a + x.meeting, 0), n = t.reduce((a, x) => a + x.systems, 0); parts.push(`${m} of ${n} Tier 0 and Tier 1 systems meet their standard`); }
  if (sc.saving) parts.push(`${usd(sc.saving.verified)} a month of ${usd(sc.saving.target)} targeted saving is verified`);
  const od = (sc.overdue || []).length;
  if (sc.saving || t.length) parts.push(od ? `${od} ${plural(od, 'initiative is', 'initiatives are')} overdue` : 'no initiative is overdue');
  if (!parts.length) return 'Nothing can be measured yet: no systems, costs or initiatives have been imported';
  return parts.join('; ') + '.';
}

/* /v1/scorecard reads only bulk-imported data. Where it has nothing, the same figures come from the systems and program endpoints (the same domain functions), never from the browser's own arithmetic. */
function effective(d) {
  const sc = d.sc0 || {}, roll = (d.sys.rollup || []).filter((r) => r.systems > 0);
  const tiers = (sc.tiers || []).length ? sc.tiers : roll.filter((r) => r.tier <= 1).map((r) => ({ tier: r.tier, systems: r.systems, meeting: r.meeting }));
  const has = (d.init.initiatives || []).length > 0;
  const saving = sc.saving || (has ? { verified: d.prog.verified, target: d.prog.target } : null);
  const overdue = sc.saving || (sc.overdue || []).length ? sc.overdue || [] : (d.init.initiatives || []).filter((i) => i.overdue).map((i) => ({ id: i.id, title: i.title, dueDate: i.dueDate, ...(i.ownerId ? { owner: i.ownerId } : {}) }));
  const detTiers = sc.detail && sc.detail.tiers && sc.detail.tiers.length ? sc.detail.tiers : roll;
  return { spend: sc.spend || null, saving, tiers, overdue, detail: { asOf: sc.detail ? sc.detail.asOf : null, tiers: detTiers } };
}
export const commandViews = [
  {
    id: 'scorecard', realm: 'tenant', group: 'Command', label: 'Executive scorecard', icon: 'insights',
    needs: { sc0: '/v1/scorecard', sys: '/v1/systems', prog: '/v1/program/rollup', init: '/v1/initiatives', people: '/v1/people' },
    render(d) {
      const sc = effective(d), empty = !sc.spend && !sc.saving && !(sc.tiers || []).length;
      const rc = d.sys.runbookCoverage || [], rb = rc.filter((x) => x.tier <= 1), rbN = rb.reduce((a, x) => a + x.systems, 0), rbIn = rb.reduce((a, x) => a + x.inDate, 0);
      const t0 = (sc.tiers || []).find((x) => x.tier === 0), t1 = (sc.tiers || []).find((x) => x.tier === 1);
      const tt = (x) => (x ? { value: pc(x.meeting / x.systems * 100), note: `${x.meeting} of ${x.systems} systems meet the standard` } : { value: 'Unknown', note: 'No systems of this tier are imported.' });
      const over = sc.spend && sc.spend.budget > 0 ? sc.spend.total / sc.spend.budget * 100 : null;
      const tiles = [
        { label: 'Spend against budget', value: sc.spend ? usd(sc.spend.total) : 'Unknown', note: sc.spend ? (sc.spend.budget > 0 ? `of ${usd(sc.spend.budget)} budget (${pc(over)})` : 'No budget imported') : 'No cost lines imported', go: 'programs' },
        { label: 'Verified saving a month', value: sc.saving ? usd(sc.saving.verified) : 'Unknown', note: sc.saving ? `Target ${usd(sc.saving.target)}. Verified and target are never added.` : 'No initiatives imported', go: 'programs' },
        { label: 'Tier 0 compliance', ...tt(t0), go: 'tiers' },
        { label: 'Tier 1 compliance', ...tt(t1), go: 'tiers' },
        { label: 'Overdue initiatives', value: sc.saving || (sc.overdue || []).length ? N((sc.overdue || []).length) : 'Unknown', note: 'Past their due date and not delivered', go: 'programs' },
        { label: 'Runbooks in date', value: rbN ? pc(rbIn / rbN * 100) : 'Unknown', note: rbN ? `${rbIn} of ${rbN} Tier 0 and Tier 1 systems` : 'No runbook records', go: 'tiers' },
      ];
      const det = sc.detail;
      const tierPanel = det.tiers && det.tiers.length ? panel({ title: 'Compliance by tier', q: 'Green meets the standard, hatched is not proven, red fails.', body: tbl({ label: 'Compliance by tier', cols: [{ h: 'Tier' }, { h: 'Systems', num: 1 }, { h: 'Meeting', num: 1 }, { h: 'Share' }, { h: 'Not proven', num: 1 }, { h: 'Failing', num: 1 }], rows: det.tiers.filter((r) => r.systems > 0).map((r) => { const x = tierRow(r); return [`<b>${TIER_NAMES[r.tier]}</b>`, N(r.systems), N(r.meeting), tierMeter(r), N(x.unproven), N(x.fails)]; }), empty: ['No tiered systems', 'Import systems with a criticality to measure them.'] }) }) : '';
      const odPanel = panel({ title: 'Overdue initiatives', q: 'Due date passed, saving not delivered.', body: (sc.overdue || []).length ? tbl({ label: 'Overdue initiatives', cols: [{ h: 'Initiative' }, { h: 'Owner' }, { h: 'Due' }], rows: sc.overdue.map((o) => [`<b>${esc(o.title)}</b>`, o.owner ? esc(((d.people.people || []).find((p) => p.id === o.owner) || {}).name || o.owner) : '<span class="muted">Unknown</span>', fmtDate(o.dueDate)]) }) : '<p class="muted">Nothing is overdue.</p>' });
      const team = d.prog.byTeam || [];
      const progPanel = panel({ title: 'Cost program by team', q: 'Verified saving beside the target for each team. Never summed.', acts: btn('Open Cost program', { act: 'nav', id: 'programs', sm: 1, icon: 'ext' }), body: team.length ? tbl({ label: 'Cost program by team', cols: [{ h: 'Team' }, { h: 'Initiatives', num: 1 }, { h: 'Target a month', num: 1 }, { h: 'Verified a month', num: 1 }, { h: 'Overdue', num: 1 }], rows: team.map((t) => [`<b>${esc(t.team || 'No team')}</b>`, N(t.initiatives), usd(t.target), usd(t.verified), t.overdue ? pill('warn', t.overdue + ' overdue') : '0']) }) : '<p class="muted">No initiatives yet.</p>' });
      return `${head({ crumb: 'Command', answer: scorecardAnswer(sc), sub: 'Computed by the server from the organisation\u2019s own records. Unknown is never shown as zero.' })}
      ${sampleStrip(d.sys)}${empty ? callout('plain', 'This organisation has no systems, costs or initiatives yet. The scorecard fills in as they are imported (Bulk uploads) or entered. Unknown is never shown as zero.') : ''}
      ${ledger(tiles)}<div class="stack">${tierPanel}${odPanel}${progPanel}</div>`;
    },
  },
  {
    id: 'trends', realm: 'tenant', group: 'Command', label: 'Trends', icon: 'trend',
    needs: { t: '/v1/trends' },
    render(d) {
      const t = d.t, ss = t.series || [];
      const word = { up: 'rose', down: 'fell', flat: 'held steady' };
      const ans = ss.length ? 'Over the months on record: ' + ss.map((s) => `${s.label.toLowerCase()} ${word[s.direction] || 'is unknown'}`).join('; ') + '.' : 'There is no history to chart yet.';
      return `${head({ crumb: 'Command', answer: ans, sub: 'Each line is computed from this organisation\u2019s own records, month by month. A month with no record is not shown as zero.' })}
      ${sampleStrip(t)}${!ss.length ? callout('plain', esc(t.note || 'Trends appear after the first month of verified savings, initiatives or audited changes.')) : ''}
      <div class="trd8-grid">${ss.map((s) => card(s)).join('')}</div>${ss.length && t.note ? `<p class="muted sm">${esc(t.note)}</p>` : ''}`;
    },
  },
];

const fmtV = (s, v) => (v == null ? 'Unknown' : s.unit === 'usd-month' ? usd(v) : N(v));
function card(s) {
  const pts = s.points || [];
  const good = s.direction === 'flat' ? 'flat' : (s.direction === s.goodWhen ? 'good' : 'bad');
  const first = pts[0], last = pts[pts.length - 1];
  const delta = pts.length > 1 && first.value != null && last.value != null ? last.value - first.value : null;
  const dtxt = delta == null ? 'Not enough months to compare' : `${delta > 0 ? '+' : ''}${s.unit === 'usd-month' ? usd(delta) : N(delta)} since ${esc(first.month)}`;
  return `<section class="panel trd8-card"><div class="ph"><div><h3>${esc(s.label)}</h3><p class="q"><span class="trd8-chg ${delta == null ? 'flat' : good}">${delta == null ? dtxt + '.' : (s.direction === 'up' ? 'Up' : s.direction === 'down' ? 'Down' : 'Flat') + ': ' + dtxt + '. ' + (good === 'good' ? 'That is the better direction.' : good === 'bad' ? 'That is the worse direction.' : '')}</span></p></div></div>
  ${line(s)}
  <details><summary>View as table</summary>${tbl({ label: s.label, cols: [{ h: 'Month' }, { h: s.unit === 'usd-month' ? 'Dollars a month' : 'Count', num: 1 }], rows: pts.map((p) => [esc(p.month), fmtV(s, p.value)]) })}</details></section>`;
}
function line(s) {
  const pts = s.points || [], W = 320, H = 110, m = { l: 8, r: 8, t: 12, b: 20 };
  const vals = pts.map((p) => p.value).filter((v) => v != null);
  if (!vals.length) return '<p class="muted">No values recorded.</p>';
  const lo = Math.min(0, ...vals), hi = Math.max(...vals, 1), X = (i) => m.l + (pts.length === 1 ? (W - m.l - m.r) / 2 : (W - m.l - m.r) * i / (pts.length - 1)), Y = (v) => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo || 1));
  let path = '', pen = false;
  pts.forEach((p, i) => { if (p.value == null) { pen = false; return; } path += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(p.value).toFixed(1); pen = true; });
  const dots = pts.map((p, i) => (p.value == null ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="3.5" fill="var(--series)"><title>${esc(p.month)}: ${esc(fmtV(s, p.value))}</title></circle>`)).join('');
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.label)} by month: ${esc(pts.map((p) => p.month + ' ' + fmtV(s, p.value)).join(', '))}"><line x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--grid)"/><path d="${path}" fill="none" stroke="var(--series)" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>${dots}<text x="${m.l}" y="${H - 4}" fill="var(--muted)" font-size="11">${esc(pts[0].month)}</text><text x="${W - m.r}" y="${H - 4}" text-anchor="end" fill="var(--muted)" font-size="11">${esc(pts[pts.length - 1].month)}</text></svg>`;
}
export const commandActions = { nav: (t, ctx) => ctx.go(t.dataset.id) };
