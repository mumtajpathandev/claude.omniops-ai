-- OmniOps AI: schema v2, step 2 of 3. Platform control-plane tables (ARC-013, ARC-023, DEC-40).
-- The control plane is one database. It holds the tenant registry (which database a tenant lives in), platform audit
-- and entitlements/quotas, and no tenant evidence. Every table carries tenant_id and is hash-partitioned by it like the
-- tenant tables, with forced row-level security. The tenant policy lets a tenant context see only its own row;
-- the platform role has its own policy that sees all rows. Only omniops_platform may write these tables.

-- Where each tenant's data lives. database_target is a vault reference such as vault:db/acme (never a connection
-- string), resolved on the server (docs/database.md). In a dedicated or own-cloud database this table is simply empty.
CREATE TABLE tenant_registry (
  tenant_id text NOT NULL,
  display_name text,
  tier text NOT NULL CHECK (tier IN ('pooled', 'dedicated', 'own-cloud')),
  database_target text NOT NULL CHECK (database_target ~ '^vault:[A-Za-z0-9_./-]+$'),
  region text NOT NULL CHECK (region <> ''),
  partition_key text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'offboarding')),
  status_reason text,
  encryption_key_ref text CHECK (encryption_key_ref ~ '^(vault|kms):[A-Za-z0-9_./-]+$'),
  -- a move in progress: the old target is kept until someone confirms the new one (docs/database.md)
  previous_target text CHECK (previous_target ~ '^vault:[A-Za-z0-9_./-]+$'),
  move_stage text CHECK (move_stage IN ('copying')),
  move_target text CHECK (move_target ~ '^vault:[A-Za-z0-9_./-]+$'),
  key_erase_requested_at timestamptz,
  erased_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id),
  CONSTRAINT partition_key_is_tenant CHECK (partition_key = tenant_id)
) PARTITION BY HASH (tenant_id);

-- Platform and support actions, append-only, with a month split like the tenant audit table. tenant_id is the tenant the
-- action concerns, or 'platform' for an action that concerns none.
CREATE TABLE platform_audit (
  tenant_id text NOT NULL, id text NOT NULL, at timestamptz NOT NULL, actor text NOT NULL, action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (tenant_id, id, at)
) PARTITION BY HASH (tenant_id);

-- Plan features switched on for a tenant (ARC-013).
CREATE TABLE entitlements (
  tenant_id text NOT NULL, feature text NOT NULL, enabled boolean NOT NULL DEFAULT true, plan text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, feature)
) PARTITION BY HASH (tenant_id);

-- Noisy-neighbour budgets (ARC-009, ARC-023). scope is a connection id for the per-connection budgets, otherwise ''.
CREATE TABLE quotas (
  tenant_id text NOT NULL,
  quota_key text NOT NULL CHECK (quota_key IN ('records', 'storage_bytes', 'source_calls_per_hour', 'concurrent_runs', 'agent_runs', 'model_spend_cents')),
  scope text NOT NULL DEFAULT '',
  limit_value bigint NOT NULL CHECK (limit_value >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, quota_key, scope)
) PARTITION BY HASH (tenant_id);

SELECT omniops_hash_partitions('tenant_registry');
SELECT omniops_hash_partitions('entitlements');
SELECT omniops_hash_partitions('quotas');
SELECT omniops_hash_partitions('platform_audit', 32, 'at');
SELECT omniops_ensure_time_partitions('platform_audit', current_date, 3);

-- Row-level security, forced, as on the tenant tables, plus a policy that lets the platform role see and write all rows.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tenant_registry', 'platform_audit', 'entitlements', 'quotas'] LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT tenant_id_not_empty CHECK (tenant_id <> %L)', t, '');
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t);
    EXECUTE format('CREATE POLICY platform_full ON %I TO omniops_platform USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- Grants. The application role reads its own entitlements and quotas and nothing else here. It cannot read the registry
-- or platform audit at all (no privilege), so a tenant request can never learn where another tenant lives.
GRANT SELECT ON entitlements, quotas TO omniops_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_registry, entitlements, quotas TO omniops_platform;
GRANT SELECT, INSERT ON platform_audit TO omniops_platform;

CREATE TRIGGER platform_audit_append_only BEFORE UPDATE OR DELETE ON platform_audit
  FOR EACH ROW EXECUTE FUNCTION omniops_append_only();
