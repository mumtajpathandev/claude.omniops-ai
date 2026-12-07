import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * Four-step review before every commit (MASTER-PRD DOC-010). Runs the mechanical parts and prints what a person must still judge.
 * Usage: pnpm review
 */
const sh = (c: string): string => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return `FAILED\n${String((e as { stdout?: string }).stdout ?? '')}`; } };
const staged = sh('git diff --name-only HEAD').split('\n').filter(Boolean).concat(sh('git ls-files --others --exclude-standard').split('\n').filter(Boolean));
let bad = 0;
const step = (n: number, title: string, problems: string[]) => {
  console.log(`\nStep ${n}: ${title}`);
  if (!problems.length) console.log('  ok');
  for (const p of problems) { console.log(`  - ${p}`); bad++; }
};

// 1. Requirements and documents
const p1: string[] = [];
const code = staged.filter((f) => /^(apps|packages)\/.*\/src\//.test(f));
if (code.length && !staged.includes('docs/prd/MASTER-PRD.md')) p1.push('Code changed but the Master PRD did not. New behaviour needs requirement IDs and a change-log line.');
if (staged.includes('docs/prd/MASTER-PRD.md')) {
  const prd = readFileSync('docs/prd/MASTER-PRD.md', 'utf8');
  const v = /\*\*Version\*\* \| (\S+)/.exec(prd)?.[1];
  if (!v || !prd.includes(`| ${v} |`)) p1.push(`The version ${v} has no change-log row.`);
  if (/see (docs|the supporting)\//i.test(prd)) p1.push('The PRD points to another document; it must stand alone (DOC-009).');
}
if (staged.some((f) => f.startsWith('apps/prototype/src/')) && !staged.includes('apps/prototype/index.html')) p1.push('Prototype source changed but index.html was not rebuilt (pnpm prototype:build).');
step(1, 'Requirements and documents', p1);

// 2. Code correctness and security
const p2: string[] = [];
for (const f of staged.filter((x) => /\.(ts|js|cjs|json|yml)$/.test(x) && !x.endsWith('pnpm-lock.yaml') && !x.startsWith('tools/review.ts') && !x.includes('/test/') && x !== 'apps/prototype/index.html')) {
  let t = ''; try { t = readFileSync(f, 'utf8'); } catch { continue; }
  if (/(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|re_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})/.test(t)) p2.push(`${f}: looks like a secret.`);
  if (/\bconsole\.log\(.*(password|secret|token)/i.test(t)) p2.push(`${f}: logs something secret-like.`);
}
if (staged.some((f) => /^data\/|\.sqlite$/.test(f))) p2.push('A database or data file is staged. The pushed repository carries no data.');
step(2, 'Code correctness and security (also read the diff for server-side authorization and tenant scoping)', p2);

// 3. Tests and checks
const out = sh('pnpm run ci 2>&1');
const p3: string[] = [];
if (/ELIFECYCLE|FAILED/.test(out)) p3.push('pnpm run ci failed. Run it and fix the first error.\n' + out.split('\n').filter((l) => /error|not ok|fail|threshold/i.test(l)).slice(0, 8).join('\n'));
step(3, 'Tests, coverage gate, typecheck, requirement trace', p3);

// 4. Experience
const p4: string[] = [];
if (staged.some((f) => f.startsWith('apps/prototype/src/'))) console.log('\n  Prototype changed: open it in a browser, check every changed screen at desktop and phone width, with the keyboard, and that disabled actions say why.');
step(4, 'Experience, prototype and project documents in step', p4);

console.log(bad ? `\nReview found ${bad} problem(s). Fix them before committing.` : '\nReview passed. List the four steps in the commit message.');
process.exit(bad ? 1 : 0);
