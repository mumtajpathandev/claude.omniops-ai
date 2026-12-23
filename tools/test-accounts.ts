// Usage: node tools/test-accounts.ts
//   Makes new random passwords for every test account (sample tenant "Acme Demo" and the platform realm), stores only their hashes in the
//   database the API uses (DATABASE_URL, or OMNIOPS_DB, default data/omniops.sqlite), ends their sessions and rewrites docs/test-accounts.md
//   (or OMNIOPS_TEST_ACCOUNTS_FILE). Test accounts only; never use this against a production database. Passwords are written to the file, never printed.
import { buildRouter, selectBackend } from '../apps/api/src/storage/select.ts';
import { DEFAULT_ACCOUNTS_FILE, rotateTestAccounts } from '../apps/api/src/test-accounts.ts';

const choice = selectBackend(process.env);
const file = process.env['OMNIOPS_TEST_ACCOUNTS_FILE'] ?? DEFAULT_ACCOUNTS_FILE;
if (process.env['NODE_ENV'] === 'production') { console.error('Refusing to run: test accounts are never for production.'); process.exit(1); }
const router = await buildRouter(choice.backend, process.env);
const n = await rotateTestAccounts({ router, file });
await router.close();
console.log(`Rotated ${n} test accounts in ${choice.label}. New credentials are in ${file}.`);
