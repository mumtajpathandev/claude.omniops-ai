/* API client. Same-origin fetch with the HttpOnly session cookie; the CSRF token is echoed in a header on every change.
   No token or secret is ever written to localStorage or sessionStorage. Errors become plain sentences. */
export const bus = new EventTarget();
export class ApiError extends Error {
  constructor(status, code, message, extra = {}) { super(message); this.status = status; this.code = code; Object.assign(this, extra); }
}
let csrfMem = '';
export const setCsrf = (t) => { csrfMem = t || ''; };
const cookie = (n) => document.cookie.split('; ').map((c) => c.split('=')).find((c) => c[0] === n)?.[1];
const csrf = () => decodeURIComponent(cookie('omniops_csrf') || '') || csrfMem;

const FALLBACK = {
  400: 'That request was not understood. Check what you entered and try again.',
  404: 'That item could not be found. It may have been removed. Refresh the page.',
  409: 'That cannot be done in the item\u2019s current state. Refresh the page to see where it stands.',
  422: 'Some of what you entered is not valid. Check it and try again.',
  429: 'Too many attempts. Wait a little and try again.',
};
/** method: GET|POST|DELETE ...; opts.auth=false means a 401 is an answer (sign-in), not a session ending. */
export async function api(method, path, body, opts = {}) {
  const m = method.toUpperCase();
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (m !== 'GET' && m !== 'HEAD') headers['x-csrf-token'] = csrf();
  let res;
  try {
    res = await fetch(path, { method: m, headers, credentials: 'same-origin', cache: 'no-store', ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  } catch {
    bus.dispatchEvent(new CustomEvent('offline'));
    throw new ApiError(0, 'NETWORK', 'OmniOps cannot be reached. Check your connection, then try again.');
  }
  bus.dispatchEvent(new CustomEvent('online'));
  let json = null;
  try { json = await res.json(); } catch { /* not JSON: handled below */ }
  if (res.ok) return json;
  const e = json && json.error ? json.error : null;
  const retryAfter = Number(res.headers.get('retry-after')) || null;
  if (res.status === 401 && opts.auth !== false) bus.dispatchEvent(new CustomEvent('unauthenticated'));
  const message = (e && e.message) || (res.status === 401 ? 'You are not signed in.' : res.status === 403 ? 'You are not allowed to do that.' : res.status >= 500 ? 'Something went wrong on our side. Try again in a moment. If it keeps happening, tell your administrator.' : FALLBACK[res.status] || 'That did not work. Try again.');
  throw new ApiError(res.status, (e && e.code) || 'ERROR', message, { retryAfter });
}
export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);
