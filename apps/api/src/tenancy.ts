import { RoutingError, type RoutingCode, type StorageRouter } from './storage/router.ts';
import { POOLED_TARGET, type TenantEntry } from './storage/registry.ts';

/**
 * How the API answers when the storage router refuses a tenant (DBR-004, ARC-027). A refusal is a plain JSON error with the router's own reason;
 * the code is the router's code, so a client can tell "suspended" from "unknown". 4xx for what a person or an operator can change, 503 for what is
 * temporary or broken on our side (the detail of a broken database is logged, never sent to a client).
 */
export const ROUTING_STATUS: Record<RoutingCode, number> = {
  UNKNOWN_TENANT: 404,
  TENANT_SUSPENDED: 403,
  TENANT_OFFBOARDING: 403,
  TENANT_ERASED: 410,
  TENANT_MOVING: 503,
  TARGET_UNAVAILABLE: 503,
  INVALID_ENTRY: 400,
  BAD_REQUEST: 400,
  TENANT_EXISTS: 409,
  MOVE_FAILED: 500,
};

export function refusalOf(e: RoutingError): { status: number; code: RoutingCode; message: string } {
  const status = ROUTING_STATUS[e.code];
  return { status, code: e.code, message: e.code === 'TARGET_UNAVAILABLE' ? 'The database for this organisation is not reachable right now. Try again shortly.' : e.message };
}

/** The registry entry a tenant gets when it is registered automatically: pooled, on the shared database. Development, tests and the single-file SQLite database only. */
export function pooledEntry(tenantId: string, region = 'dev'): TenantEntry {
  return { tenantId, tier: 'pooled', databaseTarget: POOLED_TARGET, region, partitionKey: tenantId, status: 'active', encryptionKeyRef: null };
}

/** Registers a tenant as pooled unless it is already registered. Never changes an existing entry (a suspended tenant stays suspended). */
export async function ensureRegistered(router: StorageRouter, tenantId: string, actor = 'auto-register'): Promise<void> {
  try { await router.registerTenant(pooledEntry(tenantId), actor); } catch (e) {
    if (!(e instanceof RoutingError && e.code === 'TENANT_EXISTS')) throw e;
  }
}
