import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readXlsx, writeXlsx, planBulk, type TypeDefinition } from '../src/index.ts';

test('a written workbook reads back unchanged, including quotes, accents and blank cells', () => {
  const table = [['Name', 'Owner', 'Notes'], ['a&b <1>', 'Zoë "Z"', ''], ['x', '', 'line one']];
  // trailing blank cells are not kept; readers treat a missing cell as blank
  assert.deepEqual(readXlsx(writeXlsx(table)), [['Name', 'Owner', 'Notes'], ['a&b <1>', 'Zoë "Z"'], ['x', '', 'line one']]);
});

test('many columns use two-letter references', () => {
  const row = Array.from({ length: 30 }, (_, i) => `c${i}`);
  assert.deepEqual(readXlsx(writeXlsx([row, row.map((_, i) => String(i))]))[1], row.map((_, i) => String(i)));
});

test('bad files give plain messages', () => {
  assert.throws(() => readXlsx(new TextEncoder().encode('Name,Owner\na,b\n')), /not an Excel/);
  const good = writeXlsx([['a']]);
  const bad = good.slice(); // break the first central directory signature
  const v = new DataView(bad.buffer); v.setUint32(v.getUint32(bad.length - 6, true), 0, true);
  assert.throws(() => readXlsx(bad), /damaged/);
});

import { deflateRawSync } from 'node:zlib';
test('excel-style content: shared strings, rich text, booleans, numbers, inline strings, serial dates, compressed parts', () => {
  const enc = new TextEncoder();
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>'
    + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>46022</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" t="inlineStr"><is><t>q &amp; a &#65;&#x42;</t></is></c><c r="E2"/></row><row r="3"/></sheetData></worksheet>';
  const sst = '<sst><si><t>Name</t></si><si><r><t>Own</t></r><r><t>er</t></r></si><si><t>web-1</t></si></sst>';
  // hand-built zip with deflate (method 8)
  const parts: number[][] = []; const cd: number[][] = []; let off = 0;
  const u16 = (n: number) => [n & 255, n >>> 8 & 255]; const u32 = (n: number) => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
  for (const [name, content] of [['xl/sharedStrings.xml', sst], ['xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>'], ['xl/worksheets/sheet1.xml', sheet]] as [string, string][]) {
    const raw = enc.encode(content); const z = deflateRawSync(raw); const nb = enc.encode(name);
    const h = [...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0), ...u32(0), ...u32(z.length), ...u32(raw.length), ...u16(nb.length), ...u16(0)];
    parts.push([0x50, 0x4b, 3, 4, ...h, ...nb, ...z]);
    cd.push([0x50, 0x4b, 1, 2, ...u16(20), ...h, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off), ...nb]);
    off += 30 + nb.length + z.length;
  }
  const cds = cd.flat();
  const zip = Uint8Array.from([...parts.flat(), ...cds, 0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(3), ...u16(3), ...u32(cds.length), ...u32(off), 0, 0]);
  assert.deepEqual(readXlsx(zip), [['Name', '', 'Owner'], ['web-1', '46022', 'yes', 'q & a AB']]);
});

test('an Excel date number in a Time column becomes the date it shows', () => {
  const def: TypeDefinition = {
    id: 't', tenantId: 'acme', kind: 'asset', family: 'custom', name: 'Redis', version: { major: 1, minor: 0 },
    fields: [{ id: 'n', name: 'Name', type: 'Text' }, { id: 'r', name: 'Review date', type: 'Time', managed: true }],
    identityKey: ['n'], source: 's', scope: '', schedule: { frequency: 'Hourly', mode: 'balanced', expectedCount: 1, fullReconciliation: 'Weekly' },
    retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: '', owner: 'x',
  };
  const plan = planBulk(def, [], [['Name', 'Review date'], ['a', '46022']]);
  assert.equal(plan.rows[0]!.changes[0]!.after, '2025-12-31');
});
