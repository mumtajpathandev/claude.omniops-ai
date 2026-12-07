-- OmniOps AI: initial schema (PostgreSQL 15+).
-- STATUS: written to mirror apps/api/src/store.ts. NOT YET EXECUTED against a PostgreSQL server
-- (none is available in the build environment). Run it in CI against a real database before relying on it.
--
-- Tenant isolation (ARC-007, ARC-011): every table has tenant_id, and row-level security lets a session
-- see only rows for the tenant set with SET LOCAL app.tenant_id = '<id>'. The application role must NOT be
-- a superuser or the table owner, or RLS is bypassed.

CREATE TABLE types (
  tenant_id  text NOT NULL,
  id         text NOT NULL,
  json       jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE runs (
  tenant_id  text NOT NULL,
  run_id     text NOT NULL,
  type_id    text NOT NULL,
  started_at bigint NOT NULL,
  json       jsonb NOT NULL,
  PRIMARY KEY (tenant_id, run_id),
  FOREIGN KEY (tenant_id, type_id) REFERENCES types (tenant_id, id)
);
CREATE INDEX runs_by_type ON runs (tenant_id, type_id, started_at DESC);
CREATE TABLE stale (
  tenant_id  text NOT NULL,
  asset_id   text NOT NULL,
  json       jsonb NOT NULL,
  PRIMARY KEY (tenant_id, asset_id)
);
CREATE TABLE audit (
  tenant_id  text NOT NULL,
  id         text NOT NULL,
  at         timestamptz NOT NULL,
  json       jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
-- Audit is append-only (SEC-006): no UPDATE or DELETE for the application role.
REVOKE UPDATE, DELETE ON audit FROM PUBLIC;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['types', 'runs', 'stale', 'audit'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t);
  END LOOP;
END $$;
