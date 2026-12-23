/* Toast, dialog, drawer and form dialog with focus trap, Escape and focus return. */
import { $, $$, esc, ico } from './util.js';

let toastT;
/* One persistent polite live region, emptied to hide, so every message is announced. */
export function toast(msg, { kind = '' } = {}) {
  let t = $('#toast');
  if (!t) {
    t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.setAttribute('aria-atomic', 'true');
    document.body.appendChild(t);
    const stop = () => clearTimeout(toastT), arm = () => { clearTimeout(toastT); toastT = setTimeout(() => { t.innerHTML = ''; }, 6000); };
    t.addEventListener('mouseenter', stop); t.addEventListener('focusin', stop); t.addEventListener('mouseleave', arm); t.addEventListener('focusout', arm);
  }
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.innerHTML = msg ? `<span>${esc(msg)}</span>` : '';
  clearTimeout(toastT); toastT = setTimeout(() => { t.innerHTML = ''; }, 6500);
}

const OV = [];
function trap(root) {
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeTop(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', root).filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  });
}
export function overlay(kind, title, bodyHtml, actions = []) {
  const prev = document.activeElement;
  const scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.addEventListener('click', closeTop);
  const el = document.createElement(kind === 'drawer' ? 'aside' : 'div');
  el.className = kind === 'drawer' ? 'drawer' : 'dlg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  const tid = 'ovt' + OV.length; el.setAttribute('aria-labelledby', tid);
  const o = { el, scrim, prev };
  OV.push(o);
  const head = `<header><h2 id="${tid}">${esc(title)}</h2>${kind === 'drawer' ? `<button type="button" class="iconbtn" data-close aria-label="Close">${ico('x')}</button>` : ''}</header>`;
  const foot = kind === 'dialog' ? `<footer>${actions.map((a, i) => `<button type="button" class="btn ${a.kind || ''}" data-ovact="${i}">${esc(a.label)}</button>`).join('')}</footer>` : '';
  el.innerHTML = `${head}<div class="body">${bodyHtml}</div>${foot}`;
  document.body.append(scrim, el);
  trap(el);
  $$('[data-close]', el).forEach((b) => b.addEventListener('click', closeTop));
  $$('[data-ovact]', el).forEach((b) => b.addEventListener('click', async () => {
    const a = actions[+b.dataset.ovact];
    if (!a.onClick) { closeTop(); return; }
    b.setAttribute('aria-disabled', 'true');
    const r = await a.onClick(el);
    b.removeAttribute('aria-disabled');
    if (r !== false) closeTop();
  }));
  const f = $('[data-autofocus],textarea,input,select', el) || $('.body button,header button,footer button', el);
  (f || el).focus();
  return o;
}
export function closeTop() {
  const o = OV.pop(); if (!o) return;
  o.el.remove(); o.scrim.remove();
  if (o.prev && document.contains(o.prev)) o.prev.focus(); else { const h = $('#h1'); h && h.focus(); }
}
export const closeAll = () => { while (OV.length) closeTop(); };
export const drawer = (title, html) => overlay('drawer', title, html);

/* A form dialog. fields: [{id,label,type:'text'|'textarea'|'select'|'date'|'number',options,hint,required,value}]
   onSubmit(values) may return a promise; throw/return false to keep the dialog open (it shows the message beside the form). */
export function formDialog({ title, intro = '', fields, confirm = 'Save', kind = 'primary', onSubmit }) {
  const body = `${intro}<form id="fd" novalidate><div id="fd-err" class="err" role="alert" aria-live="assertive"></div>${fields.map((f) => {
    const id = 'fd-' + f.id, hint = f.hint ? `<small id="${id}-h">${esc(f.hint)}</small>` : '';
    const d = `aria-describedby="${f.hint ? id + '-h ' : ''}${id}-e"`;
    const ctl = f.type === 'textarea' ? `<textarea id="${id}" rows="3" ${d} ${f.required ? 'required' : ''}>${esc(f.value || '')}</textarea>`
      : f.type === 'select' ? `<select id="${id}" ${d}>${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : `<input id="${id}" type="${f.type || 'text'}" ${d} value="${esc(f.value || '')}" ${f.required ? 'required' : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''}>`;
    return `<label class="f" for="${id}">${esc(f.label)}${f.required ? ' (required)' : ''}${hint}${ctl}<span class="err" id="${id}-e"></span></label>`;
  }).join('')}</form>`;
  overlay('dialog', title, body, [
    { label: 'Cancel' },
    { label: confirm, kind, onClick: async (el) => {
      const v = {}; let bad = null;
      fields.forEach((f) => {
        const c = $('#fd-' + f.id, el), e = $('#fd-' + f.id + '-e', el); v[f.id] = c.value.trim(); e.textContent = '';
        if (f.required && !v[f.id]) { e.textContent = typeof f.required === 'string' ? f.required : `Enter ${f.label.toLowerCase()}.`; c.setAttribute('aria-invalid', 'true'); bad = bad || c; } else c.removeAttribute('aria-invalid');
      });
      if (bad) { bad.focus(); return false; }
      try { const r = await onSubmit(v); return r === false ? false : true; } catch (e) { $('#fd-err', el).textContent = e && e.message ? e.message : 'That did not work. Try again.'; return false; }
    } },
  ]);
}
export function confirmDialog({ title, body, confirm = 'Confirm', kind = 'primary', onConfirm }) {
  overlay('dialog', title, body, [{ label: 'Cancel' }, { label: confirm, kind, onClick: async () => { try { await onConfirm(); return true; } catch (e) { toast(e.message || 'That did not work.'); return false; } } }]);
}
