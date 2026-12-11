import type { SqlClient } from './postgres.ts';
import { PostgresStorage, PostgresTenantRegistry } from './postgres.ts';
import { StorageRouter, type TargetOpener } from './router.ts';
import { sqliteOpener } from './sqlite.ts';
import { existsSync } from 'node:fs';
import { InMemoryTenantRegistry, POOLED_TARGET, SqliteTenantRegistry, type TenantRegistry } from './registry.ts';
import { Store } from '../store.ts';
import { RoutingError } from './router.ts';
import { ensureRegistered } from '../tenancy.ts';

/** Which database the API runs on, chosen from the environment (DEC-38, ARC-025). */
export type Backend = { kind: 'sqlite'; path: string } | { kind: 'postgres'; url: string; platformUrl: string };

/** DATABASE_URL selects PostgreSQL; otherwise OMNIOPS_DB (default data/omniops.sqlite) selects SQLite. */
export function chooseBackend(env: Record<string, string | undefined>): Backend {
  const url = env['DATABASE_URL'];
  if (url) return { kind: 'postgres', url, platformUrl: env['PLATFORM_DATABASE_URL'] || url };
  return { kind: 'sqlite', path: env['OMNIOPS_DB'] || 'data/omniops.sqlite' };
}

/** What main.ts starts from: the backend, a log label with no credentials in it, and whether tenants that nobody registered are registered as pooled on first use. */
export interface BackendChoice {
  backend: Backend;
  /** Safe to print: PostgreSQL shows host, port and database name, never the user or the password. */
  label: string;
  /**
   * SQLite is one local file with no provisioning step, so a person's tenant is registered as pooled the first time it is used, exactly as before the router existed.
   * PostgreSQL registers tenants automatically only for the development login; production tenants exist only through registry entries (docs/database.md).
   */
  autoRegisterTenants(devLogin: boolean): boolean;
}

/** The pure part of startup: reads the environment and decides. DATABASE_URL (even with spaces around it) selects PostgreSQL; otherwise OMNIOPS_DB selects SQLite. */
export function selectBackend(env: Record<string, string | undefined>): BackendChoice {
  const url = env['DATABASE_URL']?.trim();
  const backend = chooseBackend(url ? { ...env, DATABASE_URL: url } : { ...env, DATABASE_URL: undefined });
  if (backend.kind === 'sqlite') return { backend, label: `SQLite ${backend.path}`, autoRegisterTenants: () => true };
  let label = 'PostgreSQL';
  try { const u = new URL(backend.url); label = `PostgreSQL ${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`; } catch { /* not a URL: say nothing about it rather than print it */ }
  return { backend, label, autoRegisterTenants: (devLogin) => devLogin };
}

/** A vault reference vault:db/acme is read from the variable VAULT_DB_ACME, the same rule as every other vault reference (docs/deployment.md). */
export function vaultVariable(ref: string): string { return `VAULT_${ref.replace(/^vault:/, '').replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`; }

export { POOLED_TARGET };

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
  const router = new StorageRouter({ registry, open: sqliteOpener(resolve) });
  await registerTenantsInFile(router, backend.path);
  return router;
}

/**
 * The SQLite file already holds tenants from before the registry existed. They are registered as pooled so they keep working after a restart,
 * and so lookups that must find the tenant first (sign-in by email domain, SCIM token) see them. An entry that already exists is never changed.
 */
export async function registerTenantsInFile(router: StorageRouter, path: string): Promise<string[]> {
  if (path === ':memory:' || !existsSync(path)) return [];
  const store = new Store(path);
  let ids: string[];
  try { ids = store.tenantIds(); } finally { store.close(); }
  const done: string[] = [];
  for (const id of ids) {
    try { await ensureRegistered(router, id, 'sqlite-file'); done.push(id); } catch (e) { if (!(e instanceof RoutingError && e.code === 'INVALID_ENTRY')) throw e; }
  }
  return done;
}
