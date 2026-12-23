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

`apps/api/src/main.ts` asks `selectBackend(process.env)` (`storage/select.ts`, a pure function with its own tests) and builds the router for the answer:

| Environment | Database | Registry | Tenants are created |
|---|---|---|---|
| `DATABASE_URL` set | **PostgreSQL** through the `pg` package. `PLATFORM_DATABASE_URL` is the control-plane connection (default: the same URL). Every request is served from PostgreSQL | Table `tenant_registry` (migration 0003), read and written as the platform role | Only through registry entries (below). With `OMNIOPS_DEV_LOGIN=true` (a private test deployment) the tenants of the development directory are also registered as pooled on first use |
| not set | **SQLite** file `OMNIOPS_DB` (default `data/omniops.sqlite`), exactly as before the router existed | In memory, or a small SQLite file when `OMNIOPS_REGISTRY` is set (keep it if you suspend tenants, or a restart forgets the suspension) | Implicitly: every tenant already in the file is registered as pooled at start, and a tenant that appears later is registered the first time one of its people makes a request |

`pg` is loaded only when `DATABASE_URL` is set (a dynamic import). If it is not installed the API prints a plain message that names `pnpm add pg` and exits with status 1; nothing falls back to SQLite silently. `pg` is **not** listed in `package.json`: the SQLite run, `pnpm run ci` and `pnpm install --frozen-lockfile` do not need it, and it could not be added here without network access. Add it where you deploy PostgreSQL (`pnpm add pg` in `apps/api`, commit the lockfile), or let the image build do it (`docs/deployment.md`). CI job `postgres-adapter` adds it for its own run.

### Creating a production tenant on PostgreSQL

With `DATABASE_URL` set and no development login, a tenant exists only if the registry has an entry for it. A request for a tenant with no entry is answered `404 UNKNOWN_TENANT`; nothing is created on the way. As the platform role, once per tenant:

```sql
INSERT INTO tenant_registry (tenant_id, tier, database_target, region, partition_key, status, encryption_key_ref)
VALUES ('acme', 'pooled', 'vault:db/pooled', 'eu-west', 'acme', 'active', 'kms:keys/acme');
```

`partition_key` must equal `tenant_id`. For a dedicated database use its own reference (`vault:db/acme`) and set `VAULT_DB_ACME`. Registering from code does the same plus a platform-audit row: `router.registerTenant(entry, actor)`.

### What a request does

1. The person is found (session token, or the development header). Their tenant id comes from the identity, never from the request.
2. The handler asks the router once: `router.forTenant(tenantId)`. It gets storage bound to that tenant. Everything the request reads or writes goes through that object, so there is no argument anywhere that could name another tenant.
3. A refusal ends the request with a plain JSON error `{ "error": { "code", "message" } }`, the message being the router's own reason:

| Router code | HTTP status | Meaning |
|---|---|---|
| `UNKNOWN_TENANT` | 404 | No registry entry |
| `TENANT_SUSPENDED` | 403 | Data kept; nothing can read or change it until resumed |
| `TENANT_OFFBOARDING` | 403 | Being offboarded |
| `TENANT_ERASED` | 410 | Erased; the data no longer exists |
| `TENANT_MOVING` | 503 | Being copied to another database; try again shortly |
| `TARGET_UNAVAILABLE` | 503 | The database cannot be opened. The client gets a generic sentence; the detail is in the server log |

4. Lookups that must find the tenant first (sign-in by email domain, SCIM token, pending sign-in state, the scheduled directory sync, loading stored people at start) go through `router.listAllConfigByPrefix` and `router.tenantsWithConfig`. They read **each active tenant on its own, in its own tenant context**, one after the other. There is no query across tenants anywhere, and suspended, offboarding, moving and erased tenants are skipped. A sign-in by tenant name for a suspended tenant is refused with the reason; for a name nobody registered the answer is the same "no single sign-on" as before, and nothing is registered.

Limit: each storage call is its own transaction. A handler that reads and then writes (approve an upload, change a role) is not one transaction, as it was not on SQLite across awaits either; two people acting on the same record at the same moment can both succeed. A transaction-scoped storage call is a follow-up.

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
| Request handlers, identity, SCIM, sync, scorecard, sample data on the router | The whole API test suite runs through `StorageRouter` on SQLite; `apps/api/test/tenancy.test.ts` proves one `forTenant` per request, that the database sees only the person's tenant, the refusal statuses, and the lookups that iterate tenants |
| Backend choice | `selectBackend` and `registerTenantsInFile` unit tests (`storage-select.test.ts`) |
| Router, registry, move, revert, offboarding | Tests in this repository (on SQLite) |
| PostgreSQL migrations 0002 to 0004, isolation, pruning, own partition, offboarding | `db/tests/*.sql`, CI job `postgres-migration` on PostgreSQL 16 |
| PostgreSQL adapter | Unit tests with a recording fake driver here. The contract suite against a real server runs in CI job `postgres-adapter` (installs `pg` for the run) |
| The API serving from PostgreSQL | CI job `postgres-adapter` starts `main.ts` with `DATABASE_URL`, creates a type as one tenant, checks the row, the registry entry and the other tenant's empty view, then suspends the tenant in the registry and expects `TENANT_SUSPENDED` |

When the cutover was built (release 1.2), the migrations were applied by hand to a local PostgreSQL 16 and, through a throwaway `psql`-backed stand-in for `pg` (kept outside the repository), the storage contract suite, the registry round trip, `main.ts` with `DATABASE_URL`, and the API test files for types, uploads, stale, MCP, notifications, digest, tenants, viewer, scorecard, single sign-on, SCIM and directory sync were run as the non-owner application role. Two sample-data tests fail on PostgreSQL by design: they expect unloading to delete audit rows, and the audit table is append-only there (SEC-006). The real `pg` driver has not been run in this repository; CI must.

## Accounts, sessions and live records (APP-001 to APP-022)

No new tables. Everything is held in each tenant's own `config` rows, so the isolation of DBR-004 applies unchanged: `account:<email>` (scrypt hash, level), `session:<hash of id>`, `invitation:<hash>`, and the live records `system:`, `initiative:`, `team:`, `team-source:`, `team-confirm:`, `dirperson:`, `ownership:`, `commitment:`, `usage:`, `costrec:` with `profile` (name, `sample` flag) and `live-sample` (marker). Platform-realm accounts and sessions live in the reserved tenant `omniops-platform`. Moving a tenant between databases carries them with it.
