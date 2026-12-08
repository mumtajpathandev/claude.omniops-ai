import type { Principal } from '@omniops/domain';
import type { Directory } from './auth.ts';
import type { Store } from './store.ts';

/** The setting that holds the people of a tenant that was created by provisioning or by the sample tenant script (SMP-002). */
export const DIRECTORY_KEY = 'tenant-directory';

/**
 * Adds the people stored for any tenant to the directory, so a tenant created outside the dev list can sign in.
 * A person already in the directory is left as it is.
 */
export function loadStoredDirectories(directory: Directory, store: Store): Directory {
  for (const tenantId of store.tenantsWithConfig(DIRECTORY_KEY)) {
    for (const p of store.getConfig<Principal[]>(tenantId, DIRECTORY_KEY)!) if (!directory.has(p.id)) directory.set(p.id, p);
  }
  return directory;
}
