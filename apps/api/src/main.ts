import type { Principal } from '@omniops/domain';
import { SimConnector } from '@omniops/collector';
import { createApp } from './app.ts';
import { devDirectory } from './auth.ts';
import { loadStoredDirectories } from './people.ts';
import { identityModule } from './identity/module.ts';
import { selectBackend, buildRouter } from './storage/select.ts';

/** Development entry point. Uses the dev principal directory and a simulated source. */
// The development login trusts a request header, so anyone who can reach the API could act as anyone.
// It starts only when someone has said so on purpose. Production uses single sign-on (ROL-015).
const devLogin = process.env['OMNIOPS_DEV_LOGIN'] === 'true';
// Per-tenant single sign-on needs a server-side secret to sign session tokens (DEC-22). With it, the header login can stay off.
const sessionSecret = process.env['OMNIOPS_SESSION_SECRET'] ?? '';
if (!devLogin && sessionSecret.length < 32) {
  console.error('Refusing to start: the development login is not safe on a public address. Set OMNIOPS_DEV_LOGIN=true for a private test deployment, or set OMNIOPS_SESSION_SECRET (32 characters or more) to sign people in with single sign-on.');
  process.exit(1);
}
const port = Number(process.env['PORT'] ?? 8080);
// The database is chosen from the environment: DATABASE_URL (PostgreSQL) or OMNIOPS_DB (SQLite) (DEC-38, docs/database.md).
// The pg package is loaded only when DATABASE_URL is set. If it is missing, say how to add it and stop.
const choice = selectBackend(process.env);
let router;
try { router = await buildRouter(choice.backend, process.env); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }
const appUrl = process.env['OMNIOPS_APP_URL'] ?? '';
// The development principals exist only for the header login. With single sign-on only, nobody is in the directory but the people the identity module loads.
const baseDirectory = devLogin ? devDirectory() : new Map<string, Principal>();
const { server, identity } = createApp({
  devLogin,
  autoRegister: choice.autoRegisterTenants(devLogin),
  ...(sessionSecret.length >= 32 ? { identity: identityModule({ fetch, sessionSecret, redirectUri: `${appUrl}/auth/callback` }) } : {}),
  router,
  directory: await loadStoredDirectories(baseDirectory, router), // plus the people of any tenant stored with its own directory, such as the sample tenant
  appUrl,
  // A vault reference vault:mail/resend is read from the environment variable VAULT_MAIL_RESEND (Railway variables).
  secret: (ref) => process.env[`VAULT_${ref.replace(/^vault:/, '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`],
  connectorFor: () => new SimConnector(), // no real connectors yet; the simulated source starts empty
});
// Pull syncs (Entra ID, Google Workspace, Okta) run when their interval is due; checked once a minute.
const tick = (): void => { void (identity?.runDueSyncs() ?? Promise.resolve([])).catch((e) => console.error(e)).then(() => setTimeout(tick, 60_000)); };
if (identity) setTimeout(tick, 60_000);
server.listen(port, '0.0.0.0', () => console.log(`OmniOps API (dev) listening on :${port}, database ${choice.label}`));
