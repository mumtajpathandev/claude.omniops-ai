import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer } from '@omniops/notify';
import { writeXlsx, parseFieldLines } from '@omniops/catalog';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

const t0 = Date.parse('2026-12-07T10:00:00Z');
const box = new OutboxMailer();
const { router, db } = testDb();
const app = createApp({ router, directory: devDirectory(), clock: { now: () => t0 }, sleep: async () => {}, connectorFor: () => new SimConnector(), mailer: box });
let base = '';
before(async () => { await new Promise<void>((r) => app.server.listen(0, () => r())); const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; });
after(async () => { await app.idle(); app.server.close(); await db.close(); });
async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}
const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };

let typeId = '';
test('field editor accepts (managed, required, sensitive) flags and refuses unknown ones', () => {
  const ok = parseFieldLines('Name: Text\nOwner: Text (managed, required)\nNotes: Text (sensitive, managed)');
  assert.ok(ok.ok && ok.fields[1]!.managed && ok.fields[1]!.required && ok.fields[2]!.sensitive);
  assert.equal(parseFieldLines('Owner: Text (shiny)').ok, false);
});

test('setup: an L5 defines a type with managed fields', async () => {
  const r = await call('elena', 'POST', '/v1/types', { name: 'Redis', family: 'cache', source: 'AWS', scope: 'tag: engine=redis', frequency: 'Every 15 minutes', expectedCount: 500, fieldLines: 'Name: Text\nOwner: Text (managed)\nCost: Money (managed)\nNotes: Text (managed, sensitive)' });
  assert.equal(r.status, 201, JSON.stringify(r.body)); typeId = r.body.id;
});

const csv = 'Name,Owner,Cost\nredis-a,ana,10\nredis-b,bo,20\n';
const up = (who: string, body: unknown) => call(who, 'POST', `/v1/types/${typeId}/uploads`, body);

test('template and preview: only managed columns; nothing is written by a preview', async () => {
  const tpl = await call('dara', 'GET', `/v1/types/${typeId}/bulk-template`);
  assert.equal(tpl.body.csv, 'Name,Owner,Cost,Notes\n');
  assert.ok(tpl.body.xlsxBase64.length > 100);
  assert.equal((await call('chen', 'GET', `/v1/types/${typeId}/bulk-template`)).status, 403);
  const pv = await call('dara', 'POST', `/v1/types/${typeId}/upload-preview`, { fileName: 'a.csv', csv });
  assert.equal(pv.body.plan.counts.create, 2);
  assert.equal(pv.body.rejectedCsv, '');
  const bad = await call('dara', 'POST', `/v1/types/${typeId}/upload-preview`, { fileName: 'a.csv', csv: 'Name,Cost\nx,abc\n' });
  assert.match(bad.body.rejectedCsv, /Reason/);
  assert.equal((await call('dara', 'GET', '/v1/uploads')).body.length, 0, 'a preview is not a run');
  assert.equal((await call('dara', 'POST', `/v1/types/${typeId}/upload-preview`, {})).body.error.code, 'NO_FILE');
  assert.equal((await call('dara', 'POST', `/v1/types/${typeId}/upload-preview`, { fileName: 'x.xlsx', csv: 'not a zip' })).body.error.code, 'UNREADABLE_FILE');
});

let id = '';
test('submit: refused files still leave evidence; a good file waits for approval', async () => {
  assert.equal((await up('chen', { fileName: 'a.csv', csv })).status, 403);
  assert.equal((await up('dara', { fileName: 'h.csv', csv: 'Name,Mystery\nx,1\n' })).body.error.code, 'FILE_REFUSED');
  assert.equal((await up('dara', { fileName: 'r.csv', csv: 'Name,Cost\nx,abc\n' })).body.error.code, 'ROWS_REJECTED');
  assert.equal((await up('dara', { fileName: 'n.csv', csv: 'Name\n' })).body.error.code, 'NOTHING_TO_CHANGE');
  const refused = (await call('dara', 'GET', '/v1/uploads')).body;
  assert.deepEqual(refused.map((u: any) => u.status), ['refused', 'refused', 'refused']);
  assert.match(refused[0].log.at(-1).message, /./);
  const ok = await up('dara', { fileName: 'assets.csv', csv });
  assert.equal(ok.status, 200); assert.equal(ok.body.status, 'pending'); id = ok.body.id;
  assert.equal(ok.body.fileBase64, undefined, 'the list view does not carry the file');
  assert.deepEqual(ok.body.log.map((l: any) => l.step), ['received', 'options', 'validated', 'submitted']);
});

test('approval: not the submitter, only L5 or tenant administrator; rejection needs a reason; nothing is written until approval', async () => {
  assert.equal((await call('dara', 'POST', `/v1/uploads/${id}/approve`, {})).body.error.code, 'SELF_APPROVAL');
  assert.equal((await call('chen', 'POST', `/v1/uploads/${id}/approve`, {})).status, 403);
  assert.equal((await call('zoe', 'POST', `/v1/uploads/${id}/approve`, {})).status, 404, 'another tenant cannot see it');
  assert.equal((await call('elena', 'POST', `/v1/uploads/nope/approve`, {})).status, 404);
  assert.equal((await db.listManaged('acme', typeId)).length, 0);
  assert.equal((await call('elena', 'POST', `/v1/uploads/${id}/reject`, {})).body.error.code, 'REASON_REQUIRED');
  assert.equal((await call('elena', 'POST', `/v1/uploads/${id}/frobnicate`, {})).status, 404);
});

test('approval writes the values, logs every step, emails the right people, and the evidence is complete', async () => {
  box.sent.length = 0;
  const ok = await call('elena', 'POST', `/v1/uploads/${id}/approve`, { reason: 'checked against CMDB' });
  assert.equal(ok.body.status, 'approved');
  assert.deepEqual(await db.getManaged('acme', typeId, 'redis-a'), { 'fld-owner': 'ana', 'fld-cost': '10' });
  assert.equal((await call('elena', 'POST', `/v1/uploads/${id}/approve`, {})).body.error.code, 'NOT_PENDING');
  await app.idle();
  assert.ok(box.sent.some((m) => m.to === 'dara@acme.example' && /Decision recorded/.test(m.subject)), 'the submitter hears the decision');
  assert.ok(box.sent.some((m) => m.to === 'chen@acme.example' && /Asset changed/.test(m.subject)), 'L3+ hear the change');
  const ev = await call('omar', 'GET', `/v1/uploads/${id}/evidence`);
  assert.equal(ev.status, 200, 'an auditor can read evidence');
  assert.equal(atob(ev.body.fileBase64), csv, 'the original file is kept exactly');
  assert.equal(ev.body.fileHash.length, 64);
  assert.deepEqual(ev.body.log.map((l: any) => l.step), ['received', 'options', 'validated', 'submitted', 'approved', 'applied']);
  assert.deepEqual(ev.body.audit.map((e: any) => e.action).sort(), ['upload.apply', 'upload.approve', 'upload.submit']);
  assert.equal((await call('chen', 'GET', `/v1/uploads/${id}/evidence`)).status, 403);
  assert.equal((await call('aisha', 'GET', `/v1/uploads/${id}`)).status, 403, 'a viewer cannot read row values');
  const seen = (await call('aisha', 'GET', '/v1/uploads')).body[0];
  assert.equal(seen.plan, undefined); assert.equal(seen.log, undefined); assert.equal(typeof seen.counts.create, 'number');
});

test('the same file again changes nothing; a second file updates; xlsx works', async () => {
  assert.equal((await up('dara', { fileName: 'assets.csv', csv })).body.error.code, 'NOTHING_TO_CHANGE');
  const x = writeXlsx([['Name', 'Owner'], ['redis-a', 'cy'], ['redis-c', 'di']]);
  const r = await up('farid', { fileName: 'more.xlsx', contentBase64: b64(x), allowCreate: true });
  assert.equal(r.body.plan.counts.update, 1); assert.equal(r.body.plan.counts.create, 1);
  assert.equal((await call('dara', 'POST', `/v1/uploads/${r.body.id}/approve`, {})).status, 200, 'a tenant administrator who did not submit may approve');
  assert.equal((await db.getManaged('acme', typeId, 'redis-a'))!['fld-owner'], 'cy');
});

test('undo restores untouched assets and skips ones that changed again; rejection records the reason', async () => {
  const third = await up('dara', { fileName: 'c.csv', csv: 'Name,Cost\nredis-b,99\nredis-c,5\n' });
  await call('elena', 'POST', `/v1/uploads/${third.body.id}/approve`, {});
  await db.putManaged('acme', typeId, 'redis-c', { 'fld-owner': 'di', 'fld-cost': '7' }); // someone changed it again
  assert.equal((await call('chen', 'POST', `/v1/uploads/${third.body.id}/undo`, {})).status, 403);
  const u = await call('elena', 'POST', `/v1/uploads/${third.body.id}/undo`, {});
  assert.equal(u.body.status, 'undone'); assert.deepEqual(u.body.skipped, ['redis-c']);
  assert.equal((await db.getManaged('acme', typeId, 'redis-b'))!['fld-cost'], '20');
  assert.equal((await call('elena', 'POST', `/v1/uploads/${third.body.id}/undo`, {})).body.error.code, 'NOT_APPLIED');
  const created = await up('dara', { fileName: 'd.csv', csv: 'Name,Owner\nredis-z,zed\n' });
  await call('elena', 'POST', `/v1/uploads/${created.body.id}/approve`, {});
  await call('elena', 'POST', `/v1/uploads/${created.body.id}/undo`, { reason: 'wrong file' });
  assert.equal(await db.getManaged('acme', typeId, 'redis-z'), null, 'an asset the upload created is removed again');
  const rej = await up('dara', { fileName: 'e.csv', csv: 'Name,Owner\nredis-y,why\n' });
  const r2 = await call('elena', 'POST', `/v1/uploads/${rej.body.id}/reject`, { reason: 'not in the CMDB' });
  assert.equal(r2.body.reason, 'not in the CMDB');
  assert.equal(await db.getManaged('acme', typeId, 'redis-y'), null);
});

test('the preview is rebuilt when assets change before approval; sensitive fields need L5', async () => {
  const p = await up('dara', { fileName: 'f.csv', csv: 'Name,Owner\nredis-q,qa\n' });
  await db.putManaged('acme', typeId, 'redis-q', { 'fld-owner': 'someone else' }); // appears after submission
  const r = await call('elena', 'POST', `/v1/uploads/${p.body.id}/approve`, {});
  assert.equal(r.status, 409); assert.equal(r.body.error.code, 'PREVIEW_CHANGED');
  const detail = await call('elena', 'GET', `/v1/uploads/${p.body.id}`);
  assert.equal(detail.body.plan.rows[0].action, 'update'); assert.equal(detail.body.status, 'pending');
  assert.equal((await call('elena', 'POST', `/v1/uploads/${p.body.id}/approve`, {})).body.status, 'approved');
  assert.equal((await up('dara', { fileName: 's.csv', csv: 'Name,Notes\nredis-s,hi\n' })).body.error.code, 'ROWS_REJECTED', 'L4 cannot set a sensitive field');
  assert.equal((await up('farid', { fileName: 's.csv', csv: 'Name,Notes\nredis-s,hi\n' })).status, 200, 'L5 can');
});

test('a request over 15 MB is refused before it is read into the app', async () => {
  const res = await fetch(base + `/v1/types/${typeId}/upload-preview`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-principal': 'dara' }, body: JSON.stringify({ fileName: 'big.csv', csv: 'x'.repeat(15_000_100) }) });
  assert.equal(res.status, 413); assert.equal((await res.json()).error.code, 'TOO_LARGE');
});
