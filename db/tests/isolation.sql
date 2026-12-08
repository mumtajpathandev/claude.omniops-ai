-- SQL-level isolation checks (ARC-011, ARC-016, ARC-028). Run by CI after db/tests/seed.sql has seeded tenants tenant_a and
-- tenant_b, as a superuser connected to a database with every migration applied. Any failure raises and stops the run.
-- The list of tables comes from information_schema, so a table added later is checked without editing this file.
\set ON_ERROR_STOP on
SELECT set_config('app.tenant_id', '', false);

-- 0. Shape: every base table (not a partition) carries tenant_id, is partitioned, and has FORCED row-level security.
DO $$
DECLARE r record; n int := 0; seeded int;
BEGIN
  FOR r IN
    SELECT t.table_name FROM information_schema.tables t
    WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND NOT (SELECT c.relispartition FROM pg_class c WHERE c.oid = format('public.%I', t.table_name)::regclass)
    ORDER BY 1
  LOOP
    n := n + 1;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = r.table_name AND c.column_name = 'tenant_id') THEN
      RAISE EXCEPTION 'table % has no tenant_id column', r.table_name;
    END IF;
    IF NOT (SELECT c.relkind = 'p' FROM pg_class c WHERE c.oid = format('public.%I', r.table_name)::regclass) THEN
      RAISE EXCEPTION 'table % is not partitioned', r.table_name;
    END IF;
    IF NOT (SELECT c.relrowsecurity AND c.relforcerowsecurity FROM pg_class c WHERE c.oid = format('public.%I', r.table_name)::regclass) THEN
      RAISE EXCEPTION 'table % does not have forced row-level security', r.table_name;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = r.table_name AND p.policyname = 'tenant_isolation') THEN
      RAISE EXCEPTION 'table % has no tenant_isolation policy', r.table_name;
    END IF;
    -- the application role must hold no privilege on any partition (only the parent)
    IF EXISTS (SELECT 1 FROM pg_partition_tree(format('public.%I', r.table_name)::regclass) pt
               WHERE pt.parentrelid IS NOT NULL AND (has_table_privilege('omniops_app', pt.relid, 'SELECT') OR has_table_privilege('omniops_platform', pt.relid, 'SELECT'))) THEN
      RAISE EXCEPTION 'a partition of % is readable by an application role', r.table_name;
    END IF;
    -- seed coverage: both test tenants have a row (superuser sees all rows)
    EXECUTE format('SELECT count(DISTINCT tenant_id) FROM %I WHERE tenant_id IN (%L, %L)', r.table_name, 'tenant_a', 'tenant_b') INTO STRICT seeded;
    IF seeded <> 2 THEN RAISE EXCEPTION 'db/tests/seed.sql does not seed both tenants in table %', r.table_name; END IF;
  END LOOP;
  RAISE NOTICE 'shape and seed checks passed';
END $$;

-- The application role and the superuser's own session setting are separate: from here on, act as the application role.
SET ROLE omniops_app;

-- (From here the table list comes from pg_class: information_schema only lists tables the current role may touch.)
-- 1. With tenant A in context, the role sees zero rows of tenant B in every table it may read, and exactly A's rows.
SELECT set_config('app.tenant_id', 'tenant_a', false);
DO $$
DECLARE r record; seen int; other int; checked int := 0; skipped text := '';
BEGIN
  FOR r IN SELECT relname AS table_name FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition ORDER BY 1 LOOP
    IF NOT has_table_privilege('omniops_app', format('public.%I', r.table_name), 'SELECT') THEN skipped := skipped || ' ' || r.table_name; CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM %I', r.table_name) INTO seen;
    EXECUTE format('SELECT count(*) FROM %I WHERE tenant_id = %L', r.table_name, 'tenant_b') INTO other;
    IF other <> 0 THEN RAISE EXCEPTION 'tenant A context reads % rows of tenant B in %', other, r.table_name; END IF;
    IF seen < 1 THEN RAISE EXCEPTION 'tenant A context sees none of its own rows in %', r.table_name; END IF;
    EXECUTE format('SELECT count(*) FROM %I WHERE tenant_id <> %L', r.table_name, 'tenant_a') INTO other;
    IF other <> 0 THEN RAISE EXCEPTION 'tenant A context reads rows of another tenant in %', r.table_name; END IF;
    checked := checked + 1;
  END LOOP;
  -- the only tables the application role may not read at all are the platform-only ones
  IF trim(skipped) <> 'platform_audit tenant_registry' THEN RAISE EXCEPTION 'unexpected tables unreadable by the application role: %', skipped; END IF;
  RAISE NOTICE 'tenant A sees only its own rows in % tables; platform-only tables refused:%', checked, skipped;
END $$;

-- 2. No tenant context, or an empty one, sees nothing anywhere.
SELECT set_config('app.tenant_id', '', false);
DO $$
DECLARE r record; seen int;
BEGIN
  FOR r IN SELECT relname AS table_name FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition ORDER BY 1 LOOP
    CONTINUE WHEN NOT has_table_privilege('omniops_app', format('public.%I', r.table_name), 'SELECT');
    EXECUTE format('SELECT count(*) FROM %I', r.table_name) INTO seen;
    IF seen <> 0 THEN RAISE EXCEPTION 'an empty tenant context sees % rows in %', seen, r.table_name; END IF;
  END LOOP;
END $$;
RESET app.tenant_id;
DO $$ BEGIN IF (SELECT count(*) FROM types) <> 0 THEN RAISE EXCEPTION 'an unset tenant context sees rows'; END IF; END $$;

-- 3. Writes: tenant A context cannot write a row for tenant B, nor change or delete B's rows; audit cannot be changed at all.
SELECT set_config('app.tenant_id', 'tenant_a', false);
DO $$
BEGIN
  BEGIN INSERT INTO types VALUES ('tenant_b', 'sneaky', '{}'); RAISE EXCEPTION 'insert for tenant B was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE types SET json = '{"hacked":true}'; -- touches only A's rows
  IF (SELECT count(*) FROM types WHERE json ? 'hacked') <> 1 THEN RAISE EXCEPTION 'update reached the wrong rows'; END IF;
  DELETE FROM mcp;
  BEGIN UPDATE audit SET json = '{}'; RAISE EXCEPTION 'audit update was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM audit; RAISE EXCEPTION 'audit delete was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO types VALUES ('', 'x', '{}'); RAISE EXCEPTION 'an empty tenant id was allowed';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
END $$;
RESET ROLE;
-- B's rows were untouched by A's UPDATE and DELETE.
DO $$
BEGIN
  IF (SELECT count(*) FROM types WHERE tenant_id = 'tenant_b' AND NOT json ? 'hacked') <> 1 THEN RAISE EXCEPTION 'tenant B types were changed by tenant A'; END IF;
  IF (SELECT count(*) FROM mcp WHERE tenant_id = 'tenant_b') <> 1 THEN RAISE EXCEPTION 'tenant B mcp rows were deleted by tenant A'; END IF;
  IF (SELECT count(*) FROM mcp WHERE tenant_id = 'tenant_a') <> 0 THEN RAISE EXCEPTION 'tenant A mcp rows should be gone'; END IF;
END $$;

-- 4. Partition pruning: a query that names the tenant reads one hash partition, not 32 (ARC-028).
CREATE FUNCTION pg_temp.plan_of(q text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE l text; out text := '';
BEGIN FOR l IN EXECUTE 'EXPLAIN (COSTS OFF) ' || q LOOP out := out || l || E'\n'; END LOOP; RETURN out; END $$;
DO $$
DECLARE p text; n int;
BEGIN
  p := pg_temp.plan_of($q$SELECT * FROM types WHERE tenant_id = 'tenant_a' AND id = 'ty1'$q$);
  n := (SELECT count(DISTINCT m[1]) FROM regexp_matches(p, 'types_(h\d\d)', 'g') m);
  IF n <> 1 THEN RAISE EXCEPTION 'types lookup reads % hash partitions, expected 1:%', n, E'\n' || p; END IF;
  p := pg_temp.plan_of($q$SELECT * FROM audit WHERE tenant_id = 'tenant_a' AND at >= '2026-12-01' AND at < '2026-12-31' ORDER BY at DESC$q$);
  IF (SELECT count(DISTINCT m[1]) FROM regexp_matches(p, 'audit_(h\d\d)', 'g') m) <> 1 THEN RAISE EXCEPTION 'audit query reads more than one hash partition:%', E'\n' || p; END IF;
  IF p ~ 'audit_h\d\d_default' AND p ~ 'audit_h\d\d_2026(01|02|03)' THEN RAISE EXCEPTION 'audit query is not pruned by time:%', E'\n' || p; END IF;
  p := pg_temp.plan_of($q$SELECT * FROM runs WHERE tenant_id = 'tenant_a' AND type_id = 'ty1' ORDER BY started_at DESC$q$);
  IF (SELECT count(DISTINCT m[1]) FROM regexp_matches(p, 'runs_(h\d\d)', 'g') m) <> 1 THEN RAISE EXCEPTION 'runs list reads more than one hash partition:%', E'\n' || p; END IF;
  p := pg_temp.plan_of($q$SELECT * FROM assets WHERE tenant_id = 'tenant_a' AND effective @> '{"region":"eu-west-1"}'$q$);
  IF (SELECT count(DISTINCT m[1]) FROM regexp_matches(p, 'assets_(h\d\d)', 'g') m) <> 1 THEN RAISE EXCEPTION 'assets filter reads more than one hash partition:%', E'\n' || p; END IF;
  RAISE NOTICE 'partition pruning checks passed';
END $$;
