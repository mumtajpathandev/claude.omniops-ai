import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SimConnector } from '@omniops/collector';
import { createApp } from './app.ts';
import { devDirectory } from './auth.ts';
import { Store } from './store.ts';

/** Development entry point. Uses the dev principal directory and a simulated source. */
// The development login trusts a request header, so anyone who can reach the API could act as anyone.
// It starts only when someone has said so on purpose. Production uses single sign-on (ROL-015).
if (process.env['OMNIOPS_DEV_LOGIN'] !== 'true') {
  console.error('Refusing to start: the development login is not safe on a public address. Set OMNIOPS_DEV_LOGIN=true for a private test deployment, or connect single sign-on.');
  process.exit(1);
}
const port = Number(process.env['PORT'] ?? 8080);
const dbPath = process.env['OMNIOPS_DB'] ?? 'data/omniops.sqlite';
mkdirSync(dirname(dbPath), { recursive: true });
const store = new Store(dbPath);
const { server } = createApp({
  store,
  directory: devDirectory(),
  appUrl: process.env['OMNIOPS_APP_URL'] ?? '',
  // A vault reference vault:mail/resend is read from the environment variable VAULT_MAIL_RESEND (Railway variables).
  secret: (ref) => process.env[`VAULT_${ref.replace(/^vault:/, '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`],
  connectorFor: () => new SimConnector(), // no real connectors yet; the simulated source starts empty
});
server.listen(port, '0.0.0.0', () => console.log(`OmniOps API (dev) listening on :${port}, database ${dbPath}`));
