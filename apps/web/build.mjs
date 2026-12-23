#!/usr/bin/env node
/* Dependency-free build: copies src/ to dist/ and stamps asset URLs with a content hash so a new release is never served stale.
   Output uses relative URLs only (hash routing), so it works when the API serves dist/ at "/". Usage: node apps/web/build.mjs */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src'), dist = join(here, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(src, dist, { recursive: true });

const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
const h = createHash('sha256');
for (const f of files(src).sort()) h.update(f).update(readFileSync(f));
const v = h.digest('hex').slice(0, 10);
const idx = join(dist, 'index.html');
writeFileSync(idx, readFileSync(idx, 'utf8').replaceAll('__BUILD__', v));
console.log(`Built apps/web/dist (${files(dist).length} files, build ${v})`);
