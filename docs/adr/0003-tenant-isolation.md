# ADR-0003: Tenant isolation in two layers

Status: accepted, 7 Dec 2026 (implements ARC-007, ARC-011, DEC-11).

1. Application layer: `authorize()` denies any action whose context tenant differs from the principal's. Every store method takes a tenant id and every query filters on it, so another tenant's id is simply "not found".
2. Data layer: PostgreSQL row-level security (`db/migrations/0001_init.sql`) limits a session to the tenant set by `app.tenant_id`. The application database role must not own the tables or be a superuser.

Tests assert both: `packages/domain/test/authz.test.ts`, `packages/collector/test/run.test.ts` (records and watermarks), `apps/api/test/api.test.ts` (types, runs, stale, audit). CI also applies the migration and checks RLS against a real PostgreSQL.
