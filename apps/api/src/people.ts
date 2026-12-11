import type { Principal } from '@omniops/domain';
import type { Directory } from './auth.ts';
import type { StorageRouter } from './storage/router.ts';

/** The setting that holds the people of a tenant that was created by provisioning or by the sample tenant script (SMP-002). */
export const DIRECTORY_KEY = 'tenant-directory';

/**
 * Adds the people stored for any active tenant to the directory, so a tenant created outside the dev list can sign in.
 * Each tenant is read through the router in its own context (DBR-004). A person already in the directory is left as it is.
 */
export async function loadStoredDirectories(directory: Directory, router: StorageRouter): Promise<Directory> {
  for (const tenantId of await router.tenantsWithConfig(DIRECTORY_KEY)) {
    const st = await router.forTenant(tenantId);
    for (const p of (await st.getConfig<Principal[]>(DIRECTORY_KEY))!) if (!directory.has(p.id)) directory.set(p.id, p);
  }
  return directory;
}
