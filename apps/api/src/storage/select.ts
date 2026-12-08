import type { SqlClient } from './postgres.ts';
import { PostgresStorage, PostgresTenantRegistry } from './postgres.ts';
import { StorageRouter, type TargetOpener } from './router.ts';
import { sqliteOpener } from './sqlite.ts';
import { InMemoryTenantRegistry, SqliteTenantRegistry, type TenantRegistry } from './registry.ts';

/** Which database the API runs on, chosen from the environment (DEC-38, ARC-025). */
export type Backend = { kind: 'sqlite'; path: string } | { kind: 'postgres'; url: string; platformUrl: string };

/** DATABASE_URL selects PostgreSQL; otherwise OMNIOPS_DB (default data/omniops.sqlite) selects SQLite. */
export function chooseBackend(env: Record<string, string | undefined>): Backend {
  const url = env['DATABASE_URL'];
  if (url) return { kind: 'postgres', url, platformUrl: env['PLATFORM_DATABASE_URL'] || url };
  return { kind: 'sqlite', path: env['OMNIOPS_DB'] || 'data/omniops.sqlite' };
}

/** A vault reference vault:db/acme is read from the variable VAULT_DB_ACME, the same rule as every other vault reference (docs/deployment.md). */
export function vaultVariable(ref: string): string { return `VAULT_${ref.replace(/^vault:/, '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`; }

/** The reference of the shared (pooled) database. It resolves to DATABASE_URL (PostgreSQL) or OMNIOPS_DB (SQLite). */
export const POOLED_TARGET = 'vault:db/pooled';

/** The `pg` package, loaded only when PostgreSQL is chosen. It is not a dependency of the repository yet (docs/database.md). */
export type Importer = (name: string) => Promise<any>;
export async function loadPg(importer: Importer = (n) => import(n)): Promise<new (o: { connectionString: string }) => SqlClient> {
  let mod: any;
  try { mod = await importer('pg'); } catch {
    throw new Error('DATABASE_URL is set but the "pg" package is not installed. Run "pnpm add pg" in apps/api (needs network access), or unset DATABASE_URL to use SQLite.');
  }
  const Pool = mod?.Pool ?? mod?.default?.Pool;
  if (typeof Pool !== 'function') throw new Error('The "pg" package was found but has no Pool class; use pg version 8.');
  return Pool;
}

/** Opens PostgreSQL databases by vault reference: each reference resolves to a connection string held in the environment. */
export function postgresOpener(resolve: (ref: string) => string | undefined, Pool: new (o: { connectionString: string }) => SqlClient): TargetOpener {
  return async (ref) => {
    const url = resolve(ref);
    if (!url) throw new Error(`the reference ${ref} is not set up on this server (set ${vaultVariable(ref)})`);
    return new PostgresStorage(new Pool({ connectionString: url }));
  };
}

/** The router for a chosen backend. Registry: PostgreSQL control plane, or a SQLite file next to the data (OMNIOPS_REGISTRY), or memory. */
export async function buildRouter(backend: Backend, env: Record<string, string | undefined>, importer?: Importer): Promise<StorageRouter> {
  if (backend.kind === 'postgres') {
    const Pool = await loadPg(importer);
    const resolve = (ref: string): string | undefined => (ref === POOLED_TARGET ? backend.url : env[vaultVariable(ref)]);
    return new StorageRouter({ registry: new PostgresTenantRegistry(new Pool({ connectionString: backend.platformUrl })), open: postgresOpener(resolve, Pool) });
  }
  const resolve = (ref: string): string | undefined => (ref === POOLED_TARGET ? backend.path : env[vaultVariable(ref)]);
  const registry: TenantRegistry = env['OMNIOPS_REGISTRY'] ? new SqliteTenantRegistry(env['OMNIOPS_REGISTRY']) : new InMemoryTenantRegistry();
  return new StorageRouter({ registry, open: sqliteOpener(resolve) });
}
