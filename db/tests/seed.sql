-- Seeds one row in EVERY tenant table for the tenant named by the psql variable :tenant (run as a superuser).
-- db/tests/isolation.sql fails if a table exists that this file does not seed, so a new table cannot be forgotten.
SELECT set_config('app.tenant_id', :'tenant', false);
INSERT INTO types VALUES (:'tenant', 'ty1', '{"id":"ty1"}');
INSERT INTO runs (tenant_id, run_id, type_id, started_at, started_ts, json) VALUES (:'tenant', 'r1', 'ty1', 1765000000000, to_timestamp(1765000000), '{}');
INSERT INTO stale VALUES (:'tenant', 'a1', '{}');
INSERT INTO audit (tenant_id, id, at, json) VALUES (:'tenant', 'e1', now(), '{"id":"e1"}');
INSERT INTO notifications VALUES (:'tenant', 'n1', 'u1', '2026-12-08T10:00:00.000Z', '{}');
INSERT INTO tenant_config VALUES (:'tenant', 'k', '{}');
INSERT INTO role_grants VALUES (:'tenant', 'u1', 'auditor');
INSERT INTO mcp VALUES (:'tenant', 'm1', '{}');
INSERT INTO uploads VALUES (:'tenant', 'up1', '2026-12-08T10:00:00.000Z', '{}');
INSERT INTO managed VALUES (:'tenant', 'ty1', 'k1', '{}');
INSERT INTO assets (tenant_id, asset_id, type_id, name, owner, effective) VALUES (:'tenant', 'as1', 'ty1', 'Asset one', 'dara', '{"owner":"dara","region":"eu-west-1"}');
INSERT INTO asset_attribute (tenant_id, asset_id, field_id, source, value_type, value_text, observed_at) VALUES (:'tenant', 'as1', 'owner', 'cmdb', 'text', 'dara', now());
INSERT INTO asset_attribute (tenant_id, asset_id, field_id, source, value_type, value_text, observed_at, is_override, set_by, reason, review_by) VALUES (:'tenant', 'as1', 'owner', 'override', 'text', 'farid', now(), true, 'dara', 'reorg', current_date + 90);
INSERT INTO asset_attribute_history (tenant_id, asset_id, field_id, source, changed_at, change_kind, new_value) VALUES (:'tenant', 'as1', 'owner', 'override', now(), 'override', '"farid"');
INSERT INTO tenant_registry (tenant_id, tier, database_target, region, partition_key, encryption_key_ref) VALUES (:'tenant', 'pooled', 'vault:db/pooled', 'eu-west', :'tenant', 'kms:key/' || :'tenant');
INSERT INTO platform_audit (tenant_id, id, at, actor, action) VALUES (:'tenant', 'pa1', now(), 'ops', 'tenant.create');
INSERT INTO entitlements (tenant_id, feature) VALUES (:'tenant', 'bulk-upload');
INSERT INTO quotas (tenant_id, quota_key, limit_value) VALUES (:'tenant', 'records', 1000000);
