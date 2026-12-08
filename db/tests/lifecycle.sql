-- Lifecycle checks (DEC-40): give a tenant a partition of its own, then offboard it. Run by CI after isolation.sql, as a
-- superuser, on the database seeded with tenant_a and tenant_b. These are destructive for tenant_a.
\set ON_ERROR_STOP on
-- month partitions can be added again and again without error
SELECT omniops_ensure_time_partitions('audit', current_date, 6);
DO $$ BEGIN IF omniops_ensure_time_partitions('audit', current_date, 6) <> 0 THEN RAISE EXCEPTION 'ensure_time_partitions is not idempotent'; END IF; END $$;
DO $$
DECLARE before_a int; before_b int; part text; tbl text;
BEGIN
  PERFORM set_config('app.tenant_id', 'tenant_a', true);
  INSERT INTO audit (tenant_id, id, at, json) SELECT 'tenant_a', 'old' || g, now() - make_interval(months => g), '{}' FROM generate_series(1, 3) g;
  INSERT INTO assets (tenant_id, asset_id, type_id, name) SELECT 'tenant_a', 'bulk' || g, 'ty1', 'Bulk ' || g FROM generate_series(1, 50) g;
  SELECT count(*) INTO before_a FROM audit WHERE tenant_id = 'tenant_a';
  FOREACH tbl IN ARRAY ARRAY['types', 'audit', 'runs', 'assets', 'asset_attribute', 'asset_attribute_history'] LOOP
    part := omniops_isolate_tenant(tbl::regclass, 'tenant_a');
    IF to_regclass('public.' || part) IS NULL THEN RAISE EXCEPTION 'no partition % for %', part, tbl; END IF;
  END LOOP;
  IF (SELECT count(*) FROM audit WHERE tenant_id = 'tenant_a') <> before_a THEN RAISE EXCEPTION 'audit rows lost by isolating tenant_a'; END IF;
  IF (SELECT count(*) FROM audit WHERE tenant_id = 'tenant_b') <> 1 THEN RAISE EXCEPTION 'tenant_b audit changed by isolating tenant_a'; END IF;
  IF (SELECT count(*) FROM assets WHERE tenant_id = 'tenant_a') <> 51 THEN RAISE EXCEPTION 'asset rows lost'; END IF;
  IF (SELECT count(*) FROM asset_attribute WHERE tenant_id = 'tenant_a') <> 2 THEN RAISE EXCEPTION 'attribute rows lost'; END IF;
  -- the tenant's rows live in the tenant's partition, not in the shared remainder
  IF (SELECT count(*) FROM audit WHERE tenant_id = 'tenant_a' AND tableoid::regclass::text NOT LIKE 'audit\_t\_%' AND tableoid::regclass::text NOT LIKE 'audit\_h%\_t\_%') <> 0 THEN
    RAISE EXCEPTION 'tenant_a audit rows are not in tenant_a partition: %', (SELECT string_agg(DISTINCT tableoid::regclass::text, ',') FROM audit WHERE tenant_id = 'tenant_a');
  END IF;
  -- writes still work through the parent, and a second tenant can be isolated in the same bucket afterwards
  INSERT INTO audit (tenant_id, id, at, json) VALUES ('tenant_a', 'after', now(), '{}');
  IF (SELECT count(*) FROM types WHERE tenant_id = 'tenant_a') <> 1 THEN RAISE EXCEPTION 'types write/read broke'; END IF;
  -- the month partitions can still be extended after isolation
  PERFORM omniops_ensure_time_partitions('audit', current_date, 8);
  RAISE NOTICE 'isolate tenant partition checks passed';
END $$;

-- a second tenant in the same hash bucket as tenant_a (found by hash) is isolated too
DO $$
DECLARE other text; i int := 0; rem_a int; part text;
BEGIN
  SELECT r INTO rem_a FROM generate_series(0, 31) r WHERE satisfies_hash_partition('types'::regclass, 32, r, 'tenant_a'::text);
  LOOP
    i := i + 1; other := 'neighbour' || i;
    EXIT WHEN satisfies_hash_partition('types'::regclass, 32, rem_a, other::text);
  END LOOP;
  PERFORM set_config('app.tenant_id', other, true);
  INSERT INTO types VALUES (other, 'ty9', '{}');
  part := omniops_isolate_tenant('types', other);
  IF (SELECT count(*) FROM types WHERE tenant_id = other) <> 1 THEN RAISE EXCEPTION 'neighbour row lost'; END IF;
  PERFORM set_config('app.tenant_id', 'tenant_a', true);
  IF (SELECT count(*) FROM types WHERE tenant_id = 'tenant_a') <> 1 THEN RAISE EXCEPTION 'tenant_a row lost after neighbour isolate'; END IF;
  BEGIN PERFORM omniops_isolate_tenant('types', other); RAISE EXCEPTION 'isolating twice was allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%already has its own partition%' THEN RAISE; END IF; END;
  RAISE NOTICE 'second tenant in the same bucket isolated';
END $$;

-- Offboarding: refused unless the registry says offboarding.
DO $$
BEGIN
  BEGIN PERFORM omniops_offboard_tenant('tenant_a', 'ops', 'contract ended'); RAISE EXCEPTION 'offboarding an active tenant was allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%set it to offboarding first%' THEN RAISE; END IF; END;
  BEGIN PERFORM omniops_offboard_tenant('nobody', 'ops', 'x'); RAISE EXCEPTION 'offboarding an unknown tenant was allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'unknown tenant%' THEN RAISE; END IF; END;
END $$;
UPDATE tenant_registry SET status = 'offboarding' WHERE tenant_id = 'tenant_a';
SELECT omniops_offboard_tenant('tenant_a', 'ops', 'contract ended') AS tables_processed;
DO $$
DECLARE t regclass; n int;
BEGIN
  FOR t IN SELECT * FROM omniops_tenant_tables() LOOP
    IF t::text IN ('tenant_registry', 'platform_audit') THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM %s WHERE tenant_id = %L', t, 'tenant_a') INTO n;
    IF n <> 0 THEN RAISE EXCEPTION 'tenant_a still has % rows in %', n, t; END IF;
    EXECUTE format('SELECT count(*) FROM %s WHERE tenant_id = %L', t, 'tenant_b') INTO n;
    IF n < 1 THEN RAISE EXCEPTION 'tenant_b lost its rows in %', t; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname LIKE '%\_t\_' || substr(md5('tenant_a'), 1, 10) || '%') THEN
    RAISE EXCEPTION 'a partition of tenant_a was not dropped: %', (SELECT string_agg(relname, ',') FROM pg_class WHERE relname LIKE '%\_t\_' || substr(md5('tenant_a'), 1, 10) || '%');
  END IF;
  IF (SELECT erased_at IS NULL OR encryption_key_ref IS NOT NULL OR key_erase_requested_at IS NULL FROM tenant_registry WHERE tenant_id = 'tenant_a') THEN RAISE EXCEPTION 'registry not marked erased'; END IF;
  IF (SELECT count(*) FROM platform_audit WHERE tenant_id = 'tenant_a' AND action = 'tenant.offboard' AND detail ->> 'auditDigest' ~ '^[0-9a-f]{64}$' AND detail ->> 'encryptionKeyRef' = 'kms:key/tenant_a') <> 1 THEN
    RAISE EXCEPTION 'no deletion record with audit digest and key reference in platform_audit';
  END IF;
  BEGIN PERFORM omniops_offboard_tenant('tenant_a', 'ops', 'again'); RAISE EXCEPTION 'second offboarding was allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%already erased%' THEN RAISE; END IF; END;
  RAISE NOTICE 'offboarding checks passed';
END $$;
-- The append-only guard is back on after offboarding, even for the owner.
DO $$
BEGIN
  PERFORM set_config('app.tenant_id', 'tenant_b', true);
  BEGIN DELETE FROM audit WHERE tenant_id = 'tenant_b'; RAISE EXCEPTION 'audit delete allowed after offboarding';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
