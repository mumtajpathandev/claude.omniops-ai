import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Hosts the front end (APP-004 to APP-007). `apps/web/dist` is served at / with a single-page fallback; the offline prototype (apps/prototype/index.html, built
 * by `node apps/prototype/build.cjs`) is served unchanged at /prototype/. API paths (/v1, /scim) are never answered here.
 */
export interface StaticOptions { webDir?: string; prototypeFile?: string; https?: (req: IncomingMessage) => boolean }
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const DEFAULT_WEB_DIR = join(ROOT, 'apps/web/dist');
export const DEFAULT_PROTOTYPE = join(ROOT, 'apps/prototype/index.html');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
};

/** The policy for the web app: every script and style is a separate same-origin file, nothing inline, calls only to this site (APP-005). */
export const WEB_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const sha256 = (s: string): string => createHash('sha256').update(s).digest('base64');
/** The policy for the prototype page: its one inline script and one inline style are allowed by hash; Google Fonts is the only outside address and nothing may call out. */
export function prototypeCsp(html: string): string {
  const hashes = (tag: string): string => [...html.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => `'sha256-${sha256(m[1]!)}'`).join(' ');
  // The prototype also writes style attributes, which a hash cannot allow, so styles are allowed inline. Scripts are not.
  return `default-src 'none'; script-src ${hashes('script') || "'none'"}; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}

function baseHeaders(https: boolean): Record<string, string> {
  return { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...(https ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}) };
}

async function send(req: IncomingMessage, res: ServerResponse, file: string, headers: Record<string, string>): Promise<boolean> {
  let info; let body: Uint8Array;
  try { info = await stat(file); if (!info.isFile()) return false; body = await readFile(file); } catch { return false; }
  const etag = `"${createHash('sha1').update(body).digest('base64url').slice(0, 27)}"`;
  const all = { ...headers, 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', etag };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, all); res.end(); return true; }
  res.writeHead(200, { ...all, 'content-length': String(body.length) });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

/** True when the path belongs to the API and must never get a page. */
export const isApiPath = (path: string): boolean => path === '/v1' || path.startsWith('/v1/') || path === '/scim' || path.startsWith('/scim/');

/** Answers a GET or HEAD for a page or file. Returns false when the request is not for static hosting at all. */
export async function serveStatic(req: IncomingMessage, res: ServerResponse, o: StaticOptions = {}): Promise<boolean> {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') return false;
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { path = '/'; }
  if (isApiPath(path)) return false;
  const https = o.https?.(req) ?? false;
  const base = baseHeaders(https);

  if (path === '/prototype' || path === '/prototype/' || path === '/prototype/index.html') {
    const file = o.prototypeFile ?? DEFAULT_PROTOTYPE;
    let html: string;
    try { html = await readFile(file, 'utf8'); } catch { return plain(res, 404, 'The sample prototype has not been built. Run: node apps/prototype/build.cjs', base); }
    res.writeHead(200, { ...base, 'content-type': TYPES['.html']!, 'cache-control': 'no-cache', 'content-security-policy': prototypeCsp(html) });
    res.end(method === 'HEAD' ? undefined : html);
    return true;
  }
  if (path.startsWith('/prototype/')) return plain(res, 404, 'Not found.', base);

  const dir = o.webDir ?? DEFAULT_WEB_DIR;
  const safe = normalize(path).replace(/^([/\\])+/, '');
  const target = join(dir, safe);
  const inside = target === dir || target.startsWith(dir + sep);
  const hashed = /[.-][0-9a-f]{8,}\.[a-z0-9]+$/i.test(safe);
  if (inside && safe && extname(safe) && !safe.endsWith('index.html')) {
    if (await send(req, res, target, { ...base, 'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' })) return true;
    if (extname(safe) !== '.html') return plain(res, 404, 'Not found.', base);
  }
  // Any other path is a screen of the single-page app: serve the shell and let the app route it.
  if (await send(req, res, join(dir, 'index.html'), { ...base, 'cache-control': 'no-cache', 'content-security-policy': WEB_CSP })) return true;
  return plain(res, 503, 'The web app has not been built. Run: node apps/web/build.mjs', base);
}

function plain(res: ServerResponse, status: number, text: string, base: Record<string, string>): true {
  res.writeHead(status, { ...base, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(text);
  return true;
}
