import type { Storage, TenantStorage } from './types.ts';
import { TENANT_METHODS } from './types.ts';
import { summarize, firstDifference, type TenantRows, type TableSummary } from './tables.ts';
import { validateEntry, type TenantEntry, type TenantRegistry, type Tier } from './registry.ts';

/** Opens the database a vault reference names. Throws a plain sentence when the reference is not set up on this server. */
export type TargetOpener = (ref: string, entry: TenantEntry) => Promise<Storage>;

export type RoutingCode =
  | 'UNKNOWN_TENANT' | 'TENANT_SUSPENDED' | 'TENANT_OFFBOARDING' | 'TENANT_ERASED' | 'TENANT_MOVING'
  | 'TARGET_UNAVAILABLE' | 'INVALID_ENTRY' | 'TENANT_EXISTS' | 'BAD_REQUEST' | 'MOVE_FAILED';
/** A refusal with a reason a person can read. `code` is for programs. */
export class RoutingError extends Error {
  readonly code: RoutingCode;
  constructor(code: RoutingCode, message: string) { super(message); this.name = 'RoutingError'; this.code = code; }
}

export interface MoveReport {
  tenantId: string; from: string; to: string; tier: Tier;
  tables: Record<string, TableSummary>;
  /** The source copy is kept until confirmMove. */
  sourceKept: true;
}

/** Binds a database to one tenant: the returned object has no way to name another tenant. */
function bind(storage: Storage, partitionKey: string): TenantStorage {
  const out: Record<string, unknown> = {};
  for (const name of TENANT_METHODS) {
    const fn = storage[name] as (tenantId: string, ...a: unknown[]) => unknown;
    out[name] = (...a: unknown[]) => fn.call(storage, partitionKey, ...a);
  }
  return Object.freeze(out) as unknown as TenantStorage;
}

/**
 * The one way to reach tenant data (DEC-38, ARC-007, ARC-027). `forTenant(tenantId)` looks the tenant up in the
 * platform registry and hands back storage bound to that tenant on whichever database the registry names: the shared
 * (pooled) database or a dedicated one. Handlers run the same code either way. An unknown, suspended, offboarding or
 * moving tenant is refused with a plain reason. There is no method that takes a tenant id and reads another tenant's rows.
 * Call forTenant once per request, not once per process, so a suspension takes effect on the next request.
 */
export class StorageRouter {
  private readonly registry: TenantRegistry;
  private readonly open: TargetOpener;
  private readonly now: () => Date;
  private readonly opened = new Map<string, Storage>();
  constructor(opts: { registry: TenantRegistry; open: TargetOpener; now?: () => Date }) {
    this.registry = opts.registry; this.open = opts.open; this.now = opts.now ?? (() => new Date());
  }

  private async storageFor(ref: string, entry: TenantEntry): Promise<Storage> {
    const have = this.opened.get(ref);
    if (have) return have;
    let s: Storage;
    try { s = await this.open(ref, entry); } catch (e) {
      throw new RoutingError('TARGET_UNAVAILABLE', `The database ${ref} for tenant ${entry.tenantId} cannot be opened: ${e instanceof Error ? e.message : String(e)}`);
    }
    this.opened.set(ref, s);
    return s;
  }

  private async entryOrRefuse(tenantId: string): Promise<TenantEntry> {
    const e = await this.registry.get(tenantId);
    if (!e) throw new RoutingError('UNKNOWN_TENANT', `Tenant ${tenantId} is not registered, so there is no database to reach.`);
    return e;
  }

  /** Storage for one tenant, or a refusal. */
  async forTenant(tenantId: string): Promise<TenantStorage> {
    const e = await this.entryOrRefuse(tenantId);
    if (e.erasedAt) throw new RoutingError('TENANT_ERASED', `Tenant ${tenantId} was erased on ${e.erasedAt}; its data no longer exists.`);
    if (e.status === 'suspended') throw new RoutingError('TENANT_SUSPENDED', `Tenant ${tenantId} is suspended${e.statusReason ? ` (${e.statusReason})` : ''}. Its data is kept but nothing can read or change it until it is resumed.`);
    if (e.status === 'offboarding') throw new RoutingError('TENANT_OFFBOARDING', `Tenant ${tenantId} is being offboarded and can no longer be used.`);
    if (e.moveStage) throw new RoutingError('TENANT_MOVING', `Tenant ${tenantId} is being moved to another database and is unavailable for a short time.`);
    return bind(await this.storageFor(e.databaseTarget, e), e.partitionKey);
  }

  /** Tenants that have a setting with this key: a lookup that must find the tenant first (sign-in by email domain). Reads each active tenant on its own database. */
  /** Every registry entry, for the operator console's tenant list (APP-012). */
  async listEntries(): Promise<TenantEntry[]> { return this.registry.list(); }
  async tenantsWithConfig(key: string): Promise<string[]> {
    const out: string[] = [];
    for (const e of await this.registry.list()) {
      if (e.status !== 'active' || e.moveStage || e.erasedAt) continue;
      if (await (await this.forTenant(e.tenantId)).getConfig(key) !== null) out.push(e.tenantId);
    }
    return out;
  }
  /** Settings whose key starts with a prefix, across active tenants, each read inside its own tenant's context. */
  async listAllConfigByPrefix<T>(prefix: string): Promise<{ tenantId: string; key: string; value: T }[]> {
    const out: { tenantId: string; key: string; value: T }[] = [];
    for (const e of await this.registry.list()) {
      if (e.status !== 'active' || e.moveStage || e.erasedAt) continue;
      for (const r of await (await this.forTenant(e.tenantId)).listConfigByPrefix<T>(prefix)) out.push({ tenantId: e.tenantId, ...r });
    }
    return out;
  }

  // ---- registry changes (platform operators) ------------------------------------------------------------------------

  async registerTenant(entry: TenantEntry, actor: string): Promise<void> {
    const bad = validateEntry(entry);
    if (bad) throw new RoutingError('INVALID_ENTRY', bad);
    if (await this.registry.get(entry.tenantId)) throw new RoutingError('TENANT_EXISTS', `Tenant ${entry.tenantId} is already registered.`);
    await this.storageFor(entry.databaseTarget, entry); // refuse a target this server cannot open
    await this.registry.put(entry);
    await this.registry.audit({ tenantId: entry.tenantId, actor, action: 'tenant.register', detail: { tier: entry.tier, databaseTarget: entry.databaseTarget, region: entry.region } }, this.now());
  }

  async suspend(tenantId: string, actor: string, reason: string): Promise<void> {
    const e = await this.entryOrRefuse(tenantId);
    if (!reason.trim()) throw new RoutingError('BAD_REQUEST', 'A reason is required to suspend a tenant.');
    if (e.status !== 'active') throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} is ${e.status}, not active, so it cannot be suspended.`);
    await this.registry.put({ ...e, status: 'suspended', statusReason: reason });
    await this.registry.audit({ tenantId, actor, action: 'tenant.suspend', detail: { reason } }, this.now());
  }
  async resume(tenantId: string, actor: string): Promise<void> {
    const e = await this.entryOrRefuse(tenantId);
    if (e.status !== 'suspended') throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} is ${e.status}, not suspended.`);
    const { statusReason: _gone, ...rest } = e;
    await this.registry.put({ ...rest, status: 'active' });
    await this.registry.audit({ tenantId, actor, action: 'tenant.resume', detail: {} }, this.now());
  }

  // ---- moving a tenant between databases (ARC-018) ------------------------------------------------------------------

  /** Copies every row to the new database, proves the copy (row counts and checksums of every table), then points the registry at it. The old copy stays until confirmMove. */
  async moveTenant(tenantId: string, o: { toTarget: string; toTier?: Tier; actor: string }): Promise<MoveReport> {
    const e = await this.entryOrRefuse(tenantId);
    if (e.status !== 'active' || e.moveStage || e.erasedAt) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} must be active and not already moving before it can be moved.`);
    if (e.previousTarget) throw new RoutingError('BAD_REQUEST', `The earlier move of ${tenantId} is not confirmed yet. Confirm it (the old copy is deleted) or revert it first.`);
    if (o.toTarget === e.databaseTarget) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} is already on ${o.toTarget}.`);
    const tier = o.toTier ?? e.tier;
    const target: TenantEntry = { ...e, databaseTarget: o.toTarget, tier };
    const bad = validateEntry(target);
    if (bad) throw new RoutingError('INVALID_ENTRY', bad);
    const from = await this.storageFor(e.databaseTarget, e);
    const to = await this.storageFor(o.toTarget, target);
    if (from === to) throw new RoutingError('BAD_REQUEST', `${o.toTarget} is the same database as ${e.databaseTarget}.`);
    if (Object.values(summarize(await to.exportTenant(e.partitionKey))).some((t) => t.count > 0)) {
      throw new RoutingError('BAD_REQUEST', `${o.toTarget} already holds data for tenant ${tenantId}; it must be empty before a move.`);
    }
    return this.copyAndSwitch(e, from, to, o.toTarget, tier, o.actor, 'tenant.move');
  }

  private async copyAndSwitch(e: TenantEntry, from: Storage, to: Storage, toTarget: string, tier: Tier, actor: string, action: string): Promise<MoveReport> {
    const { tenantId, partitionKey } = e;
    await this.registry.put({ ...e, moveStage: 'copying', moveTarget: toTarget });
    await this.registry.audit({ tenantId, actor, action: `${action}.start`, detail: { from: e.databaseTarget, to: toTarget } }, this.now());
    let tables: Record<string, TableSummary>;
    try {
      const rows: TenantRows = await from.exportTenant(partitionKey);
      await to.importTenant(partitionKey, rows);
      const source = summarize(await from.exportTenant(partitionKey)); // read again after the copy: proves nothing changed meanwhile
      const copy = summarize(await to.exportTenant(partitionKey));
      const diff = firstDifference(source, copy);
      if (diff) throw new RoutingError('MOVE_FAILED', `The copy does not match the source (${diff}). Nothing was switched.`);
      tables = copy;
    } catch (err) {
      try { await to.deleteTenant(partitionKey); } catch { /* best effort: the destination is not the registry's target */ }
      await this.registry.put(e);
      const why = err instanceof Error ? err.message : String(err);
      await this.registry.audit({ tenantId, actor, action: `${action}.failed`, detail: { reason: why } }, this.now());
      throw err instanceof RoutingError ? err : new RoutingError('MOVE_FAILED', `The move of ${tenantId} failed and nothing was switched: ${why}`);
    }
    const { moveStage: _s, moveTarget: _t, ...rest } = e;
    await this.registry.put({ ...rest, databaseTarget: toTarget, tier, previousTarget: e.databaseTarget });
    await this.registry.audit({ tenantId, actor, action: `${action}.switched`, detail: { from: e.databaseTarget, to: toTarget, tier, tables } }, this.now());
    return { tenantId, from: e.databaseTarget, to: toTarget, tier, tables, sourceKept: true };
  }

  /** Deletes the old copy after a move. Until now it was kept, so the move could be reverted. */
  async confirmMove(tenantId: string, actor: string): Promise<{ removedRows: number }> {
    const e = await this.entryOrRefuse(tenantId);
    if (!e.previousTarget) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} has no unconfirmed move.`);
    const old = await this.storageFor(e.previousTarget, e);
    const removedRows = await old.deleteTenant(e.partitionKey);
    const { previousTarget: _p, ...rest } = e;
    await this.registry.put(rest);
    await this.registry.audit({ tenantId, actor, action: 'tenant.move.confirmed', detail: { removedFrom: e.previousTarget, removedRows } }, this.now());
    return { removedRows };
  }

  /** Goes back to the old database after a move that is not yet confirmed: copies the current data back and proves it, then switches. */
  async revertMove(tenantId: string, actor: string): Promise<MoveReport> {
    const e = await this.entryOrRefuse(tenantId);
    if (!e.previousTarget) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} has no unconfirmed move to revert.`);
    const here = await this.storageFor(e.databaseTarget, e);
    const back = await this.storageFor(e.previousTarget, e);
    await back.deleteTenant(e.partitionKey); // the kept copy is older than the current data; replace it
    const { previousTarget: prev, ...rest } = e;
    const report = await this.copyAndSwitch({ ...rest, databaseTarget: e.databaseTarget }, here, back, prev, e.tier, actor, 'tenant.move.revert');
    // after the switch the registry has previousTarget = the database just left; that copy is now the one to delete
    return report;
  }

  // ---- offboarding (ARC-022, DEC-13, ARC-020) -------------------------------------------------------------------------

  /** Step 1: after the second approver has agreed, the tenant stops being usable. */
  async beginOffboarding(tenantId: string, o: { requestedBy: string; approvedBy: string; reason: string }): Promise<void> {
    const e = await this.entryOrRefuse(tenantId);
    if (!o.reason.trim()) throw new RoutingError('BAD_REQUEST', 'A reason is required to offboard a tenant.');
    if (!o.requestedBy || !o.approvedBy || o.requestedBy === o.approvedBy) throw new RoutingError('BAD_REQUEST', 'Offboarding needs a second person to approve; the requester cannot approve their own request.');
    if (e.status === 'offboarding' || e.erasedAt) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} is already being offboarded.`);
    if (e.moveStage || e.previousTarget) throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} has a move that is not finished or confirmed. Finish that first.`);
    await this.registry.put({ ...e, status: 'offboarding', statusReason: o.reason });
    await this.registry.audit({ tenantId, actor: o.requestedBy, action: 'tenant.offboard.approved', detail: { approvedBy: o.approvedBy, reason: o.reason } }, this.now());
  }

  /** Step 2: erases the data, keeps the audit digest and the key reference in the platform audit, and asks for the key to be destroyed. */
  async completeOffboarding(tenantId: string, actor: string): Promise<{ auditDigest: string; encryptionKeyRef: string | null; removedRows: number }> {
    const e = await this.entryOrRefuse(tenantId);
    if (e.status !== 'offboarding') throw new RoutingError('BAD_REQUEST', `Tenant ${tenantId} is ${e.status}. Approve its offboarding first.`);
    if (e.erasedAt) throw new RoutingError('TENANT_ERASED', `Tenant ${tenantId} was already erased on ${e.erasedAt}.`);
    const db = await this.storageFor(e.databaseTarget, e);
    const auditDigest = summarize(await db.exportTenant(e.partitionKey))['audit']!.checksum;
    const removedRows = await db.deleteTenant(e.partitionKey);
    const at = this.now().toISOString();
    await this.registry.audit({ tenantId, actor, action: 'tenant.offboard', detail: { auditDigest, encryptionKeyRef: e.encryptionKeyRef, removedRows, databaseTarget: e.databaseTarget } }, this.now());
    await this.registry.put({ ...e, encryptionKeyRef: null, keyEraseRequestedAt: at, erasedAt: at });
    return { auditDigest, encryptionKeyRef: e.encryptionKeyRef, removedRows };
  }

  async close(): Promise<void> {
    for (const s of this.opened.values()) await s.close();
    this.opened.clear();
  }
}
