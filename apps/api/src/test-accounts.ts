import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { SAMPLE_TENANT_ID, seedTestAccounts, type SeededAccount } from './accounts.ts';
import type { Directory } from './auth.ts';
import { loadLiveSample } from './live-sample.ts';
import type { StorageRouter } from './storage/router.ts';

/** Where the test credentials are written. */
export const DEFAULT_ACCOUNTS_FILE = 'docs/test-accounts.md';
export const BANNER = 'Test accounts only; never enable in production; rotate with `node tools/test-accounts.ts`.';

/** The document that lists the test credentials (APP-009). It is the only place the passwords exist; the database keeps hashes. */
export function renderTestAccountsDoc(created: SeededAccount[], at: Date, note = ''): string {
  const row = (a: SeededAccount): string => `| \`${a.email}\` | \`${a.password}\` | ${a.label} | ${a.level ?? 'n/a'} | ${a.realm} |`;
  const head = '| Email | Password | Role | Level | Realm |\n|---|---|---|---|---|';
  const tenant = created.filter((a) => a.realm === 'tenant'), platform = created.filter((a) => a.realm === 'platform');
  return `# Test accounts

> **${BANNER}**

Generated ${at.toISOString()}. These are TEST credentials for the owner's own development of OmniOps AI. The passwords are random and exist only in this file;
the database stores only scrypt hashes (SEC-009). Do not copy them anywhere, do not use them for anything real, and never enable the test accounts in production (SEC-015).
${note ? `\n${note}\n` : ''}
Sign in at the app's address. Choose **Organisation sign-in** for the first table and **Operator sign-in** for the second.

## Organisation sign-in: Acme Demo (SAMPLE data)

${head}
${tenant.map(row).join('\n')}

## Operator sign-in (platform realm)

${head}
${platform.map(row).join('\n')}

## How they are made and changed

- Created at startup when \`OMNIOPS_SEED_TEST_ACCOUNTS=true\` (on by default only with \`OMNIOPS_DEV_LOGIN=true\`, or when the database is empty and \`NODE_ENV\` is not \`production\`). Starting again changes nothing.
- \`node tools/test-accounts.ts\` makes new passwords for all of them, rewrites this file and ends their sessions. It uses the same database as the API (\`OMNIOPS_DB\` or \`DATABASE_URL\`).
`;
}

export function writeTestAccountsDoc(file: string, created: SeededAccount[], at: Date, note = ''): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderTestAccountsDoc(created, at, note));
}

/** New passwords for every test account, the document rewritten, and the sample data present. Returns how many accounts were changed. */
export async function rotateTestAccounts(o: { router: StorageRouter; directory?: Directory; now?: () => Date; file?: string }): Promise<number> {
  const now = o.now ?? (() => new Date());
  const made = await seedTestAccounts({ router: o.router, directory: o.directory ?? new Map(), now, rotate: true });
  await loadLiveSample(await o.router.forTenant(SAMPLE_TENANT_ID), now().getTime());
  writeTestAccountsDoc(o.file ?? DEFAULT_ACCOUNTS_FILE, made, now());
  return made.length;
}
