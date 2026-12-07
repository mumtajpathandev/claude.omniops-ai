# ADR-0001: One monorepo

Status: accepted, 7 Dec 2026.

The PRD, prototype, domain rules, catalog, collector and API change together (a PRD rule becomes a domain rule becomes an API test). One repository lets one pull request carry all of it and lets `pnpm check:trace` tie requirements to code.

Layout: `packages/*` are libraries with no I/O of their own, `apps/*` are runnable programs, `docs/` holds all documentation, `db/` holds migrations, `tools/` holds repo checks.
