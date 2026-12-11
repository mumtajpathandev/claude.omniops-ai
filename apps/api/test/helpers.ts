import { SqliteStorage } from '../src/storage/sqlite.ts';
import { StorageRouter } from '../src/storage/router.ts';
import { InMemoryTenantRegistry } from '../src/storage/registry.ts';

/**
 * A router over one in-memory SQLite database, for tests. `db` is the same database seen with the tenant id first
 * (SqliteStorage), so a test can read or prepare any tenant's rows directly; the API under test reaches it only through `router`.
 * Tenants are registered by the API on first use (development behaviour), or explicitly with `registry`.
 */
export interface TestDb { router: StorageRouter; db: SqliteStorage; registry: InMemoryTenantRegistry }
export function testDb(path = ':memory:'): TestDb {
  const db = new SqliteStorage(path);
  const registry = new InMemoryTenantRegistry();
  const router = new StorageRouter({ registry, open: async () => db });
  return { router, db, registry };
}
