-- OmniOps AI: schema v2, step 3 of 3. Tenant lifecycle procedures (DEC-40, ARC-020, ARC-022, DEC-13, ARC-027).
-- Run these as the table owner (the migration role) or, for offboarding, as omniops_platform. They are plain SQL
-- functions so an operator can read exactly what they do. docs/database.md explains when to use each.

-- The tables that belong to one tenant: every top-level (not partition) table in public with a tenant_id column.
CREATE FUNCTION omniops_tenant_tables() RETURNS SETOF regclass LANGUAGE sql STABLE AS $$
  SELECT c.oid::regclass
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
  WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
  ORDER BY c.relname
$$;

-- 1. Give a large tenant a partition of its own (inside the shared database) -------------------------------------------
-- Hash partitions cannot hold a "just this tenant" partition, so the hash partition that holds the tenant is replaced by a
-- LIST-partitioned one with two children: the tenant's own partition, and a DEFAULT partition that is the old hash
-- partition with the tenant's rows taken out. Nothing else about the table changes and no code changes: queries still go
-- through the parent. For a month-split table the tenant's partition is itself split by month.
-- Locks the table while it runs (ACCESS EXCLUSIVE on the one hash partition and a brief lock on the parent); run it
-- in a quiet period. Returns the name of the new partition.
CREATE FUNCTION omniops_isolate_tenant(p_root regclass, p_tenant text) RETURNS text
LANGUAGE plpgsql SET timezone TO 'UTC' AS $$
DECLARE
  v_root_name text := (SELECT relname FROM pg_class WHERE oid = p_root);
  v_child regclass; v_child_name text; v_strat "char"; v_mod int; v_rem int;
  v_list regclass; v_default regclass; v_part_name text; v_range_col text; v_old_name text;
  v_first timestamptz; v_last timestamptz; v_expr text;
BEGIN
  IF p_tenant IS NULL OR p_tenant = '' THEN RAISE EXCEPTION 'tenant id is required'; END IF;
  -- which hash partition holds this tenant?
  FOR v_child, v_expr IN
    SELECT i.inhrelid::regclass, pg_get_expr(c.relpartbound, c.oid)
    FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid WHERE i.inhparent = p_root
  LOOP
    v_mod := substring(v_expr from 'modulus (\d+)')::int; v_rem := substring(v_expr from 'remainder (\d+)')::int;
    EXIT WHEN satisfies_hash_partition(p_root, v_mod, v_rem, p_tenant);
  END LOOP;
  IF v_child IS NULL THEN RAISE EXCEPTION '% is not hash-partitioned', p_root; END IF;
  v_child_name := (SELECT relname FROM pg_class WHERE oid = v_child);
  SELECT partstrat INTO v_strat FROM pg_partitioned_table WHERE partrelid = v_child;
  -- is the table month-split? (its hash partitions are range-partitioned, or its list partitions' children are)
  SELECT a.attname INTO v_range_col FROM pg_partitioned_table pt JOIN pg_attribute a ON a.attrelid = pt.partrelid AND a.attnum = pt.partattrs[0]
   WHERE pt.partrelid = v_child AND pt.partstrat = 'r';

  IF v_strat = 'l' THEN
    -- a tenant already isolated in this bucket: the list node exists; take the rows out of its DEFAULT partition
    v_list := v_child;
    SELECT i.inhrelid::regclass INTO v_default FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
     WHERE i.inhparent = v_list AND pg_get_expr(c.relpartbound, c.oid) = 'DEFAULT';
    SELECT a.attname INTO v_range_col FROM pg_partitioned_table pt JOIN pg_attribute a ON a.attrelid = pt.partrelid AND a.attnum = pt.partattrs[0]
     WHERE pt.partrelid = v_default AND pt.partstrat = 'r';
    IF EXISTS (SELECT 1 FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid WHERE i.inhparent = v_list
               AND pg_get_expr(c.relpartbound, c.oid) = format('FOR VALUES IN (%L)', p_tenant)) THEN
      RAISE EXCEPTION 'tenant % already has its own partition of %', p_tenant, p_root;
    END IF;
  ELSE
    v_old_name := v_child_name || '_rest';
    v_list := NULL;
  END IF;

  IF v_list IS NULL THEN
    -- build the LIST node next to the old hash partition, move the old partition under it as DEFAULT, swap it in
    v_part_name := v_child_name || '_l';
    EXECUTE format('CREATE TABLE %I (LIKE %s INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES) PARTITION BY LIST (tenant_id)', v_part_name, p_root);
    EXECUTE format('ALTER TABLE %s DETACH PARTITION %s', p_root, v_child);
    EXECUTE format('ALTER TABLE %s RENAME TO %I', v_child, v_old_name);
    EXECUTE format('ALTER TABLE %I ATTACH PARTITION %I DEFAULT', v_part_name, v_old_name);
    EXECUTE format('ALTER TABLE %I RENAME TO %I', v_part_name, v_child_name);
    EXECUTE format('ALTER TABLE %s ATTACH PARTITION %I FOR VALUES WITH (MODULUS %s, REMAINDER %s)', p_root, v_child_name, v_mod, v_rem);
    v_list := to_regclass(format('public.%I', v_child_name));
    v_default := to_regclass(format('public.%I', v_old_name));
  END IF;

  -- move the tenant's rows out of the DEFAULT partition, create the tenant's partition, load it
  EXECUTE format('CREATE TEMP TABLE omniops_moved AS SELECT * FROM %s WHERE tenant_id = %L', v_default, p_tenant);
  -- relocating rows is not deleting history: lift the append-only guard for this one statement
  PERFORM set_config('omniops.purge_append_only', 'on', true);
  EXECUTE format('DELETE FROM %s WHERE tenant_id = %L', v_default, p_tenant);
  PERFORM set_config('omniops.purge_append_only', 'off', true);
  v_part_name := format('%s_t_%s', v_root_name, substr(md5(p_tenant), 1, 10));
  IF v_range_col IS NULL THEN
    EXECUTE format('CREATE TABLE %I PARTITION OF %s FOR VALUES IN (%L)', v_part_name, v_list, p_tenant);
  ELSE
    EXECUTE format('CREATE TABLE %I PARTITION OF %s FOR VALUES IN (%L) PARTITION BY RANGE (%I)', v_part_name, v_list, p_tenant, v_range_col);
    EXECUTE format('CREATE TABLE %I PARTITION OF %I DEFAULT', v_part_name || '_default', v_part_name);
    EXECUTE format('SELECT min(%1$I), max(%1$I) FROM omniops_moved', v_range_col) INTO v_first, v_last;
    -- month partitions from the oldest moved row to the newest, so none of the rows sits in the DEFAULT partition
    IF v_first IS NOT NULL THEN
      PERFORM omniops_create_month_partition(to_regclass(format('public.%I', v_part_name)), m::date)
        FROM generate_series(date_trunc('month', v_first), date_trunc('month', v_last), interval '1 month') m;
    END IF;
  END IF;
  EXECUTE format('INSERT INTO %I SELECT * FROM omniops_moved', v_part_name);
  DROP TABLE omniops_moved;
  RETURN v_part_name;
END $$;

-- 2. A digest of a tenant's audit trail, kept after the tenant is erased so integrity can still be shown (ARC-020, EVD-004).
-- Run with app.tenant_id set to the tenant (the offboarding procedure does).
CREATE FUNCTION omniops_tenant_audit_digest(p_tenant text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT encode(sha256(convert_to(coalesce(string_agg(id || '|' || to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || md5(json::text), E'\n' ORDER BY at, id), ''), 'UTF8')), 'hex')
  FROM audit WHERE tenant_id = p_tenant
$$;

-- 3. Offboard a tenant (ARC-022, DEC-13). Preconditions: the registry says status = 'offboarding' (set by the operator after
-- the two-person approval ARC-022 asks for). What it does, in one transaction:
--   a. writes the deletion record to platform_audit, with the audit digest and the key reference to erase;
--   b. for every tenant table: if the tenant has a partition of its own, DETACH and DROP it (instant, no row deletes);
--      otherwise delete the tenant's rows (the append-only guard is lifted for this transaction only);
--   c. clears the registry's key reference and stamps key_erase_requested_at and erased_at.
-- It does NOT destroy the encryption key: that is done in the key service by the person named in the platform audit row,
-- and backups age out on the SEC-004 schedule. Returns the number of tables processed.
CREATE FUNCTION omniops_offboard_tenant(p_tenant text, p_requested_by text, p_reason text) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_reg tenant_registry%ROWTYPE; v_table regclass; v_part regclass; v_parent regclass; v_n int := 0; v_dropped int;
BEGIN
  PERFORM set_config('app.tenant_id', p_tenant, true);
  SELECT * INTO v_reg FROM tenant_registry WHERE tenant_id = p_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown tenant %', p_tenant; END IF;
  IF v_reg.status <> 'offboarding' THEN RAISE EXCEPTION 'tenant % is % (set it to offboarding first, after approval)', p_tenant, v_reg.status; END IF;
  IF v_reg.erased_at IS NOT NULL THEN RAISE EXCEPTION 'tenant % was already erased at %', p_tenant, v_reg.erased_at; END IF;
  IF coalesce(p_reason, '') = '' OR coalesce(p_requested_by, '') = '' THEN RAISE EXCEPTION 'a reason and a requester are required'; END IF;

  INSERT INTO platform_audit (tenant_id, id, at, actor, action, detail)
  VALUES (p_tenant, gen_random_uuid()::text, now(), p_requested_by, 'tenant.offboard', jsonb_build_object(
    'reason', p_reason, 'auditDigest', omniops_tenant_audit_digest(p_tenant), 'encryptionKeyRef', v_reg.encryption_key_ref,
    'tier', v_reg.tier, 'databaseTarget', v_reg.database_target));

  PERFORM set_config('omniops.purge_append_only', 'on', true);
  FOR v_table IN SELECT * FROM omniops_tenant_tables() LOOP
    IF v_table::text IN ('tenant_registry', 'platform_audit') THEN CONTINUE; END IF; -- the registry row and the deletion record stay
    v_dropped := 0;
    FOR v_part, v_parent IN
      SELECT t.relid::regclass, t.parentrelid::regclass FROM pg_partition_tree(v_table) t JOIN pg_class c ON c.oid = t.relid
      WHERE t.parentrelid IS NOT NULL AND pg_get_expr(c.relpartbound, c.oid) = format('FOR VALUES IN (%L)', p_tenant)
    LOOP
      EXECUTE format('ALTER TABLE %s DETACH PARTITION %s', v_parent, v_part);
      EXECUTE format('DROP TABLE %s', v_part);
      v_dropped := v_dropped + 1;
    END LOOP;
    EXECUTE format('DELETE FROM %s WHERE tenant_id = %L', v_table, p_tenant); -- no-op after a drop; clears pooled rows
    v_n := v_n + 1;
  END LOOP;
  PERFORM set_config('omniops.purge_append_only', 'off', true);

  UPDATE tenant_registry SET encryption_key_ref = NULL, key_erase_requested_at = now(), erased_at = now(), updated_at = now(),
         status_reason = p_reason WHERE tenant_id = p_tenant;
  RETURN v_n;
END $$;
-- tenant_registry rows are in the way of their own tables list above only by name; platform_audit keeps the record.
-- The platform role runs the procedure; the application role cannot.
REVOKE ALL ON FUNCTION omniops_isolate_tenant(regclass, text), omniops_offboard_tenant(text, text, text), omniops_tenant_audit_digest(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION omniops_offboard_tenant(text, text, text), omniops_tenant_audit_digest(text) TO omniops_platform;
