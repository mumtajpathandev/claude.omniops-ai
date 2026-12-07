# OmniOps AI

Evidence-based asset governance, cost intelligence and engineering review across cloud, Kubernetes, code and observability.
This monorepo holds the product requirements, the clickable prototype, and the first working code.

**Status: early build.** The domain rules, catalog, collection engine and a tenant-scoped API are implemented and tested.
There is no production UI, no real connectors and no PostgreSQL-backed runtime yet. See [What is built](#what-is-built).

## Layout

| Path | What it is |
|---|---|
| `docs/prd/MASTER-PRD.md` | The living Master PRD. Source of truth for scope. Requirement IDs are stable. |
| `docs/prd/reviews/` | Reviews of the PRDs, including the five-role review. |
| `docs/architecture/` | Architecture diagram (SVG and PNG). |
| `docs/adr/` | Architecture decision records for choices made while building. |
| `docs/traceability.md` | Generated: which PRD requirements the code and tests cite. |
| `packages/domain` | Roles and authorization (Appendix F), stale governance, approvals, savings ledgers. |
| `packages/catalog` | Data and asset type definitions, schema change classes, discovery frequency, adaptive freshness. |
| `packages/collector` | Connector contract, incremental collection engine, retries, rate limiting, failure tracking, simulator. |
| `apps/api` | HTTP API with tenant isolation, SQLite store for development. |
| `apps/prototype` | The clickable prototype. **Not production** and none of its code is reused (DOC-007). |
| `db/migrations` | PostgreSQL schema with row-level security. **Not yet executed**; CI applies it. |
| `tools` | Repo checks: PRD ID integrity, traceability. |

## Run it

Requires Node 22.18 or newer (it runs TypeScript directly) and `tsc` for type checks. No dependencies to install.

```sh
pnpm run ci          # PRD id check, typecheck, tests, traceability
pnpm test            # tests only
pnpm test:coverage   # tests with a coverage gate (lines 99, branches 98, functions 99); currently 100 / 99.6 / 100
pnpm sample [true|false]  # load (default) or remove the demo data; real data is never touched
pnpm api             # dev API on :8080 (dev principals, simulated source)
pnpm prototype:build # rebuild apps/prototype/index.html
```

Try the dev API:

```sh
curl -H 'x-principal: elena' localhost:8080/v1/types
```

Dev principals (tenant `acme`): `aisha` L1, `ben` L2, `chen` L3, `dara` L4, `elena` and `farid` L5, `gita` (agent admin), `omar` (auditor). Tenant `globex`: `zoe`.
The header login is **development only**; production uses SSO.

## What is built

| Area | Requirements | State |
|---|---|---|
| Authorization matrix, tenant check, self-approval rules | ROL, GOV-001 to 006, Appendix F | Done, tested |
| Stale state machine, evidence-bound approvals, expiry, invalidation | GOV, DAT-022, API-003 | Done, tested |
| Separate potential and realized savings | FIN, DAT-003 | Done, tested |
| Data and asset type definitions, schema change classes, impact preview | DAT-004 to DAT-021 | Done, tested |
| Frequency guidance, call-budget checks, adaptive freshness | DAT-015, 016, 024 to 028 | Done, tested |
| Incremental collection, watermark, retry, rerun, run facts | JOB-011 to 030, Appendix E, G | Done against a simulator |
| Tenant-scoped API, audit log | ARC-007, SEC-006, ACC-020, 021 | Done for catalog, runs, stale, audit |
| Web application, real connectors, PostgreSQL runtime, SSO, agents, FinOps ingestion, notifications | most of the PRD | Not started |

Known limits: records and watermarks are held in memory by the collector (the API's definitions, runs, stale records and audit are stored in SQLite); the load figures used by adaptive freshness must be supplied by the caller; the PostgreSQL migration has not been run.

## Working agreements

- Change the PRD by pull request with a change-log entry (DOC-001). Code cites requirement IDs in comments and test names, and `pnpm check:trace` fails if it cites an ID that does not exist.
- Authorization lives in `packages/domain` only. The UI may hide controls but never decides (ROL-008).
- Every query takes the tenant id (ARC-007). Tests must prove another tenant gets nothing.
- Demo data stays labelled SAMPLE.
