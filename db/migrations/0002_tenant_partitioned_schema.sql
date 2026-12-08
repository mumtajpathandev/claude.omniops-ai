-- OmniOps AI: schema v2, step 1 of 3 (PostgreSQL 16).
-- Decision DEC-40 (amends DEC-38): every table is partitioned by tenant, and a tenant can later move to a database
-- of its own. Requirements: ARC-007, ARC-016, ARC-025 to ARC-028, DEC-36 to DEC-38.
--
-- What this file does
--   1. Creates the two database roles the application uses (never the table owner, never a superuser, ARC-016).
--   2. Replaces the four tables of 0001 with HASH-partitioned (by tenant_id) versions and adds the other six tables
--      the API store uses (apps/api/src/store.ts), the asset layers of ARC-026, and an attribute history.
--   3. Turns on and FORCES row-level security on every table, with one policy on current_setting('app.tenant_id').
--   4. Adds time sub-partitions (by month) under every hash partition of the three growing history tables.
--
-- Files that follow: 0003_control_plane.sql (platform tables), 0004_tenant_lifecycle.sql (isolate, offboard).
-- STATUS: applied to PostgreSQL 16 and checked by db/tests/isolation.sql in CI (.github/workflows/ci.yml).

-- 1. Roles ----------------------------------------------------------------------------------------------------------
-- omniops_app:      what the API connects as for tenant data. Sees one tenant at a time.
-- omniops_platform: what the control-plane service and the offboarding procedure connect as.
-- Both are NOLOGIN groups; give your login roles membership (GRANT omniops_app TO my_login_role).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'omniops_app') THEN CREATE ROLE omniops_app NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'omniops_platform') THEN CREATE ROLE omniops_platform NOLOGIN; END IF;
END $$;

-- 2. Partition helpers ----------------------------------------------------------------------------------------------
-- Hash partitions: <table>_h00 .. <table>_h31. A table that also keeps history is sub-partitioned by month under
-- every hash partition, with a DEFAULT partition that catches anything outside the months created so far.
CREATE FUNCTION omniops_hash_partitions(p_parent regclass, p_modulus int DEFAULT 32, p_range_column text DEFAULT NULL)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE
  v_name text := (SELECT relname FROM pg_class WHERE oid = p_parent);
  v_child text;
BEGIN
  FOR r IN 0 .. p_modulus - 1 LOOP
    v_child := format('%s_h%s', v_name, lpad(r::text, 2, '0'));
    IF p_range_column IS NULL THEN
      EXECUTE format('CREATE TABLE %I PARTITION OF %s FOR VALUES WITH (MODULUS %s, REMAINDER %s)', v_child, p_parent, p_modulus, r);
    ELSE
      EXECUTE format('CREATE TABLE %I PARTITION OF %s FOR VALUES WITH (MODULUS %s, REMAINDER %s) PARTITION BY RANGE (%I)', v_child, p_parent, p_modulus, r, p_range_column);
      EXECUTE format('CREATE TABLE %I PARTITION OF %I DEFAULT', v_child || '_default', v_child);
    END IF;
  END LOOP;
  RETURN p_modulus;
END $$;

-- One month partition under one range-partitioned node. Returns true when it was created, false when it existed.
CREATE FUNCTION omniops_create_month_partition(p_node regclass, p_month date) RETURNS boolean
LANGUAGE plpgsql SET timezone TO 'UTC' AS $$
DECLARE
  v_name text := format('%s_%s', (SELECT relname FROM pg_class WHERE oid = p_node), to_char(p_month, 'YYYYMM'));
  v_from timestamptz := date_trunc('month', p_month)::timestamptz;
BEGIN
  -- exists already? Decided by the range, not the name: a swapped-in partition keeps its old children's names (0004).
  IF EXISTS (SELECT 1 FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
             WHERE i.inhparent = p_node AND pg_get_expr(c.relpartbound, c.oid) = format('FOR VALUES FROM (%L) TO (%L)', v_from, v_from + interval '1 month')) THEN
    RETURN false;
  END IF;
  EXECUTE format('CREATE TABLE %I PARTITION OF %s FOR VALUES FROM (%L) TO (%L)', v_name, p_node, v_from, v_from + interval '1 month');
  RETURN true;
END $$;

-- Creates the month partitions from p_from for p_months months under every range-partitioned node of a table
-- (one per hash partition, and one per isolated tenant, see 0004). Safe to run again; run it monthly, ahead of time.
-- If a DEFAULT partition already holds rows for a month, PostgreSQL refuses: move those rows first (docs/database.md).
CREATE FUNCTION omniops_ensure_time_partitions(p_root regclass, p_from date, p_months int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_node regclass; v_made int := 0;
BEGIN
  FOR v_node IN
    SELECT t.relid FROM pg_partition_tree(p_root) t
    JOIN pg_partitioned_table pt ON pt.partrelid = t.relid AND pt.partstrat = 'r'
  LOOP
    FOR m IN 0 .. p_months - 1 LOOP
      IF omniops_create_month_partition(v_node, (date_trunc('month', p_from) + make_interval(months => m))::date) THEN v_made := v_made + 1; END IF;
    END LOOP;
  END LOOP;
  RETURN v_made;
END $$;

-- Append-only tables (SEC-006): nobody changes or removes a row, not even the table owner. The one exception is the
-- offboarding procedure (0004), which sets omniops.purge_append_only for the length of its own transaction.
CREATE FUNCTION omniops_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('omniops.purge_append_only', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'table % is append-only (SEC-006)', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;

-- 3. Move the four 0001 tables out of the way, create the v2 tables, copy any rows, drop the old ones. ---------------
ALTER TABLE runs  RENAME TO runs_v1;   ALTER INDEX runs_pkey  RENAME TO runs_v1_pkey;
ALTER INDEX runs_by_type RENAME TO runs_v1_by_type;
ALTER TABLE runs_v1 RENAME CONSTRAINT runs_tenant_id_type_id_fkey TO runs_v1_type_fkey;
ALTER TABLE types RENAME TO types_v1;  ALTER INDEX types_pkey RENAME TO types_v1_pkey;
ALTER TABLE stale RENAME TO stale_v1;  ALTER INDEX stale_pkey RENAME TO stale_v1_pkey;
ALTER TABLE audit RENAME TO audit_v1;  ALTER INDEX audit_pkey RENAME TO audit_v1_pkey;

-- Tenant data tables. Column names and meanings match the SQLite store one for one (json is the record as the
-- application wrote it), so the same Storage interface runs on both. tenant_id leads every primary key, because it is
-- the partition key. Foreign keys between the store's tables are not declared (the SQLite store never had any, and a
-- tenant move loads tables in any order); referential rules are the application's.
CREATE TABLE types (
  tenant_id text NOT NULL, id text NOT NULL, json jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
) PARTITION BY HASH (tenant_id);

-- Run history: also split by month (ARC-028). started_ts is started_at as a timestamp, because a partition key cannot
-- be a generated column; the adapter writes both.
CREATE TABLE runs (
  tenant_id text NOT NULL, run_id text NOT NULL, type_id text NOT NULL, started_at bigint NOT NULL,
  started_ts timestamptz NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, run_id, started_ts)
) PARTITION BY HASH (tenant_id);
CREATE INDEX runs_by_type ON runs (tenant_id, type_id, started_at DESC);

CREATE TABLE stale (
  tenant_id text NOT NULL, asset_id text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, asset_id)
) PARTITION BY HASH (tenant_id);

CREATE TABLE audit (
  tenant_id text NOT NULL, id text NOT NULL, at timestamptz NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id, at)
) PARTITION BY HASH (tenant_id);
CREATE INDEX audit_by_time ON audit (tenant_id, at DESC, id);

CREATE TABLE notifications (
  tenant_id text NOT NULL, id text NOT NULL, to_user text NOT NULL, created_at text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
) PARTITION BY HASH (tenant_id);
CREATE INDEX notifications_by_user ON notifications (tenant_id, to_user, created_at DESC);

CREATE TABLE tenant_config (
  tenant_id text NOT NULL, key text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, key)
) PARTITION BY HASH (tenant_id);

CREATE TABLE role_grants (
  tenant_id text NOT NULL, user_id text NOT NULL, role text NOT NULL,
  PRIMARY KEY (tenant_id, user_id, role)
) PARTITION BY HASH (tenant_id);

CREATE TABLE mcp (
  tenant_id text NOT NULL, id text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
) PARTITION BY HASH (tenant_id);

CREATE TABLE uploads (
  tenant_id text NOT NULL, id text NOT NULL, submitted_at text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
) PARTITION BY HASH (tenant_id);

CREATE TABLE managed (
  tenant_id text NOT NULL, type_id text NOT NULL, key text NOT NULL, json jsonb NOT NULL,
  PRIMARY KEY (tenant_id, type_id, key)
) PARTITION BY HASH (tenant_id);

-- Asset layers (ARC-026, DEC-37, SRC-002).
-- Layer 1: the asset, with the columns every asset has and screens filter on.
-- Layer 3 sits on the same row: `effective` is the value to show per attribute (the override if there is one,
-- otherwise the preferred source), rebuilt whenever attributes change, with a GIN index for filtering.
CREATE TABLE assets (
  tenant_id text NOT NULL, asset_id text NOT NULL, type_id text NOT NULL, name text NOT NULL,
  owner text, team text, tier text, environment text, state text NOT NULL DEFAULT 'CANDIDATE',
  effective jsonb NOT NULL DEFAULT '{}'::jsonb, effective_built_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, asset_id)
) PARTITION BY HASH (tenant_id);
CREATE INDEX assets_by_type  ON assets (tenant_id, type_id, name);
CREATE INDEX assets_by_owner ON assets (tenant_id, owner) WHERE owner IS NOT NULL;
CREATE INDEX assets_by_team  ON assets (tenant_id, team)  WHERE team  IS NOT NULL;
CREATE INDEX assets_effective_gin ON assets USING gin (effective jsonb_path_ops);

-- Layer 2: one row per attribute per source. A manual override is its own row (source = 'override') that carries who
-- set it, why and when it is reviewed (SRC-002, SRC-006); a sync never writes it.
CREATE TABLE asset_attribute (
  tenant_id text NOT NULL, asset_id text NOT NULL, field_id text NOT NULL, source text NOT NULL,
  value_type text NOT NULL CHECK (value_type IN ('text', 'number', 'boolean', 'timestamp', 'json')),
  value_text text, value_number numeric, value_bool boolean, value_ts timestamptz, value_json jsonb,
  observed_at timestamptz NOT NULL,
  is_override boolean NOT NULL DEFAULT false, set_by text, reason text, review_by date,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, asset_id, field_id, source),
  -- exactly one typed value column is filled, the one that value_type names
  CONSTRAINT one_typed_value CHECK (
    (value_type = 'text'      AND value_text   IS NOT NULL AND value_number IS NULL AND value_bool IS NULL AND value_ts IS NULL AND value_json IS NULL) OR
    (value_type = 'number'    AND value_number IS NOT NULL AND value_text   IS NULL AND value_bool IS NULL AND value_ts IS NULL AND value_json IS NULL) OR
    (value_type = 'boolean'   AND value_bool   IS NOT NULL AND value_text   IS NULL AND value_number IS NULL AND value_ts IS NULL AND value_json IS NULL) OR
    (value_type = 'timestamp' AND value_ts     IS NOT NULL AND value_text   IS NULL AND value_number IS NULL AND value_bool IS NULL AND value_json IS NULL) OR
    (value_type = 'json'      AND value_json   IS NOT NULL AND value_text   IS NULL AND value_number IS NULL AND value_bool IS NULL AND value_ts IS NULL)),
  CONSTRAINT override_is_complete CHECK ((source = 'override') = is_override AND (NOT is_override OR (set_by IS NOT NULL AND reason IS NOT NULL AND review_by IS NOT NULL)))
) PARTITION BY HASH (tenant_id);
-- No foreign key to assets: PostgreSQL refuses to detach a partition of a referenced table, and the isolate-a-large-tenant
-- procedure (0004) has to swap one. The trigger below gives the same cascade on delete; the application writes an asset
-- before its attributes.
CREATE FUNCTION omniops_cascade_asset_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- relocating or purging a tenant (0004) moves every table itself and must not cascade
  IF current_setting('omniops.purge_append_only', true) = 'on' THEN RETURN OLD; END IF;
  DELETE FROM asset_attribute WHERE tenant_id = OLD.tenant_id AND asset_id = OLD.asset_id;
  RETURN OLD;
END $$;
CREATE INDEX asset_attribute_review ON asset_attribute (tenant_id, review_by) WHERE is_override;
CREATE INDEX asset_attribute_by_field ON asset_attribute (tenant_id, field_id, value_text) WHERE value_text IS NOT NULL;

-- Attribute history: every change of an attribute row, append-only, split by month (ARC-028, SRC-001, SRC-005).
CREATE TABLE asset_attribute_history (
  tenant_id text NOT NULL, change_id uuid NOT NULL DEFAULT gen_random_uuid(), asset_id text NOT NULL,
  field_id text NOT NULL, source text NOT NULL, changed_at timestamptz NOT NULL,
  change_kind text NOT NULL CHECK (change_kind IN ('sync', 'override', 'revert', 'confirmed-at-source', 'bulk-upload')),
  old_value jsonb, new_value jsonb, changed_by text,
  PRIMARY KEY (tenant_id, change_id, changed_at)
) PARTITION BY HASH (tenant_id);
CREATE INDEX asset_attribute_history_by_asset ON asset_attribute_history (tenant_id, asset_id, changed_at DESC);

-- Partitions: 32 hash partitions per table; month sub-partitions (the current month and two ahead) for the three
-- history tables. omniops_ensure_time_partitions adds more.
SELECT omniops_hash_partitions('types');
SELECT omniops_hash_partitions('stale');
SELECT omniops_hash_partitions('notifications');
SELECT omniops_hash_partitions('tenant_config');
SELECT omniops_hash_partitions('role_grants');
SELECT omniops_hash_partitions('mcp');
SELECT omniops_hash_partitions('uploads');
SELECT omniops_hash_partitions('managed');
SELECT omniops_hash_partitions('assets');
SELECT omniops_hash_partitions('asset_attribute');
SELECT omniops_hash_partitions('runs', 32, 'started_ts');
SELECT omniops_hash_partitions('audit', 32, 'at');
SELECT omniops_hash_partitions('asset_attribute_history', 32, 'changed_at');
SELECT omniops_ensure_time_partitions('runs', current_date, 3);
SELECT omniops_ensure_time_partitions('audit', current_date, 3);
SELECT omniops_ensure_time_partitions('asset_attribute_history', current_date, 3);

-- Carry over anything 0001 held (a database that was never used has nothing), then drop it.
INSERT INTO types (tenant_id, id, json) SELECT tenant_id, id, json FROM types_v1;
INSERT INTO runs (tenant_id, run_id, type_id, started_at, started_ts, json)
  SELECT tenant_id, run_id, type_id, started_at, to_timestamp(started_at / 1000.0), json FROM runs_v1;
INSERT INTO stale (tenant_id, asset_id, json) SELECT tenant_id, asset_id, json FROM stale_v1;
INSERT INTO audit (tenant_id, id, at, json) SELECT tenant_id, id, at, json FROM audit_v1;
DROP TABLE runs_v1;
DROP TABLE types_v1;
DROP TABLE stale_v1;
DROP TABLE audit_v1;

-- 4. Row-level security, forced, on every tenant table (ARC-016) ----------------------------------------------------
-- A row is visible and writable only when its tenant_id equals the session setting app.tenant_id. An unset or empty
-- setting matches nothing (the CHECK stops a row whose tenant_id is empty, which an empty setting would match).
-- FORCE makes the policy bind the table owner too. Policies are declared on the parent; partitions are reached only
-- through the parent, and no role but the owner is granted anything on a partition.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['types', 'runs', 'stale', 'audit', 'notifications', 'tenant_config', 'role_grants', 'mcp',
                           'uploads', 'managed', 'assets', 'asset_attribute', 'asset_attribute_history'] LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT tenant_id_not_empty CHECK (tenant_id <> %L)', t, '');
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t);
    -- application role: read and write; platform role: read and delete (offboarding runs under a tenant context)
    IF t IN ('audit', 'asset_attribute_history') THEN
      EXECUTE format('GRANT SELECT, INSERT ON %I TO omniops_app', t);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO omniops_app', t);
    END IF;
    EXECUTE format('GRANT SELECT, DELETE ON %I TO omniops_platform', t);
  END LOOP;
END $$;

CREATE TRIGGER assets_cascade_attributes AFTER DELETE ON assets
  FOR EACH ROW EXECUTE FUNCTION omniops_cascade_asset_delete();

-- Audit and attribute history are append-only for everyone (SEC-006).
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit
  FOR EACH ROW EXECUTE FUNCTION omniops_append_only();
CREATE TRIGGER asset_attribute_history_append_only BEFORE UPDATE OR DELETE ON asset_attribute_history
  FOR EACH ROW EXECUTE FUNCTION omniops_append_only();

-- Index and query-plan notes (ARC-028). Every list query the API makes has tenant_id in its WHERE clause, so the planner
-- prunes to one of the 32 hash partitions, then uses the index named here:
--   types by tenant            types_pkey                    (tenant_id, id)
--   runs of a type, newest     runs_by_type                  (tenant_id, type_id, started_at DESC)
--   audit newest first         audit_by_time                 (tenant_id, at DESC, id)
--   notifications of a person  notifications_by_user         (tenant_id, to_user, created_at DESC)
--   assets of a type by name   assets_by_type                (tenant_id, type_id, name)
--   filter on a type-specific attribute: assets_effective_gin, e.g.  effective @> '{"region":"eu-west-1"}'
--   overrides due for review   asset_attribute_review        (tenant_id, review_by) WHERE is_override
-- Queries that name no tenant_id are refused by row-level security anyway (they see nothing), and would scan every partition.
