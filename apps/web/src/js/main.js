/* App shell: sign-in, session, navigation, routing, screen data loading, theme. */
import { api, get, post, bus, setCsrf, ApiError } from './api.js';
import { session, setMe, can } from './session.js';
import { $, $$, esc, ico, btn, paintDyn, callout } from './util.js';
import { toast, closeAll, closeTop } from './ui.js';
import { commandViews, commandActions } from './views/command.js';
import { governViews, governActions } from './views/govern.js';
import { peopleViews, peopleActionsAll as peopleActions } from './views/people.js';
import { intelViews, intelActions } from './views/intel.js';
import { platformViews, platformActions, SOON } from './views/platform.js';

const VIEWS = [...commandViews, ...intelViews, ...governViews, ...peopleViews, ...platformViews];
const ACTIONS = { ...commandActions, ...governActions, ...peopleActions, ...intelActions, ...platformActions };
const GROUPS = { tenant: ['Command', 'Intelligence', 'Governance', 'People', 'Account', 'Coming soon'], platform: ['Operator console', 'Account', 'Coming soon'] };

const ctx = { data: null, view: null, refresh: () => load(), go: (id) => { location.hash = '#/' + id; } };
export { ctx };
const root = () => $('#app');
let route = '', loadSeq = 0, offline = false;

/* ---------- theme (System, Light, Dark): a preference only, so localStorage is fine ---------- */
const themePref = () => { try { const v = localStorage.getItem('omniops.theme'); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };
function applyTheme(v) { const r = document.documentElement; if (v === 'light' || v === 'dark') r.setAttribute('data-theme', v); else r.removeAttribute('data-theme'); }
const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
applyTheme(themePref());

/* ---------- boot ---------- */
async function boot() {
  if (location.protocol === 'file:') { notServed(); return; }
  bus.addEventListener('unauthenticated', () => { if (session.me) { setMe(null); showLogin({ notice: 'Your session ended. Sign in again to continue.' }); } });
  bus.addEventListener('offline', () => { offline = true; paintBanner(); });
  bus.addEventListener('online', () => { if (offline) { offline = false; paintBanner(); } });
  root().innerHTML = '<p class="boot" role="status">Loading OmniOps\u2026</p>';
  try {
    const me = await api('GET', '/v1/me', undefined, { auth: false });
    setMe(me); setCsrf(me.csrfToken);
    enter();
  } catch (e) {
    if (e.status === 401) showLogin({});
    else unreachable(e);
  }
}
function notServed() {
  root().innerHTML = `<main class="center"><div class="card"><h1 tabindex="-1" id="h1">Open OmniOps from your organisation\u2019s address</h1><p>This page needs the OmniOps server. It cannot run when opened as a file on your computer.</p><p>To look around with invented data and no sign-in, open <code>/prototype/</code> on your OmniOps server.</p></div></main>`;
}
function unreachable(e) {
  root().innerHTML = `<main class="center"><div class="card"><h1 tabindex="-1" id="h1">OmniOps cannot be reached</h1><p role="alert">${esc(e.message)}</p>${btn('Try again', { act: 'boot-retry', kind: 'primary' })}</div></main>`;
  $('#h1').focus();
}
ACTIONS['boot-retry'] = () => boot();

/* ---------- sign-in ---------- */
let realm = 'tenant';
function showLogin({ notice = '', error = '' } = {}) {
  closeAll(); document.body.classList.remove('plt-on');
  const staff = realm === 'platform';
  root().innerHTML = `<main class="center"><div class="card login">
  <div class="brand"><span class="mark" aria-hidden="true">${ico('layers', 16)}</span>OmniOps AI</div>
  <h1 id="h1" tabindex="-1">${staff ? 'OmniOps staff sign-in' : 'Sign in to your organisation'}</h1>
  ${staff ? '<p class="muted">For OmniOps staff only. Your organisation\u2019s account will not work here.</p>' : '<p class="muted">Use the email address and password your administrator set up for you.</p>'}
  ${notice ? `<div class="callout plain" role="status">${ico('info', 18)}<div>${esc(notice)}</div></div>` : ''}
  <form id="login" novalidate>
    <div id="login-err" class="err formerr" role="alert" aria-live="assertive">${esc(error)}</div>
    <label class="f" for="lg-email">Email address<input id="lg-email" name="email" type="email" autocomplete="username" required inputmode="email" autocapitalize="off" spellcheck="false"></label>
    <label class="f" for="lg-pw">Password<input id="lg-pw" name="password" type="password" autocomplete="current-password" required></label>
    <button class="btn primary wide" type="submit" id="lg-go">Sign in</button>
  </form>
  <p class="realm sm">${staff ? '<button type="button" class="linkbtn" data-act="realm" data-id="tenant">Back to organisation sign-in</button>' : '<button type="button" class="linkbtn quiet" data-act="realm" data-id="platform">OmniOps staff</button>'}</p>
  </div></main>`;
  $('#lg-email').focus();
  $('#login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = $('#lg-email').value.trim(), password = $('#lg-pw').value, err = $('#login-err'), go = $('#lg-go');
    err.textContent = '';
    if (!email) { err.textContent = 'Enter your email address.'; $('#lg-email').focus(); return; }
    if (!password) { err.textContent = 'Enter your password.'; $('#lg-pw').focus(); return; }
    go.setAttribute('aria-disabled', 'true'); go.textContent = 'Signing in\u2026';
    try {
      const r = await api('POST', '/v1/auth/login', { email, password, realm }, { auth: false });
      setMe(r.me); setCsrf(r.csrfToken);
      enter();
    } catch (e) {
      go.removeAttribute('aria-disabled'); go.textContent = 'Sign in';
      err.textContent = e.status === 0 ? e.message : e.message; $('#lg-pw').value = ''; $('#lg-pw').focus();
    }
  });
}
ACTIONS.realm = (t) => { realm = t.dataset.id; showLogin({}); };

/* ---------- shell ---------- */
function enter() {
  const me = session.me;
  realm = me.realm;
  document.body.classList.toggle('plt-on', me.realm === 'platform');
  root().innerHTML = `<a class="skip" href="#main-in" data-act="skipmain">Skip to content</a><div class="shell nor"><nav id="nav" class="nav" aria-label="Primary"></nav><div class="main"><header id="top" class="top"></header><div id="banner"></div><main id="main" class="page"><div id="main-in"></div></main></div></div>`;
  paintChrome();
  const first = visible()[0].id;
  if (!viewFor(hashId())) history.replaceState(null, '', '#/' + first);
  route = ''; routeNow();
}
const visible = () => VIEWS.filter((v) => v.realm === session.me.realm || v.realm === 'both');
const viewFor = (id) => visible().find((v) => v.id === id) || (SOON.find((s) => s.id === id) && soonView(id));
const hashId = () => location.hash.replace(/^#\/?/, '').split('?')[0];
function soonView(id) {
  const s = SOON.find((x) => x.id === id);
  return { id, label: s.label, realm: session.me.realm, group: 'Coming soon', icon: s.icon, soon: s };
}
function paintChrome() {
  const me = session.me, v = visible();
  const groups = GROUPS[me.realm];
  const soon = SOON.filter((s) => s.realm === me.realm).map((s) => soonView(s.id));
  const all = [...v, ...soon];
  $('#nav').innerHTML = `<div class="brand"><span class="mark" aria-hidden="true">${ico('layers', 16)}</span>OmniOps AI</div>${me.realm === 'platform' ? '<div class="pltbadge sm">Operator console</div>' : ''}` +
    groups.map((g) => { const items = all.filter((x) => x.group === g); return items.length ? `<div class="ngroup" role="group" aria-labelledby="ng-${g.replace(/\W/g, '')}"><div class="gt" id="ng-${g.replace(/\W/g, '')}">${g}</div>${items.map((x) => `<a class="nlink" href="#/${x.id}" data-nav="${x.id}">${ico(x.icon, 18)}<span>${esc(x.label)}</span></a>`).join('')}</div>` : ''; }).join('');
  const chip = me.realm === 'platform' ? `<span class="chip-live plt" title="Signed in as OmniOps staff">${ico('server', 14)}<span>OmniOps staff</span></span>`
    : me.tenant.sample ? `<span class="sample" title="${esc(me.tenant.name)} holds labelled sample data. Nothing here is a real result.">${ico('info', 14)}<span class="clip">SAMPLE DATA<span class="long"> · ${esc(me.tenant.name)}</span></span></span>`
    : `<span class="chip-live" title="Live data for ${esc(me.tenant.name)}"><span class="tdot" aria-hidden="true"></span><span>${esc(me.tenant.name)} · LIVE</span></span>`;
  const th = themePref(), initials = me.name.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  $('#top').innerHTML = `<button type="button" class="iconbtn menubtn" data-act="menu" aria-label="Navigation menu" aria-controls="nav" aria-expanded="false">${ico('more', 20)}</button><div class="grow"></div>${chip}
  <div class="pw"><button type="button" class="iconbtn" data-act="themepop" aria-haspopup="menu" aria-expanded="false" aria-label="Colour theme: ${THEMES.find((t) => t[0] === th)[1]}">${ico('theme', 20)}</button></div>
  <div class="pw"><button type="button" class="who" data-act="whopop" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(me.name)}, account menu"><span class="av" aria-hidden="true">${esc(initials)}</span><span class="nm">${esc(me.name)} · ${esc(me.realm === 'platform' ? (me.roles[0] || 'staff') : me.level || '')}</span>${ico('chevd', 14)}</button></div>`;
  markNav();
}
function markNav() { $$('#nav .nlink').forEach((a) => { if (a.dataset.nav === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
function popMenu(btnEl, html) {
  closePop();
  const p = document.createElement('div'); p.className = 'pop'; p.setAttribute('role', 'menu'); p.innerHTML = html; p.dataset.pop = '1';
  btnEl.parentElement.appendChild(p); btnEl.setAttribute('aria-expanded', 'true');
  const f = $('[role^=menuitem][aria-checked=true],[role^=menuitem]', p); f && f.focus();
}
function closePop() { $$('[data-pop]').forEach((p) => { const b = $('button[aria-expanded=true]', p.parentElement); b && b.setAttribute('aria-expanded', 'false'); p.remove(); }); }
ACTIONS.themepop = (t) => {
  if (t.getAttribute('aria-expanded') === 'true') { closePop(); return; }
  const cur = themePref();
  popMenu(t, `<p>Colour theme</p>${THEMES.map(([k, l]) => `<button type="button" class="opt" role="menuitemradio" aria-checked="${k === cur}" data-act="theme-set" data-id="${k}"><span><b>${l}</b></span>${k === cur ? ico('check', 16) : ''}</button>`).join('')}`);
};
ACTIONS['theme-set'] = (t) => { const v = t.dataset.id; try { localStorage.setItem('omniops.theme', v); } catch { /* preference only */ } applyTheme(v); closePop(); paintChrome(); toast('Colour theme: ' + THEMES.find((x) => x[0] === v)[1] + '.'); };
ACTIONS.whopop = (t) => {
  if (t.getAttribute('aria-expanded') === 'true') { closePop(); return; }
  const me = session.me;
  popMenu(t, `<p><b>${esc(me.name)}</b><br>${esc(me.email)}<br>${me.realm === 'platform' ? 'OmniOps staff · ' + esc(me.roles.join(', ')) : esc(me.tenant.name) + ' · ' + esc(me.level || '') + (me.roles.length ? ' · ' + esc(me.roles.join(', ')) : '')}</p>
  <a class="opt" role="menuitem" href="#/account">${ico('user', 16)}<span><b>Your account and sessions</b></span></a>
  <button type="button" class="opt" role="menuitem" data-act="signout">${ico('out', 16)}<span><b>Sign out</b></span></button>`);
};
ACTIONS.signout = async () => {
  closePop();
  try { await post('/v1/auth/logout'); } catch (e) { if (e.status === 0) { toast(e.message); return; } }
  setMe(null); setCsrf(''); closeAll(); realm = 'tenant';
  showLogin({ notice: 'You are signed out.' });
};
ACTIONS.menu = () => { const o = $('#nav').classList.toggle('open'); document.body.classList.toggle('navopen', o); $('.menubtn').setAttribute('aria-expanded', o); if (o) { const f = $('#nav .nlink[aria-current=page]') || $('#nav .nlink'); f && f.focus(); } };
ACTIONS.skipmain = () => { const h = $('#h1'); h && h.focus(); };

function paintBanner() {
  const b = $('#banner'); if (!b) return;
  b.innerHTML = offline ? `<div class="banner" role="alert">${ico('alert', 18)}<span>OmniOps cannot be reached. What you see may be out of date, and changes will not be saved.</span>${btn('Try again', { act: 'retry', sm: 1, icon: 'refresh' })}</div>` : '';
}
ACTIONS.retry = () => load();

/* ---------- routing and data ---------- */
window.addEventListener('hashchange', () => { if (session.me) routeNow(); });
function routeNow() {
  const id = hashId(), v = viewFor(id);
  if (!v) { history.replaceState(null, '', '#/' + visible()[0].id); return routeNow(); }
  const changed = id !== route; route = id; ctx.view = v; closeAll(); closePop(); markNav();
  document.body.classList.remove('navopen'); $('#nav').classList.remove('open');
  load(changed);
}
async function load(focus = false) {
  const v = ctx.view, seq = ++loadSeq, m = $('#main-in');
  if (!v) return;
  document.title = v.label + ' · OmniOps AI';
  if (v.soon) { m.innerHTML = comingSoon(v.soon); finish(focus); return; }
  const needs = v.needs || {};
  if (!ctx.data || ctx.data._v !== v.id) m.innerHTML = loadingHtml(v);
  try {
    const keys = Object.keys(needs);
    const res = await Promise.all(keys.map((k) => get(needs[k])));
    if (seq !== loadSeq) return;
    const d = { _v: v.id }; keys.forEach((k, i) => { d[k] = res[i]; });
    ctx.data = d;
    m.innerHTML = v.render(d, ctx);
    finish(focus);
    if (v.after) v.after(m, d, ctx);
  } catch (e) {
    if (seq !== loadSeq) return;
    if (e.status === 401) return; // the sign-in page is already on its way
    m.innerHTML = `<div class="phead"><div><p class="crumb">${esc(v.group)}</p><h1 id="h1" tabindex="-1">${esc(v.label)} could not be loaded</h1></div></div><div class="callout crit" role="alert">${ico('alert', 18)}<div>${esc(e.message)}</div></div><p>${btn('Try again', { act: 'retry', kind: 'primary', icon: 'refresh' })}</p>`;
    finish(focus);
  }
}
function finish(focus) {
  paintDyn($('#main-in')); nameRowActions($('#main-in'));
  if (focus) { window.scrollTo(0, 0); const h = $('#h1'); h && h.focus({ preventScroll: true }); }
}
const loadingHtml = (v) => `<div class="phead"><div><p class="crumb">${esc(v.group)}</p><h1 id="h1" tabindex="-1">${esc(v.label)}</h1></div></div><p class="loading" role="status" aria-live="polite">${ico('refresh', 16)} Loading\u2026</p>`;
function comingSoon(s) {
  return `<div class="phead"><div><p class="crumb">Coming soon</p><h1 id="h1" tabindex="-1">${esc(s.label)} is not connected yet</h1><p class="sub">${esc(s.what)}</p></div></div>
  <div class="callout plain">${ico('info', 18)}<div><b>Coming soon (not connected yet).</b> This screen has no live data in this release, so OmniOps shows nothing here rather than numbers that look real. ${s.realm === 'tenant' ? 'The offline prototype at <a href="/prototype/">/prototype/</a> shows how it is planned to look, with invented sample data.' : ''}</div></div>`;
}
/* Repeated row actions ("Open" x10): add the row's name so each button is unique to a screen reader. */
function nameRowActions(rootEl) {
  const rows = $$('tbody tr, .li', rootEl), cnt = {}, items = rows.flatMap((r) => $$('button:not([aria-label]),a[href]:not([aria-label])', r).map((b) => [b, r]));
  items.forEach(([b]) => { const t = b.textContent.trim().replace(/\s+/g, ' '); if (t) cnt[t] = (cnt[t] || 0) + 1; });
  items.forEach(([b, r]) => {
    const t = b.textContent.trim().replace(/\s+/g, ' '); if (!t || cnt[t] < 2) return;
    const lead = r.matches('tr') ? (r.querySelector('td:first-child b,td:first-child .rowlink') || r.querySelector('td:first-child') || r) : (r.querySelector('b,strong') || r);
    const c = lead.cloneNode(true); c.querySelectorAll('svg,.vh,button').forEach((x) => x.remove());
    const n = c.textContent.trim().replace(/\s+/g, ' ').slice(0, 60); if (n && n !== t) b.setAttribute('aria-label', t + ': ' + n);
  });
}

/* ---------- events ---------- */
document.addEventListener('click', (e) => {
  const dis = e.target.closest('[aria-disabled="true"]');
  if (dis && dis.dataset.act) { e.preventDefault(); e.stopPropagation(); const w = dis.dataset.why; if (w) toast(w); return; }
  if (!e.target.closest('.pop') && !e.target.closest('[data-act="themepop"],[data-act="whopop"]')) closePop();
  if (document.body.classList.contains('navopen') && !e.target.closest('#nav,.menubtn')) ACTIONS.menu();
  const t = e.target.closest('[data-act]'); if (!t) return;
  const f = ACTIONS[t.dataset.act]; if (!f) return;
  if (t.matches('a')) e.preventDefault();
  Promise.resolve(f(t, ctx)).catch((err) => { toast(err instanceof ApiError ? err.message : 'That did not work. Try again.'); });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.querySelector('[data-pop]')) { const b = $('[data-pop]').parentElement.querySelector('button'); closePop(); b && b.focus(); return; }
    if (document.body.classList.contains('navopen')) { ACTIONS.menu(); const b = $('.menubtn'); b && b.focus(); }
  }
  const pop = e.target.closest && e.target.closest('.pop[role=menu]'); if (!pop) return;
  const items = $$('[role^=menuitem]', pop), i = items.indexOf(document.activeElement); if (i < 0) return;
  let j = null; if (e.key === 'ArrowDown') j = (i + 1) % items.length; else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = items.length - 1;
  if (j != null) { e.preventDefault(); items[j].focus(); }
});
document.addEventListener('input', (e) => { const t = e.target, f = t.dataset && t.dataset.input && ACTIONS['in:' + t.dataset.input]; if (f) f(t, ctx); });
document.addEventListener('change', (e) => { const t = e.target, f = t.dataset && t.dataset.input && ACTIONS['in:' + t.dataset.input]; if (f) f(t, ctx); });

/* Views repaint just the screen body (for filters) and keep focus where it was. */
export function repaint() {
  const v = ctx.view, a = document.activeElement, id = a && a.id, pos = a && a.selectionStart, y = window.scrollY;
  const m = $('#main-in'); m.innerHTML = v.render(ctx.data, ctx); paintDyn(m); nameRowActions(m);
  if (id && $('#' + id)) { const e = $('#' + id); e.focus(); try { if (pos != null) e.setSelectionRange(pos, pos); } catch { /* not a text field */ } }
  window.scrollTo(0, y);
  if (v.after) v.after(m, ctx.data, ctx);
}
ctx.repaint = repaint;
boot();
