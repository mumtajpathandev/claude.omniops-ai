import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySchema, checkFrequency, diffSchema, impactPreview, levelFor, nextState, parseFieldLines, plan, pressureOf, shedOrder, validateDefinition,
  type FieldDef, type TypeDefinition,
} from '../src/index.ts';

const base = (fields: FieldDef[], over: Partial<TypeDefinition> = {}): TypeDefinition => ({
  id: 'ty1', tenantId: 't1', kind: 'asset', family: 'cache', name: 'Redis cluster', version: { major: 1, minor: 0 }, fields,
  identityKey: [fields[0]!.id], source: 'AWS', scope: 'tag: engine=redis',
  schedule: { frequency: 'Every 15 minutes', mode: 'balanced', expectedCount: 500, fullReconciliation: 'Weekly' },
  retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: 'All', owner: 'platform', staleEligible: true, ...over,
});
const F = (name: string, type: FieldDef['type'] = 'Text', extra: Partial<FieldDef> = {}): FieldDef => ({ id: `fld-${name}`, name, type, ...extra });

test('DAT-004: field lines parse; bad lines and duplicates are rejected with a reason', () => {
  const r = parseFieldLines('version: Text\nnodes: Number\nhit rate: number');
  assert.ok(r.ok && r.fields.length === 3 && r.fields[2]!.type === 'Number');
  assert.ok(!parseFieldLines('nodes Number').ok);
  assert.ok(!parseFieldLines('a: Blob').ok);
  assert.ok(!parseFieldLines('a: Text\nA: Number').ok);
  assert.ok(!parseFieldLines('  \n ').ok);
});

test('DAT-017: change classes', () => {
  const v1 = base([F('name'), F('nodes', 'Number'), F('mode', 'Choice', { choices: ['a', 'b'] })]);
  const cls = (next: TypeDefinition) => diffSchema(v1, next).class;
  assert.equal(cls(base([...v1.fields, F('region')])), 'compatible');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-nodes' ? { ...f, name: 'node count' } : f)))), 'compatible');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-mode' ? { ...f, type: 'Text' as const } : f)))), 'compatible', 'widening');
  assert.equal(cls(base([...v1.fields, F('tier', 'Text', { required: true, default: 'std' })])), 'needs-review');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-name' ? { ...f, sensitive: true } : f)))), 'needs-review');
  assert.equal(cls(base(v1.fields, { scope: 'tag: engine=valkey' })), 'needs-review');
  assert.equal(cls(base(v1.fields.filter((f) => f.id !== 'fld-nodes'))), 'breaking');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-nodes' ? { ...f, type: 'Text' as const } : f)))), 'compatible');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-name' ? { ...f, type: 'Number' as const } : f)))), 'breaking', 'narrowing');
  assert.equal(cls(base([...v1.fields, F('x', 'Text', { required: true })])), 'breaking', 'required without default');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-mode' ? { ...f, choices: ['a'] } : f)))), 'breaking', 'choice removed');
  assert.equal(cls(base(v1.fields.map((f) => (f.id === 'fld-mode' ? { ...f, choices: ['a', 'b', 'c'] } : f)))), 'compatible');
});

test('DAT-018: breaking change makes a new major version and deprecates, never deletes', () => {
  const v1 = base([F('name'), F('nodes', 'Number')]);
  const { definition, diff } = applySchema(v1, base([F('name')]));
  assert.equal(diff.class, 'breaking');
  assert.deepEqual(definition.version, { major: 2, minor: 0 });
  const kept = definition.fields.find((f) => f.id === 'fld-nodes');
  assert.ok(kept?.deprecated, 'history of the removed field stays readable');
  const minor = applySchema(v1, base([...v1.fields, F('region')]));
  assert.deepEqual(minor.definition.version, { major: 1, minor: 1 });
});

test('DAT-019/020: impact preview lists dependents and approvals; dual read is capped by retention (DAT-018)', () => {
  const v1 = base([F('name'), F('nodes', 'Number')], { retentionDays: 14 });
  const v2 = base([F('name')], { retentionDays: 14 });
  const p = impactPreview(v1, v2, [
    { kind: 'dashboard', id: 'd1', fieldIds: ['fld-nodes'] },
    { kind: 'agent', id: 'ag1', fieldIds: ['fld-name'] },
    { kind: 'approval', id: 'ap1', fieldIds: ['fld-nodes'] },
  ]);
  assert.deepEqual(p.affected.map((a) => a.id), ['d1', 'ap1']);
  assert.deepEqual(p.invalidatesApprovals, ['ap1']);
  assert.equal(p.dualReadDays, 14);
  assert.equal(impactPreview(base([F('name')], { retentionDays: 90 }), base([F('name')]), []).dualReadDays, 30);
});

test('DAT-015: unsafe frequencies are refused with a reason; near budget warns', () => {
  const tooFast = checkFrequency('cache', 'Every minute', 1000);
  assert.ok(!tooFast.ok && /fastest safe interval is every 5 minutes/.test(tooFast.message));
  const big = checkFrequency('cache', 'Every 30 minutes', 100_000);
  assert.ok(!big.ok && /2000 calls an hour/.test(big.message));
  const warn = checkFrequency('cache', 'Every 5 minutes', 10_000);
  assert.ok(warn.ok && /safe calls an hour/.test(warn.message));
  assert.ok(checkFrequency('cache', 'Hourly', 1000).ok);
  assert.ok(checkFrequency('k8s', 'Event-driven where the source supports it', 1_000_000).ok);
  assert.ok(!checkFrequency('storage', 'Every 15 minutes', 100).ok, 'storage listing is slow and billed');
});

test('DAT-025: levels, immediate back-off and held speed-up (no oscillation)', () => {
  assert.equal(levelFor(49), 0); assert.equal(levelFor(50), 1); assert.equal(levelFor(80), 1); assert.equal(levelFor(81), 2);
  assert.equal(pressureOf({ budgetUsedPct: 30, collectorCpuPct: 85 }), 85);
  const t0 = 0, hold = 10 * 60_000;
  let s = nextState({ level: 0, changedAt: t0 }, { budgetUsedPct: 85 }, t0 + 1000);
  assert.equal(s.level, 2, 'backs off at once');
  s = nextState(s, { budgetUsedPct: 40 }, t0 + 2000);
  assert.equal(s.level, 2, 'does not speed up straight away');
  s = nextState(s, { budgetUsedPct: 40 }, t0 + 2000 + hold);
  assert.equal(s.level, 0, 'speeds up after calm for the hold time');
  const flap = nextState({ level: 1, changedAt: 0 }, { budgetUsedPct: 45 }, hold + 1);
  assert.equal(flap.level, 1, '45% is not 10 points under the 50% boundary');
});

test('DAT-024/025/027: plans per mode', () => {
  const cache = { family: 'cache', frequency: 'Every 15 minutes', mode: 'balanced' as const };
  assert.equal(plan(cache, 0, 20).pollIntervalMinutes, 15);
  assert.equal(plan(cache, 1, 60).pollIntervalMinutes, 30);
  const hot = plan(cache, 2, 90);
  assert.equal(hot.pollIntervalMinutes, 60); assert.ok(hot.deferFullReconciliation);
  const k8s = plan({ family: 'k8s', frequency: 'Event-driven where the source supports it', mode: 'balanced' }, 2, 90);
  assert.equal(k8s.eventBatchSeconds, 300); assert.equal(k8s.pollIntervalMinutes, 60);
  const sched = plan({ ...cache, mode: 'scheduled' }, 2, 99);
  assert.equal(sched.pollIntervalMinutes, 15, 'scheduled never adapts');
  const rtNoEvents = plan({ ...cache, mode: 'realtime' }, 0, 10);
  assert.equal(rtNoEvents.pollIntervalMinutes, 5, 'no event feed falls back to fastest safe polling');
});

test('DAT-026: shed low-criticality and slow-changing first; time-critical last', () => {
  const order = shedOrder([
    { id: 'incidents', criticality: 'Critical', changesPerDay: 500, timeCritical: true },
    { id: 'prod-db', criticality: 'Critical', changesPerDay: 2, timeCritical: false },
    { id: 'sandbox', criticality: 'Low', changesPerDay: 1, timeCritical: false },
    { id: 'staging', criticality: 'Low', changesPerDay: 40, timeCritical: false },
  ]);
  assert.deepEqual(order, ['sandbox', 'staging', 'prod-db', 'incidents']);
});

test('validateDefinition: name, uniqueness, identity key, retry, frequency, describes', () => {
  const ok = base([F('name'), F('nodes', 'Number')]);
  assert.deepEqual(validateDefinition(ok, []), []);
  assert.ok(validateDefinition({ ...ok, name: ' ' }, []).some((p) => p.field === 'name'));
  assert.ok(validateDefinition(ok, [{ ...ok, id: 'other' }]).some((p) => /already exists/.test(p.message)));
  assert.equal(validateDefinition(ok, [{ ...ok, id: 'other', tenantId: 't2' }]).length, 0, 'names are unique per tenant');
  assert.ok(validateDefinition({ ...ok, identityKey: ['fld-zzz'] }, []).some((p) => p.field === 'identityKey'));
  assert.ok(validateDefinition({ ...ok, retry: { attempts: 0, waitMinutes: 5 } }, []).length > 0);
  assert.ok(validateDefinition({ ...ok, schedule: { ...ok.schedule, frequency: 'Every minute' } }, []).some((p) => p.field === 'schedule'));
  assert.ok(validateDefinition({ ...ok, kind: 'data', family: 'logs' }, []).some((p) => p.field === 'describes'));
});
