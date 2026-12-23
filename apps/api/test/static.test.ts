import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { startApp, type Running } from './web-helpers.ts';
import { WEB_CSP, prototypeCsp } from '../src/static.ts';

const DIR = '.sample/test-static';
let r: Running; let empty: Running;
const INDEX = '<!doctype html><html><head><link rel="stylesheet" href="/style.css"></head><body><div id="app"></div><script type="module" src="/assets/app.1234abcd.js"></script></body></html>';
const PROTO = '<!doctype html><html><head><style>\nbody{margin:0}\n</style></head><body><script>\n\'use strict\';var a=1;\n</script></body></html>';
before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(`${DIR}/dist/assets`, { recursive: true });
  writeFileSync(`${DIR}/dist/index.html`, INDEX); writeFileSync(`${DIR}/dist/style.css`, 'body{color:#000}'); writeFileSync(`${DIR}/dist/assets/app.1234abcd.js`, 'export {}');
  writeFileSync(`${DIR}/dist/assets/logo.svg`, '<svg/>'); writeFileSync(`${DIR}/secret.txt`, 'outside');
  writeFileSync(`${DIR}/proto.html`, PROTO);
  r = await startApp({ hosting: { webDir: `${DIR}/dist`, prototypeFile: `${DIR}/proto.html` }, secureCookies: true }, false);
  empty = await startApp({ hosting: { webDir: `${DIR}/missing`, prototypeFile: `${DIR}/missing.html` } }, false);
});
after(async () => { await r.close(); await empty.close(); rmSync(DIR, { recursive: true, force: true }); });
const get = (base: string, path: string, headers: Record<string, string> = {}, method = 'GET') => fetch(base + path, { method, headers });

test('APP-004, APP-005: the web page is served at / with a strict policy and no-cache; the policy allows no inline script or style', async () => {
  const x = await get(r.base, '/');
  assert.equal(x.status, 200); assert.equal(await x.text(), INDEX);
  assert.equal(x.headers.get('content-type'), 'text/html; charset=utf-8'); assert.equal(x.headers.get('cache-control'), 'no-cache');
  assert.equal(x.headers.get('content-security-policy'), WEB_CSP);
  assert.doesNotMatch(WEB_CSP, /unsafe-inline|unsafe-eval|https?:/); assert.match(WEB_CSP, /connect-src 'self'/); assert.match(WEB_CSP, /frame-ancestors 'none'/); assert.match(WEB_CSP, /script-src 'self'/);
  assert.equal(x.headers.get('x-content-type-options'), 'nosniff'); assert.equal(x.headers.get('referrer-policy'), 'no-referrer');
  assert.match(x.headers.get('strict-transport-security')!, /max-age=31536000/, 'over https');
  const etag = x.headers.get('etag')!;
  assert.equal((await get(r.base, '/', { 'if-none-match': etag })).status, 304);
  const head = await get(r.base, '/', {}, 'HEAD'); assert.equal(head.status, 200); assert.equal(await head.text(), '');
  assert.equal((await get(r.base, '/app')).status, 200, '/app is a screen of the single-page app too');
  const notHttps = await get(empty.base, '/'); await notHttps.text(); assert.equal(notHttps.headers.get('strict-transport-security'), null);
});

test('APP-004: files are cached by name: hashed ones forever, others revalidated; unknown files are 404; screens fall back to the page', async () => {
  const hashed = await get(r.base, '/assets/app.1234abcd.js');
  assert.equal(hashed.headers.get('cache-control'), 'public, max-age=31536000, immutable'); assert.equal(hashed.headers.get('content-type'), 'text/javascript; charset=utf-8'); assert.equal(await hashed.text(), 'export {}');
  const css = await get(r.base, '/style.css'); assert.equal(css.headers.get('cache-control'), 'no-cache'); assert.equal(css.headers.get('content-type'), 'text/css; charset=utf-8'); await css.text();
  const svg = await get(r.base, '/assets/logo.svg'); assert.equal(svg.headers.get('content-type'), 'image/svg+xml'); await svg.text();
  const missing = await get(r.base, '/assets/gone.js'); assert.equal(missing.status, 404); await missing.text();
  const screen = await get(r.base, '/initiatives/ini-3?tab=x'); assert.equal(screen.status, 200); assert.equal(await screen.text(), INDEX);
  assert.equal((await get(r.base, '/index.html')).status, 200);
  assert.equal((await get(r.base, '/auth/callback?code=1')).status, 200, 'the single sign-on return address is a screen');
  assert.equal(await (await get(r.base, '/missing.html')).text(), INDEX, 'an unknown page is a screen');
});

test('APP-004: a path cannot climb out of the web folder', async () => {
  for (const p of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/assets/../../secret.txt', '/%00', '/%E0%A4%A']) {
    const x = await get(r.base, p); const t = await x.text();
    assert.notEqual(t, 'outside', p); assert.ok(x.status === 200 || x.status === 404, p);
  }
});

test('APP-004: API paths are never answered with a page; unknown methods are not hosted', async () => {
  const a = await get(r.base, '/v1/nothing'); assert.equal(a.status, 401, 'the API answers, not the page'); assert.equal((await a.json() as any).error.code, 'UNAUTHENTICATED');
  assert.equal(a.headers.get('cache-control'), 'no-store'); assert.equal(a.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await get(r.base, '/v1/health')).status, 200);
  const scim = await get(r.base, '/scim/v2/Users'); assert.notEqual(await scim.text(), INDEX);
  const post = await fetch(r.base + '/', { method: 'POST', body: '{}' }); assert.equal(post.status, 401); await post.text();
});

test('APP-006: the prototype is served unchanged at /prototype/ with its own policy: one hashed script, no outside calls', async () => {
  const x = await get(r.base, '/prototype/'); const html = await x.text();
  assert.equal(x.status, 200); assert.equal(html, PROTO);
  const csp = x.headers.get('content-security-policy')!;
  const h = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
  assert.match(csp, new RegExp(`script-src ${h("\n'use strict';var a=1;\n").replace(/[$()*+.?[\\\]^{|}]/g, '\\$&')}`));
  assert.match(csp, /connect-src 'none'/); assert.match(csp, /font-src https:\/\/fonts\.gstatic\.com/); assert.match(csp, /style-src 'unsafe-inline' https:\/\/fonts\.googleapis\.com/);
  assert.doesNotMatch(csp.split(';').find((d) => d.trim().startsWith('script-src'))!, /unsafe-inline/);
  assert.equal((await get(r.base, '/prototype')).status, 200); assert.equal((await get(r.base, '/prototype/index.html')).status, 200);
  assert.equal(x.headers.get('cache-control'), 'no-cache');
  const head = await get(r.base, '/prototype/', {}, 'HEAD'); assert.equal(await head.text(), '');
  const other = await get(r.base, '/prototype/other.js'); assert.equal(other.status, 404); await other.text();
  assert.equal(prototypeCsp('<html></html>').includes("script-src 'none'"), true, 'no script, no allowance');
});

test('APP-007: with nothing built the API still runs and says plainly what to build', async () => {
  const page = await get(empty.base, '/'); assert.equal(page.status, 503); assert.match(await page.text(), /node apps\/web\/build\.mjs/);
  const proto = await get(empty.base, '/prototype/'); assert.equal(proto.status, 404); assert.match(await proto.text(), /apps\/prototype\/build\.cjs/);
  assert.equal((await get(empty.base, '/v1/health')).status, 200);
  const asset = await get(empty.base, '/assets/app.js'); assert.equal(asset.status, 404); await asset.text();
});

test('APP-006: the real prototype build is found at its default place', async () => {
  const plain = await startApp({}, false);
  try {
    const x = await get(plain.base, '/prototype/'); const html = await x.text();
    assert.equal(x.status, 200); assert.match(html, /OmniOps AI \(sample data\)/); assert.match(x.headers.get('content-security-policy')!, /script-src 'sha256-/);
    const web = await get(plain.base, '/'); await web.text(); assert.ok([200, 503].includes(web.status), 'the web app is served once it is built, else 503');
  } finally { await plain.close(); }
});
