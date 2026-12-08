// Usage: node tools/sample-data.ts [true|false]     (default true)
//   true  - load the demo data, replacing any sample rows already there:
//           the small three-type set in tenant "acme", and the dummy tenant "Acme Demo" built through the real bulk upload flow
//           (CSV files go to the git-ignored folder .sample/). Needs no network. See docs/sample-tenant.md.
//   false - remove the demo data and the .sample/ folder; your own data is not touched
import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { Store } from '../apps/api/src/store.ts';
import { loadSample, unloadSample } from '../apps/api/src/sample.ts';
import { DEMO_NAME, removeDemoTenant, seedDemoTenant } from './sample-tenant.ts';

const arg = (process.argv[2] ?? 'true').toLowerCase();
if (arg !== 'true' && arg !== 'false') {
  console.error('Pass true to load the sample data or false to remove it. Default is true.');
  process.exit(2);
}
const path = process.env['OMNIOPS_DB'] ?? 'data/omniops.sqlite';
const outDir = process.env['OMNIOPS_SAMPLE_DIR'] ?? '.sample';
mkdirSync(dirname(path), { recursive: true });
const store = new Store(path);
if (arg === 'true') {
  console.log(`Loaded sample data into ${path}: ${loadSample(store, Date.now()).rows} rows.`);
  const r = await seedDemoTenant({ store, outDir: `${outDir}/acme-demo`, log: (l) => console.log(`  ${l}`) });
  console.log(`Loaded ${DEMO_NAME}: ${r.people} sign-in people, ${r.types} types, ${r.uploads.length} uploads, ${Object.entries(r.assets).map(([k, n]) => `${n} ${k}`).join(', ')}.`);
  console.log(`CSV files and evidence summary are in ${r.outDir}.`);
  console.log(`\n${r.digest}`);
} else {
  const rows = unloadSample(store).rows + removeDemoTenant(store);
  rmSync(outDir, { recursive: true, force: true });
  console.log(`Removed sample data from ${path}: ${rows} rows, and the ${outDir} folder.`);
}
store.close();
