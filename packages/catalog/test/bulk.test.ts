import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, templateCsv, planBulk, rejectedCsv, MAX_ROWS, type TypeDefinition, type FieldDef } from '../src/index.ts';

const f = (id: string, name: string, type: FieldDef['type'], extra: Partial<FieldDef> = {}): FieldDef => ({ id, name, type, ...extra });
const def: TypeDefinition = {
  id: 'ty-1', tenantId: 'acme', kind: 'asset', family: 'cache', name: 'Redis', version: { major: 1, minor: 0 },
  fields: [
    f('f-name', 'Name', 'Text'), f('f-ver', 'Version', 'Text'),
    f('f-owner', 'Owner', 'Text', { managed: true, required: true }),
    f('f-env', 'Environment', 'Choice', { managed: true, choices: ['Prod', 'Test'] }),
    f('f-cost', 'Monthly cost', 'Money', { managed: true }),
    f('f-live', 'Customer facing', 'Yes or no', { managed: true }),
    f('f-review', 'Review date', 'Time', { managed: true }),
    f('f-secret', 'Notes', 'Text', { managed: true, sensitive: true }),
    f('f-old', 'Legacy', 'Text', { managed: true, deprecated: true }),
  ],
  identityKey: ['f-name'], source: 'AWS', scope: '', schedule: { frequency: 'Hourly', mode: 'balanced', expectedCount: 5, fullReconciliation: 'Weekly' },
  retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: 'all', owner: 'elena',
};
const existing = [{ key: 'redis-a', managed: { 'f-owner': 'ben', 'f-env': 'Test' } }];

test('csv: quotes, doubled quotes, CRLF, byte-order mark, blank lines and a final line without newline', () => {
  const t = parseCsv('﻿Name,Notes\r\n"a, b","say ""hi"""\r\n\r\nx,y');
  assert.deepEqual(t, [['Name', 'Notes'], ['a, b', 'say "hi"'], ['x', 'y']]);
  assert.deepEqual(parseCsv('a,b\n1,2\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a\r1\r\n'), [['a'], ['1']]);
  assert.deepEqual(parseCsv(''), []);
});

test('template: identity first, then managed fields only; names with commas are quoted', () => {
  assert.equal(templateCsv(def), 'Name,Owner,Environment,Monthly cost,Customer facing,Review date,Notes\n');
  const odd = { ...def, fields: [f('f-name', 'Name, full', 'Text'), f('f-o', 'Owner', 'Text', { managed: true })] };
  assert.equal(templateCsv(odd), '"Name, full",Owner\n');
});

test('header problems refuse the whole file, each with a reason', () => {
  assert.match(planBulk(def, [], []).headerErrors[0]!, /empty/);
  const p = planBulk(def, [], [['Name', 'Version', 'Bogus', 'Owner', 'Owner', 'Legacy']]);
  const all = p.headerErrors.join('\n');
  assert.match(all, /“Version” comes from the source/); assert.match(all, /“Bogus” is not a field/);
  assert.match(all, /appears twice/); assert.match(all, /deprecated/);
  assert.equal(p.canApply, false);
  assert.match(planBulk(def, [], [['Owner']]).headerErrors[0]!, /identity column “Name” is missing/);
  const big = [['Name'], ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => [`r${i}`])];
  assert.match(planBulk(def, [], big).headerErrors[0]!, /limit is 10000/);
  assert.equal(planBulk(def, [], [['name', 'owner'], ['x', 'ann']]).counts.create, 1, 'column names are not case sensitive');
});

test('rows: create, update, unchanged; row numbers match Excel; blank leaves unchanged; [clear] empties', () => {
  const t = [['Name', 'Owner', 'Environment', 'Monthly cost', 'Customer facing', 'Review date'],
    ['new-1', 'ann', 'prod', '12.50', 'TRUE', '2026-12-31'],
    ['redis-a', 'chen', '', '', '', ''],
    ['redis-a2', 'zed', '', '', '', ''],
  ];
  const p = planBulk(def, existing, t);
  assert.deepEqual(p.rows.map((r) => [r.row, r.action]), [[2, 'create'], [3, 'update'], [4, 'create']]);
  assert.deepEqual(p.rows[0]!.changes.map((c) => [c.field, c.after]), [['Owner', 'ann'], ['Environment', 'Prod'], ['Monthly cost', '12.5'], ['Customer facing', 'yes'], ['Review date', '2026-12-31']]);
  assert.deepEqual(p.rows[1]!.changes, [{ field: 'Owner', before: 'ben', after: 'chen' }]);

  const same = planBulk(def, existing, [['Name', 'Owner', 'Environment'], ['redis-a', 'ben', 'TEST']]);
  assert.equal(same.rows[0]!.action, 'unchanged'); assert.equal(same.counts.unchanged, 1);

  const clr = planBulk(def, existing, [['Name', 'Environment', 'Monthly cost'], ['redis-a', '[clear]', '[clear]']]);
  assert.deepEqual(clr.rows[0]!.changes, [{ field: 'Environment', before: 'Test', after: '' }], 'clearing an already-empty field changes nothing');
});

test('rows: every kind of bad value is rejected with its column and a plain reason', () => {
  const t = [['Name', 'Owner', 'Environment', 'Monthly cost', 'Customer facing', 'Review date', 'Notes'],
    ['', 'a', '', '', '', '', ''],
    ['dup', 'a', '', '', '', '', ''],
    ['dup', 'a', '', '', '', '', ''],
    ['bad', '', 'Dev', 'lots', 'maybe', 'someday', 'x'],
    ['no', 'a', '', '', 'no', '', ''],
    ['redis-a', '[clear]', '', '', '', '', ''],
  ];
  const p = planBulk(def, existing, t);
  const msg = (i: number) => p.rows[i]!.errors.map((e) => `${e.column}: ${e.message}`).join(' | ');
  assert.match(msg(0), /Name: The identity value is empty/);
  assert.equal(p.rows[1]!.action, 'create');
  assert.match(msg(2), /appears more than once/);
  const bad = msg(3);
  for (const part of ['Owner: A value is required', 'not one of: Prod, Test', 'not a number', 'must be yes or no', 'not a date', 'Only an L5 user']) assert.match(bad, new RegExp(part));
  assert.equal(p.rows[4]!.action, 'create');
  assert.match(msg(5), /required field cannot be cleared/);
  assert.equal(p.counts.rejected, 4);
  assert.equal(p.canApply, false, 'stop-on-error is the default');
  assert.equal(planBulk(def, existing, t, { mode: 'apply-valid' }).canApply, true);
  assert.deepEqual(p.rows[3]!.changes, [], 'a rejected row proposes no changes');
});

test('sensitive fields need permission; creation can be turned off; Choice and Yes or no fall back to empty choices', () => {
  const t = [['Name', 'Owner', 'Notes'], ['redis-a', 'ben', 'secret'], ['fresh', 'ann', '']];
  const ok = planBulk(def, existing, t, { canEditSensitive: true });
  assert.equal(ok.rows[0]!.action, 'update');
  const noCreate = planBulk(def, existing, t, { canEditSensitive: true, allowCreate: false });
  assert.match(noCreate.rows[1]!.errors[0]!.message, /creation is turned off/);
  const bare = { ...def, fields: [f('f-name', 'Name', 'Text'), f('f-c', 'Tier', 'Choice', { managed: true })] };
  assert.match(planBulk(bare, [], [['Name', 'Tier'], ['a', 'x']]).rows[0]!.errors[0]!.message, /not one of: \./);
  assert.equal(planBulk(bare, [], [['Name', 'Tier'], ['a']]).rows[0]!.action, 'create', 'a short row is treated as blank cells');
});

test('reject file: only rejected rows, original columns plus a reason', () => {
  const t = [['Name', 'Owner'], ['ok', 'ann'], ['', 'bob, jr']];
  const csv = rejectedCsv(planBulk(def, [], t), t);
  assert.equal(csv, 'Name,Owner,Reason\n,"bob, jr",Name: The identity value is empty.\n');
});
