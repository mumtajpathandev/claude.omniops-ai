import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFrequency, diffSchema, guidanceFor, minutesLabel, nextState, plan, validateDefinition, type FieldDef, type TypeDefinition } from '../src/index.ts';

const F = (name: string, extra: Partial<FieldDef> = {}): FieldDef => ({ id: `fld-${name}`, name, type: 'Text', ...extra });
const def = (over: Partial<TypeDefinition> = {}): TypeDefinition => ({
  id: 'ty', tenantId: 't', kind: 'asset', family: 'cache', name: 'X', version: { major: 1, minor: 0 }, fields: [F('a')], identityKey: ['fld-a'],
  source: 'AWS', scope: '', schedule: { frequency: 'Hourly', mode: 'balanced', expectedCount: 10, fullReconciliation: 'Weekly' },
  retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 30, audience: 'all', owner: 'o', ...over,
});
const msgs = (d: TypeDefinition) => validateDefinition(d, []).map((p) => p.message).join(' | ');

test('validateDefinition reports every kind of problem', () => {
  assert.match(msgs(def({ fields: [], identityKey: [] })), /at least one field/);
  assert.match(msgs(def({ fields: [F('a'), F('a')] })), /Duplicate field id fld-a/);
  assert.match(msgs(def({ fields: [{ id: 'fld-a', name: 'a', type: 'Blob' as never }] })), /Unknown field type Blob/);
  assert.match(msgs(def({ fields: [F('a', { required: true })] })), /needs a default/);
  assert.equal(msgs(def({ fields: [F('a', { required: true, default: 'x' })] })), '');
  assert.match(msgs(def({ source: '  ' })), /Choose a source/);
  assert.match(msgs(def({ retry: { attempts: 3, waitMinutes: 0 } })), /Wait at least one minute/);
  assert.match(msgs(def({ retry: { attempts: 11, waitMinutes: 5 } })), /Attempts must be 1 to 10/);
  assert.match(msgs(def({ retentionDays: 0 })), /at least one day/);
  assert.equal(msgs(def({ kind: 'data', family: 'logs', describes: 'none' })), '');
});

test('frequency: unknown label, unknown family, wording', () => {
  const r = checkFrequency('cache', 'Whenever', 10);
  assert.ok(!r.ok && /Unknown frequency/.test(r.message));
  assert.equal(guidanceFor('nope').recommended, 'Hourly');
  assert.equal(minutesLabel(1), '1 minute');
  assert.equal(minutesLabel(5), '5 minutes');
});

test('freshness: every branch of the plan and the state machine', () => {
  const hold = 10 * 60_000;
  assert.equal(nextState({ level: 1, changedAt: 0 }, { budgetUsedPct: 60 }, 1).level, 1, 'same level keeps state');
  assert.equal(nextState({ level: 1, changedAt: 0 }, { budgetUsedPct: 20 }, hold).level, 0, 'calm long enough');
  assert.equal(nextState({ level: 2, changedAt: 0 }, { budgetUsedPct: 60 }, hold).level, 1, 'level 2 boundary is 80, so 60 is calm');
  assert.equal(nextState({ level: 2, changedAt: 0 }, { budgetUsedPct: 75 }, hold).level, 2, '75 is not 10 under 80');
  assert.equal(nextState({ level: 1, changedAt: 0 }, { budgetUsedPct: 20 }, 1000).level, 1, 'not held long enough');
  const cache = { family: 'cache', mode: 'balanced' as const };
  assert.equal(plan({ ...cache, frequency: 'weird' }, 0, 10).pollIntervalMinutes, 60, 'unknown frequency defaults to hourly');
  assert.equal(plan({ ...cache, frequency: 'Event-driven where the source supports it', mode: 'scheduled' }, 0, 10).pollIntervalMinutes, 15);
  assert.equal(plan({ ...cache, frequency: 'Event-driven where the source supports it' }, 0, 10).pollIntervalMinutes, 15, 'no events: 3 x fastest safe');
  const k8sReal = plan({ family: 'k8s', frequency: 'Hourly', mode: 'realtime' }, 1, 60);
  assert.equal(k8sReal.pollIntervalMinutes, 60); assert.equal(k8sReal.eventBatchSeconds, 60);
  assert.match(plan({ family: 'k8s', frequency: 'Hourly', mode: 'realtime' }, 2, 90).reason, /slowed and combined/);
  const lowEvents = plan({ family: 'k8s', frequency: 'Hourly', mode: 'realtime' }, 0, 10);
  assert.equal(lowEvents.eventBatchSeconds, null);
});

test('schema: an identity key change needs review', () => {
  const a = def({ fields: [F('a'), F('b')], identityKey: ['fld-a'] });
  const b = def({ fields: [F('a'), F('b')], identityKey: ['fld-b'] });
  const d = diffSchema(a, b);
  assert.equal(d.class, 'needs-review');
  assert.ok(d.changes.some((c) => c.kind === 'identity-key'));
  assert.equal(diffSchema(a, a).changes.length, 0);
});
