import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SimConnector } from '@omniops/collector';
import { createApp } from './app.ts';
import { devDirectory } from './auth.ts';
import { Store } from './store.ts';

/** Development entry point. Uses the dev principal directory and a simulated source. */
const port = Number(process.env['PORT'] ?? 8080);
const dbPath = process.env['OMNIOPS_DB'] ?? 'data/omniops.sqlite';
mkdirSync(dirname(dbPath), { recursive: true });
const store = new Store(dbPath);
const { server } = createApp({
  store,
  directory: devDirectory(),
  connectorFor: () => new SimConnector(), // no real connectors yet; the simulated source starts empty
});
server.listen(port, () => console.log(`OmniOps API (dev) listening on :${port}, database ${dbPath}`));
