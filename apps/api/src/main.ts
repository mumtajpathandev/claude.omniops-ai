import { randomBytes } from 'node:crypto';
import type { Principal } from '@omniops/domain';
import { SimConnector } from '@omniops/collector';
import { createApp } from './app.ts';
import { devDirectory } from './auth.ts';
import { loadStoredDirectories } from './people.ts';
import { identityModule } from './identity/module.ts';
import { selectBackend, buildRouter } from './storage/select.ts';
import { ACCOUNT_PREFIX } from './accounts.ts';
import { DEFAULT_ACCOUNTS_FILE, writeTestAccountsDoc } from './test-accounts.ts';

/** Entry point. Uses the dev principal directory (only when asked), password and single sign-on, and a simulated source. */
// The development login trusts a request header, so anyone who can reach the API could act as anyone.
// It starts only when someone has said so on purpose. Production signs people in with accounts or single sign-on (ROL-015, SEC-009).
const devLogin = process.env['OMNIOPS_DEV_LOGIN'] === 'true';
const production = process.env['NODE_ENV'] === 'production';
// A server-side secret signs browser sessions and single sign-on tokens (DEC-22, SEC-010).
const sessionSecret = process.env['OMNIOPS_SESSION_SECRET'] ?? '';
const port = Number(process.env['PORT'] ?? 8080);
// The database is chosen from the environment: DATABASE_URL (PostgreSQL) or OMNIOPS_DB (SQLite) (DEC-38, docs/database.md).
// The pg package is loaded only when DATABASE_URL is set. If it is missing, say how to add it and stop.
const choice = selectBackend(process.env);
let router;
try { router = await buildRouter(choice.backend, process.env); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }

// Test accounts (APP-009, SEC-015): on when OMNIOPS_SEED_TEST_ACCOUNTS=true; by default only with the development login, or when the database holds no accounts and this is not production.
const seedFlag = process.env['OMNIOPS_SEED_TEST_ACCOUNTS'];
const seedTestAccounts = seedFlag !== undefined ? seedFlag.trim().toLowerCase() === 'true'
  : devLogin || (!production && (await router.listAllConfigByPrefix(ACCOUNT_PREFIX)).length === 0);
const secretOk = sessionSecret.length >= 32;
if (!secretOk && !devLogin && !(seedTestAccounts && !production)) {
  console.error('Refusing to start: there is no safe way to sign people in. Set OMNIOPS_SESSION_SECRET (32 characters or more) and create the first administrator with OMNIOPS_BOOTSTRAP_ADMIN_EMAIL and OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD, or set OMNIOPS_DEV_LOGIN=true / OMNIOPS_SEED_TEST_ACCOUNTS=true for a private test deployment.');
  process.exit(1);
}
if (!secretOk) console.warn('OMNIOPS_SESSION_SECRET is not set: browser sessions end whenever the server restarts.');
if (seedTestAccounts && production) console.warn('WARNING: test accounts are enabled in production. Turn OMNIOPS_SEED_TEST_ACCOUNTS off for anything real.');

const appUrl = process.env['OMNIOPS_APP_URL'] ?? '';
const bootEmail = process.env['OMNIOPS_BOOTSTRAP_ADMIN_EMAIL'], bootPassword = process.env['OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD'];
// The development principals exist only for the header login. With password or single sign-on only, nobody is in the directory but the people stored or loaded.
const baseDirectory = devLogin ? devDirectory() : new Map<string, Principal>();
const accountsFile = process.env['OMNIOPS_TEST_ACCOUNTS_FILE'] ?? DEFAULT_ACCOUNTS_FILE;
const { server, identity } = createApp({
  devLogin,
  autoRegister: choice.autoRegisterTenants(devLogin),
  ...(secretOk ? { identity: identityModule({ fetch, sessionSecret, redirectUri: `${appUrl}/auth/callback` }), sessionSecret } : { sessionSecret: randomBytes(32).toString('hex') }),
  router,
  directory: await loadStoredDirectories(baseDirectory, router), // plus the people of any tenant stored with its own directory, such as the sample tenant
  appUrl,
  trustProxy: process.env['OMNIOPS_TRUST_PROXY'] === 'true' || Boolean(process.env['RAILWAY_ENVIRONMENT']),
  ...(appUrl.startsWith('https://') ? { secureCookies: true } : {}),
  ...(seedTestAccounts ? { seeding: { testAccounts: true, onAccountsCreated: (made) => { writeTestAccountsDoc(accountsFile, made, new Date()); console.log(`Created ${made.length} test accounts. Their credentials are in ${accountsFile} (never printed here).`); } } } : {}),
  ...(bootEmail && bootPassword ? { bootstrapAdmin: { email: bootEmail, password: bootPassword } } : {}),
  // A vault reference vault:mail/resend is read from the environment variable VAULT_MAIL_RESEND (Railway variables).
  secret: (ref) => process.env[`VAULT_${ref.replace(/^vault:/, '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`],
  connectorFor: () => new SimConnector(), // no real connectors yet; the simulated source starts empty
});
// Pull syncs (Entra ID, Google Workspace, Okta) run when their interval is due; checked once a minute.
const tick = (): void => { void (identity?.runDueSyncs() ?? Promise.resolve([])).catch((e) => console.error(e)).then(() => setTimeout(tick, 60_000)); };
if (identity) setTimeout(tick, 60_000);
server.listen(port, '0.0.0.0', () => console.log(`OmniOps API listening on :${port}, database ${choice.label}`));
