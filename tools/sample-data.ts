// Usage: node tools/sample-data.ts [true|false]     (default true)
//   true  - load the demo data, replacing any sample rows already there
//   false - remove the demo data; your own data is not touched
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Store } from '../apps/api/src/store.ts';
import { loadSample, unloadSample } from '../apps/api/src/sample.ts';

const arg = (process.argv[2] ?? 'true').toLowerCase();
if (arg !== 'true' && arg !== 'false') {
  console.error('Pass true to load the sample data or false to remove it. Default is true.');
  process.exit(2);
}
const path = process.env['OMNIOPS_DB'] ?? 'data/omniops.sqlite';
mkdirSync(dirname(path), { recursive: true });
const store = new Store(path);
if (arg === 'true') console.log(`Loaded sample data into ${path}: ${loadSample(store, Date.now()).rows} rows.`);
else console.log(`Removed sample data from ${path}: ${unloadSample(store).rows} rows.`);
store.close();
