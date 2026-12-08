# The database: pooled, dedicated, partitions and routing

Decision DEC-40 (proposed text: `docs/prd/_fragment-database-routing.md`). This page is for whoever runs OmniOps.

## In one paragraph

Every customer (tenant) has an id, and **every table carries it**. By default customers share one PostgreSQL database (**pooled**). Inside it every table is cut into 32 slices by tenant (**partitions**), and the database itself refuses to show a session any row that is not its tenant's (**row-level security**). A customer who needs more can have a **dedicated database**: the same tables in a database of their own. A small **registry** says where each customer lives, and a **router** in the API reads it, so the code that serves a pooled customer and a dedicated customer is the same code.

## The three tiers

| Tier | Where the data is | When |
|---|---|---|
| `pooled` | The shared database, in the tenant's partitions | Default |
| `dedicated` | A database only this tenant uses, on OmniOps infrastructure | Stronger isolation, own backup and restore, no neighbour |
| `own-cloud` | The customer's own infrastructure (BYOC). The customer owns and runs the database. OmniOps keeps the registry entry, licence and version heartbeat, and collector health only with consent | Strictest |

A large tenant can also get **its own partition inside the shared database** (below) without leaving it.

## Partitions

- Every table is `PARTITION BY HASH (tenant_id)` with 32 partitions, named `<table>_h00` to `<table>_h31`. A query that names the tenant reads one of them.
- Tables that only grow (run history `runs`, `audit`, `asset_attribute_history`, `platform_audit`) are also split by month inside each hash partition: `audit_h07_202612`. A `_default` partition catches rows outside the months that exist.
- **Create months ahead, monthly:** `SELECT omniops_ensure_time_partitions('audit', current_date, 6);` for each of `runs`, `audit`, `asset_attribute_history`, `platform_audit`. It is safe to repeat. Migrations create the current month and two more. If a month's rows already landed in a `_default` partition, PostgreSQL refuses to create that month: move the rows out first.
- Nobody but the table owner has any privilege on a partition. The application reaches data only through the parent table, where the security policy is.

### Giving one large tenant a partition of its own

```sql
-- as the table owner, in a quiet period (it locks one hash partition while it runs)
SELECT omniops_isolate_tenant('assets', 'acme');
SELECT omniops_isolate_tenant('asset_attribute', 'acme');
-- ...and the other big tables: runs, audit, asset_attribute_history, types
```

What happens: the hash partition holding `acme` becomes a list-partitioned node with two children, `acme`'s own partition and a default partition holding everyone else who was in that bucket. Month-split tables get month partitions for `acme` too. Nothing in the application changes. If it fails, the transaction rolls back and nothing has changed.

## The tables

Ten tables hold what the API stores today (same names and columns as the SQLite store): `types`, `runs`, `stale`, `audit`, `notifications`, `tenant_config`, `role_grants`, `mcp`, `uploads`, `managed`. Three more hold the attribute layers (ARC-026): `assets` (core columns plus the `effective` JSON column with a GIN index), `asset_attribute` (one row per attribute per source; an override is its own row with who, why and a review date), `asset_attribute_history`. Four control-plane tables: `tenant_registry`, `platform_audit`, `entitlements`, `quotas`. Migrations: `db/migrations/0001` to `0004`.

Query plan notes are at the end of `0002_tenant_partitioned_schema.sql`. The rule: every list query has `tenant_id` in its `WHERE`, so it prunes to one hash partition and uses the index named there. CI checks pruning from `EXPLAIN`.

## Two database roles

| Role | Used by | Can |
|---|---|---|
| `omniops_app` | The API for tenant data | Read and write tenant tables (insert and read only for audit and attribute history), read its own entitlements and quotas. Cannot read the registry or platform audit |
| `omniops_platform` | The control plane and offboarding | Read and write the control-plane tables, read and delete tenant rows (only after setting a tenant context), run offboarding |

Both are created `NOLOGIN` by the migration. Create login roles that belong to them: `CREATE ROLE omniops_app_login LOGIN PASSWORD '...' IN ROLE omniops_app;` The API must **not** connect as a superuser or as the table owner: superusers skip row-level security entirely.

## Routing

1. **Registry.** One entry per tenant: `tier`, `databaseTarget`, `region`, `partitionKey`, `status` (`active`, `suspended`, `offboarding`), `encryptionKeyRef`. The database target is a **vault reference** such as `vault:db/acme`, never a connection string. The server turns a reference into a connection string from its environment: `vault:db/acme` is read from `VAULT_DB_ACME` (same rule as other vault references). The shared database is `vault:db/pooled` and is `DATABASE_URL` (or `OMNIOPS_DB` for SQLite).
2. **Router.** `router.forTenant(tenantId)` returns storage for that tenant on the database the registry names, or refuses in plain words: not registered, suspended (data kept), being offboarded, erased, being moved, or the database cannot be opened. The storage it returns is bound to the tenant; there is no way to point it at another one. Ask the router once per request.
3. **Storage.** `apps/api/src/storage/types.ts` is the interface. `sqlite.ts` is the existing store behind it. `postgres.ts` is the PostgreSQL version: it takes any object with `query(text, params)` (a `pg` Pool fits), runs every operation in a transaction that first sets `app.tenant_id` for that transaction only, and names the tenant in every statement too.

### Choosing the database at startup

`DATABASE_URL` set: PostgreSQL (needs the `pg` package; `PLATFORM_DATABASE_URL` is the control-plane connection, default the same). Otherwise `OMNIOPS_DB`: SQLite. **Today the API's request handlers still call the SQLite store directly, so a start with `DATABASE_URL` set loads the driver, then stops with a message saying so.** The storage layer is ready; moving the handlers to `await` it is the cutover step. The `pg` driver is not a dependency yet (no network access when this was built): `pnpm add pg` in `apps/api` before cutover.

## Moving a tenant between databases

Today this is done from a script or a console session with the router; there is no HTTP endpoint or command-line tool for it yet.

```ts
const report = await router.moveTenant('acme', { toTarget: 'vault:db/acme', toTier: 'dedicated', actor: 'ops@omniops' });
// report.tables: row count and checksum per table, identical at source and destination
// ... watch it for a while ...
await router.confirmMove('acme', 'ops@omniops');      // deletes the old copy
// or: await router.revertMove('acme', 'ops@omniops'); // goes back, bringing changes made since
```

Before: create the destination database, apply all migrations to it, create its login roles, and set the variable `VAULT_DB_ACME`. The destination must hold nothing for this tenant. During the copy the tenant is unavailable (a plain message). Then: copy, read both sides again, compare counts and checksums of all ten tables, and only if they are identical switch the registry. Any difference or error leaves everything as it was and removes the partial copy. The old copy stays until `confirmMove`. Every step is in the platform audit.

Limit: in PostgreSQL the audit table cannot be deleted by the application, so removing the old copy of a **pooled PostgreSQL** tenant leaves its audit rows behind; run the offboarding procedure (`db/migrations/0004`) on the old database if you need them gone. Copying is row by row and suits tens of thousands of rows per tenant; a million-asset tenant should be moved with `pg_dump` and a checksum run instead (follow-up).

## Offboarding a tenant

1. Two different people: `router.beginOffboarding(id, { requestedBy, approvedBy, reason })`. The tenant stops being usable.
2. `router.completeOffboarding(id, actor)`, or in PostgreSQL as the platform role: `UPDATE tenant_registry SET status = 'offboarding' ...; SELECT omniops_offboard_tenant('acme', 'ops', 'contract ended');` In one transaction it writes the deletion record to platform audit (with a digest of the audit trail and the key reference), drops the tenant's own partitions or deletes its rows from every table, and clears the key reference in the registry.
3. **Destroy the encryption key in the key service.** The database cannot do that; the platform audit row names the key reference. This is the crypto-erase (DEC-13).
4. Backups age out on the SEC-004 schedule.

## Backups and restore order

- **Shared database:** a normal PostgreSQL backup of the whole database (platform tables included), plus a per-tenant export (`exportTenant`, the same rows a move copies) when one customer needs restoring alone.
- **Dedicated database:** one backup per database, on that tenant's schedule.
- **Restore order (NFR-009):** first audit, approvals and savings ledgers (`audit`, `role_grants`, `uploads`, `tenant_config`, and the ledgers when they exist); then evidence and records (`types`, `runs`, `stale`, `mcp`, `managed`, `notifications`, assets and attributes); then anything rebuilt (`effective`, analytics). Restoring one tenant never touches another tenant's rows. After a restore, pending approvals whose evidence cannot be proven are invalidated.

## What has been checked

| Piece | Checked how |
|---|---|
| SQLite store behind the interface | The whole test suite plus the shared contract suite, in this repository's `pnpm test` |
| Router, registry, move, revert, offboarding | Tests in this repository (on SQLite) |
| PostgreSQL migrations 0002 to 0004, isolation, pruning, own partition, offboarding | `db/tests/*.sql`, CI job `postgres-migration` on PostgreSQL 16 |
| PostgreSQL adapter | Unit tests with a recording fake driver here. The contract suite against a real server runs in CI job `postgres-adapter` (installs `pg` for the run) |

When this was written, the migrations and SQL checks were also run by hand on PostgreSQL 16, and the adapter and a SQLite to PostgreSQL move were exercised through a throwaway `psql`-backed driver. The real `pg` driver has not been run in this repository; CI must.
