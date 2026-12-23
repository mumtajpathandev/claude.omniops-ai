/* Small view helpers: escaping, number formats and the markup pieces the screens share (copied in spirit from the prototype design set). */
import { IC } from './icons.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const N = (v) => Number(v).toLocaleString('en-US');
export const usd = (v) => (v == null ? 'Unknown' : '$' + Math.round(v).toLocaleString('en-US'));
export const pc = (v, d = 0) => (v == null ? 'Unknown' : Number(v).toFixed(d) + '%');
export const plural = (n, a, b) => (n === 1 ? a : b || a + 's');
export const unknown = (v, f = (x) => esc(x)) => (v == null || v === '' ? '<span class="muted">Unknown</span>' : f(v));
export function fmtDate(s) {
  if (!s) return 'Unknown';
  const d = new Date(s);
  return Number.isNaN(+d) ? esc(s) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
export function ago(s) {
  if (!s) return 'never';
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (Number.isNaN(m)) return String(s);
  if (m < 1) return 'just now';
  if (m < 90) return m + ' min ago';
  if (m < 2880) return Math.round(m / 60) + ' h ago';
  return Math.round(m / 1440) + ' days ago';
}
export const ico = (n, s = 18) => `<svg class="i" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
const PK = { good: ['check', 'good'], warn: ['alert', 'warn'], serious: ['alert', 'serious'], crit: ['xc', 'crit'], info: ['info', 'info'], unk: ['q', 'unk'], neutral: ['dot', ''] };
export function pill(kind, text) { const [ic, cl] = PK[kind] || PK.neutral; return `<span class="pill ${cl}">${ico(ic, 14)}${esc(text)}</span>`; }
export function btn(label, { act, id, kind = '', icon, dis, why, attrs = '', sm } = {}) {
  return `<button type="button" class="btn ${kind} ${sm ? 'sm' : ''}" data-act="${act}" ${id != null ? `data-id="${esc(id)}"` : ''} ${dis ? `aria-disabled="true" data-why="${esc(why || '')}"` : ''} ${attrs}>${icon ? ico(icon, 16) : ''}${esc(label)}</button>`;
}
/* A disabled action never goes silent: the reason is printed beside the button and also spoken on activation. */
export function guarded(label, perm, o = {}) {
  return btn(label, { ...o, dis: !perm.ok, why: perm.reason }) + (!perm.ok && perm.reason && !o.quiet ? `<p class="why">${ico('lock', 14)}<span>${esc(perm.reason)}</span></p>` : '');
}
export function head({ crumb, answer, sub, actions }) { return `<div class="phead"><div><p class="crumb">${esc(crumb)}</p><h1 id="h1" tabindex="-1">${esc(answer)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${actions ? `<div class="pacts">${actions}</div>` : ''}</div>`; }
export function panel({ title, q, acts, body, cls = '' }) { return `<section class="panel ${cls}"><div class="ph"><div><h3>${title}</h3>${q ? `<p class="q">${q}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>${body}</section>`; }
export function callout(kind, html, icon) { return `<div class="callout ${kind}">${ico(icon || (kind === 'warn' || kind === 'crit' ? 'alert' : 'info'), 18)}<div>${html}</div></div>`; }
export function kv(pairs) { return `<dl class="kv">${pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`; }
export function tile({ label, value, note, go }) {
  const inner = `<span class="l">${esc(label)}</span><span class="v blk">${value}</span><span class="n blk">${note || ''}</span>`;
  return go ? `<a class="stat" href="#/${go}">${inner}</a>` : `<div class="stat">${inner}</div>`;
}
export const ledger = (tiles) => `<div class="ledger">${tiles.map(tile).join('')}</div>`;
/* meter: green meets, hatched unproven, red fails (never colour alone: the legend and the numbers are beside it) */
export function meter(parts, label) {
  return `<div class="meter" role="img" aria-label="${esc(label || '')}">${parts.map((x) => `<i class="${x.h ? 'hatch' : ''}" data-w="${Math.max(0, Math.min(100, x.p)).toFixed(2)}" ${x.c ? `data-bg="${x.c}"` : ''}></i>`).join('')}</div>`;
}
export function tbl({ cols, rows, label, empty }) {
  if (!rows.length) return `<div class="empty"><b>${esc(empty?.[0] || 'Nothing to show')}</b>${esc(empty?.[1] || '')}</div>`;
  return `<div class="tw"><table class="cards" aria-label="${esc(label || '')}"><thead><tr>${cols.map((c) => `<th scope="col" class="${c.num ? 'num' : ''}">${c.h ? esc(c.h) : '<span class="vh">Actions</span>'}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-l="${esc(cols[i].h)}" class="${cols[i].num ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* Simple client-side filter helper for list screens */
export const seg = (name, opts, cur) => `<div class="seg" role="group" aria-label="${esc(name)}">${opts.map(([k, l]) => `<button type="button" data-act="seg" data-k="${esc(name)}" data-v="${esc(k)}" aria-pressed="${k === cur}">${esc(l)}</button>`).join('')}</div>`;
export function csvText(rows) { return rows.map((r) => r.map((x) => { let s = String(x == null ? '' : x); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',')).join('\n'); }
export function download(name, text, type = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 500); }

/* The page policy forbids inline style attributes, so widths and colours travel as data attributes and are applied through the style API after rendering. */
export function paintDyn(root = document) {
  $$('[data-w]', root).forEach((e) => { e.style.width = e.dataset.w + '%'; });
  $$('[data-bg]', root).forEach((e) => { e.style.background = e.dataset.bg; });
  $$('[data-ind]', root).forEach((e) => { e.style.paddingLeft = (+e.dataset.ind * 22) + 'px'; });
}
export const bar = (p, cls = '') => `<span class="mbar ${cls}" role="presentation"><i data-w="${Math.max(0, Math.min(100, p)).toFixed(1)}"></i></span>`;
