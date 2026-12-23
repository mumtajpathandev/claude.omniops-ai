// Usage: node tools/sample-data.ts [true|false]     (default true)
//   true  - load the demo data, replacing any sample rows already there:
//           the small three-type set in tenant "acme", and the dummy tenant "Acme Demo" built through the real bulk upload flow
//           (CSV files go to the git-ignored folder .sample/). Needs no network. See docs/sample-tenant.md.
//   false - remove the demo data and the .sample/ folder; your own data is not touched
import { rmSync } from 'node:fs';
import { buildRouter, selectBackend } from '../apps/api/src/storage/select.ts';
import { ensureRegistered } from '../apps/api/src/tenancy.ts';
import { loadSample, unloadSample, SAMPLE_TENANT } from '../apps/api/src/sample.ts';
import { loadLiveSample, unloadLiveSample } from '../apps/api/src/live-sample.ts';
import { DEMO_NAME, removeDemoTenant, seedDemoTenant } from './sample-tenant.ts';

const arg = (process.argv[2] ?? 'true').toLowerCase();
if (arg !== 'true' && arg !== 'false') {
  console.error('Pass true to load the sample data or false to remove it. Default is true.');
  process.exit(2);
}
// The same database the API would use: DATABASE_URL (PostgreSQL, needs the pg package) or OMNIOPS_DB (SQLite).
const choice = selectBackend(process.env);
const outDir = process.env['OMNIOPS_SAMPLE_DIR'] ?? '.sample';
const router = await buildRouter(choice.backend, process.env);
await ensureRegistered(router, SAMPLE_TENANT, 'sample-data'); // a development tool: the sample tenants are pooled
const acme = await router.forTenant(SAMPLE_TENANT);
if (arg === 'true') {
  console.log(`Loaded sample data into ${choice.label}: ${(await loadSample(acme, Date.now())).rows} rows.`);
  console.log((await loadLiveSample(acme, Date.now())) ? 'Loaded the live SAMPLE records (systems, initiatives, teams, people, commitments) into tenant acme.' : 'The live SAMPLE records were already loaded.');
  const r = await seedDemoTenant({ router, outDir: `${outDir}/acme-demo`, log: (l) => console.log(`  ${l}`) });
  console.log(`Loaded ${DEMO_NAME}: ${r.people} sign-in people, ${r.types} types, ${r.uploads.length} uploads, ${Object.entries(r.assets).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  console.log(`CSV files and evidence summary are in ${r.outDir}.`);
  console.log(`\n${r.digest}`);
} else {
  const rows = (await unloadSample(acme)).rows + (await unloadLiveSample(acme)) + (await removeDemoTenant(router));
  rmSync(outDir, { recursive: true, force: true });
  console.log(`Removed sample data from ${choice.label}: ${rows} rows, and the ${outDir} folder.`);
}
await router.close();
