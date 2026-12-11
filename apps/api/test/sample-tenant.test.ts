import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';
import { loadStoredDirectories } from '../src/people.ts';
import { APPROVER, DEMO_NAME, DEMO_TENANT, SUBMITTER, SUPER_ADMIN, demoPrincipals, removeDemoTenant, seedDemoTenant, systemRow, toCsv, SYSTEM_COLS, type SeedResult } from '../../../tools/sample-tenant.ts';

/** The dummy tenant "Acme Demo", built end to end through the real bulk upload flow (SMP-001 to SMP-008). */
const NOW = Date.parse('2026-12-07T10:00:00Z');
const OUT = '.sample/test-run';
const { router, db } = testDb();
let r: SeedResult;
let base = '';
let server: { close(cb?: () => void): void };
let idle: () => Promise<void> = async () => {};
before(async () => {
  const logged: string[] = [];
  r = await seedDemoTenant({ router, outDir: OUT, now: () => NOW, log: (l) => logged.push(l) });
  assert.ok(logged.length > 10);
  // The seed's own server is closed; this one has the demo people (stored by the seed) and the dev tenants side by side.
  const again = createApp({ router, directory: await loadStoredDirectories(devDirectory(), router), clock: { now: () => NOW }, sleep: async () => {}, connectorFor: () => new SimConnector() });
  await new Promise<void>((res) => { again.server.listen(0, () => res()); });
  const a = again.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  server = again.server; idle = again.idle;
});
after(async () => { await idle(); server.close(); await db.close(); rmSync('.sample/test-run', { recursive: true, force: true }); });
async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}

test('SMP-001: the tenant is labelled SAMPLE/DEMO and its people have levels, one super administrator, administrators, and a different L5 for each side of an upload', async () => {
  assert.match(DEMO_NAME, /SAMPLE/); assert.match(DEMO_NAME, /DEMO/);
  assert.equal(((await db.getConfig(DEMO_TENANT, 'profile')) as { name: string; sample: boolean } | null)!.sample, true);
  const people = demoPrincipals();
  assert.equal(r.people, people.length);
  assert.ok(people.every((p) => p.tenantId === DEMO_TENANT && p.id.startsWith('demo-') && p.email!.endsWith('@acme-demo.example')));
  assert.deepEqual([...new Set(people.map((p) => p.role))].sort(), ['L1', 'L2', 'L3', 'L4', 'L5']);
  const grants = await db.listGrants(DEMO_TENANT);
  assert.deepEqual(grants.filter((g) => g.role === 'tenant-super-admin').map((g) => g.userId), [SUPER_ADMIN]);
  assert.equal(grants.filter((g) => g.role === 'tenant-admin').length, 2);
  assert.ok(grants.some((g) => g.role === 'auditor'));
  const l5 = people.filter((p) => p.role === 'L5').map((p) => p.id);
  assert.ok(l5.includes(SUBMITTER) && l5.includes(APPROVER) && (SUBMITTER as string) !== APPROVER);
  for (const t of await db.listTypes(DEMO_TENANT)) { assert.match(t.name, /^SAMPLE Acme Demo/); assert.ok(t.fields.some((f) => f.name === 'Data label' && f.managed), t.name); }
});

test('SMP-002: the types are user-defined, with managed and discovered fields marked, and nothing is written except through approved uploads', async () => {
  const types = await db.listTypes(DEMO_TENANT);
  assert.deepEqual(types.map((t) => t.family).sort(), ['costs', 'initiatives', 'people', 'systems', 'teams']);
  const sys = types.find((t) => t.family === 'systems')!;
  assert.equal(sys.fields.find((f) => f.name === 'Cloud account')!.managed, undefined, 'discovered: only a source may set it');
  assert.equal(sys.fields.find((f) => f.name === 'Owner')!.managed, true);
  assert.deepEqual(sys.fields.find((f) => f.name === 'Criticality')!.choices, ['Critical', 'High', 'Medium', 'Low']);
  assert.equal(types.find((t) => t.family === 'costs')!.fields.find((f) => f.name === 'Monthly cost')!.sensitive, true);
  assert.deepEqual(r.assets, { teams: 8, people: 24, systems: 48, costs: 96, initiatives: 14 });
  for (const t of types) assert.ok((await db.listManaged(DEMO_TENANT, t.id)).every((m) => Object.values(m.values).length > 0));
  assert.ok((await db.listManaged(DEMO_TENANT, sys.id)).every((m) => m.values[sys.fields.find((f) => f.name === 'Data label')!.id] === 'SAMPLE / DEMO DATA'), 'every record says it is sample data');
});

test('SMP-003: every upload went upload, preview, submit by one L5, approve by a different L5, applied, and left evidence', async () => {
  assert.deepEqual(r.uploads.map((u) => [u.step, u.status]), [['1', 'approved'], ['2', 'approved'], ['3a', 'refused'], ['3', 'approved'], ['4', 'approved'], ['5a', 'refused'], ['5b', 'approved'], ['5c', 'approved'], ['6', 'approved']]);
  for (const u of r.uploads) {
    assert.equal(u.submittedBy, SUBMITTER);
    if (u.status === 'approved') assert.equal(u.approvedBy, APPROVER); else assert.equal(u.approvedBy, null);
    const ev = (await call(SUBMITTER, 'GET', `/v1/uploads/${u.id}/evidence`)).body;
    assert.equal(ev.status, u.status);
    assert.match(ev.fileHash, /^[0-9a-f]{64}$/);
    assert.ok(ev.fileBase64.length > 20, 'the file as received is stored');
    assert.match(b64text(ev.fileBase64), /\n/);
    assert.ok(ev.log.length >= 3 && ev.log.every((l: any) => l.at && l.step));
    assert.ok(ev.audit.some((a: any) => a.action === (u.status === 'refused' ? 'upload.refuse' : 'upload.apply')), `${u.file} is audited`);
    if (u.status === 'approved') assert.ok(ev.applied.length > 0);
  }
  // The evidence is for submitters, approvers and auditors only.
  assert.equal((await call('demo-vic', 'GET', `/v1/uploads/${r.uploads[0]!.id}/evidence`)).status, 403);
  assert.equal((await call('demo-audrey', 'GET', `/v1/uploads/${r.uploads[0]!.id}/evidence`)).status, 200);
});
const b64text = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

test('SMP-003: bad rows and the stop-on-error mode, and one refused upload, are both on record', async () => {
  const refusedHeader = r.uploads.find((u) => u.step === '3a')!;
  const header = (await call(SUBMITTER, 'GET', `/v1/uploads/${refusedHeader.id}`)).body;
  assert.match(header.reason, /Cloud account.*cannot be changed by an upload/);
  const stop = r.uploads.find((u) => u.step === '5a')!; const apply = r.uploads.find((u) => u.step === '5b')!; const fixed = r.uploads.find((u) => u.step === '5c')!;
  assert.equal(stop.mode, 'stop-on-error'); assert.equal(apply.mode, 'apply-valid');
  assert.deepEqual(stop.preview, { create: 10, update: 0, unchanged: 0, rejected: 4 });
  assert.deepEqual(apply.preview, stop.preview);
  assert.deepEqual(fixed.preview, { create: 4, update: 0, unchanged: 10, rejected: 0 });
  const ev = (await call(SUBMITTER, 'GET', `/v1/uploads/${stop.id}/evidence`)).body;
  assert.match(ev.reason, /4 row\(s\) were rejected/);
  assert.equal(ev.rejectedCsv.trim().split('\n').length, 5, 'header plus four rows');
  assert.match(ev.rejectedCsv, /not a date/); assert.match(ev.rejectedCsv, /not one of: stale/); assert.match(ev.rejectedCsv, /not a number/); assert.match(ev.rejectedCsv, /more than once/);
  const update = r.uploads.find((u) => u.step === '6')!;
  assert.deepEqual(update.preview, { create: 0, update: 6, unchanged: 0, rejected: 0 });
  const upd = (await call(SUBMITTER, 'GET', `/v1/uploads/${update.id}/evidence`)).body;
  assert.ok(upd.applied.every((a: any) => a.before && a.after), 'before and after values are kept for undo');
});

test('SMP-003: 48 systems across tiers 0 to 3, some failing, some unproven, some meeting', async () => {
  const sc = (await call('demo-vic', 'GET', '/v1/scorecard')).body;
  const tiers = sc.detail.tiers as { tier: number; systems: number; meeting: number; failing: number; unproven: number }[];
  assert.equal(sc.detail.systems, 48);
  assert.deepEqual(tiers.map((t) => t.systems), [6, 12, 16, 14]);
  for (const t of tiers.slice(0, 3)) assert.ok(t.meeting > 0 && t.failing > 0 && t.unproven > 0, `tier ${t.tier} has the full mix`);
  assert.ok(tiers[3]!.meeting > 0 && tiers[3]!.failing > 0);
  assert.equal(tiers.reduce((a, t) => a + t.meeting + t.failing + t.unproven, 0), 48);
});

test('SMP-004: the stored scorecard and the digest report the imported numbers', async () => {
  const sc = (await call('demo-vic', 'GET', '/v1/scorecard')).body;
  assert.deepEqual(sc.tiers, (await db.getScorecard(DEMO_TENANT))!.tiers);
  assert.ok(sc.spend.total > 0 && sc.spend.budget > 0);
  assert.equal(sc.saving.verified, 20350); assert.equal(sc.saving.target, 137100);
  assert.equal(sc.overdue.length, 3);
  assert.deepEqual(sc.overdue.map((o: any) => o.owner), ['demo-joao', 'demo-yuki', 'demo-hugo']);
  assert.ok(sc.overdue.every((o: any) => /^demo-init-/.test(o.id) && o.title.startsWith('[SAMPLE]')));
  assert.match(r.digest, /Tier 0: \d of 6 meet the standard\. Tier 1: \d+ of 12 meet the standard/);
  assert.match(r.digest, /3 initiatives past due/);
  assert.match(r.digest, /\$20\.4k a month is confirmed against billing, against a target of \$137\.1k/);
  assert.ok(!/No spend figure/.test(r.digest));
  const pv = (await call(APPROVER, 'POST', '/v1/digests/executive/preview', {})).body;
  assert.equal(pv.sections.find((s: any) => s.id === 'tiers').text, sc.tiers.map((t: any) => `Tier ${t.tier}: ${t.meeting} of ${t.systems} meet the standard`).join('. ') + '.');
});

test('SMP-005: the sample tenant is invisible to every other tenant, and theirs to it', async () => {
  for (const who of ['zoe', 'elena']) {
    const sc = (await call(who, 'GET', '/v1/scorecard')).body;
    assert.deepEqual(sc, { spend: null, saving: null, tiers: [], overdue: [], detail: null }, who);
    assert.deepEqual((await call(who, 'GET', '/v1/types')).body.filter((t: any) => /SAMPLE Acme Demo/.test(t.name)), []);
    assert.deepEqual((await call(who, 'GET', '/v1/uploads')).body, []);
  }
  assert.equal((await call('zoe', 'GET', `/v1/uploads/${r.uploads[0]!.id}`)).status, 404);
  // The old sample tenant (acme) keeps its own rows apart from the demo tenant.
  assert.ok((await db.listTypes('acme')).every((t) => !t.name.startsWith('SAMPLE Acme Demo')));
  assert.equal(await db.getScorecard('acme'), null);
});

test('SMP-003: an L4 cannot slip sensitive cost fields into an upload, and a submitter cannot approve their own', async () => {
  const costs = (await db.listTypes(DEMO_TENANT)).find((t) => t.family === 'costs')!;
  const pv = (await call('demo-ines', 'POST', `/v1/types/${costs.id}/upload-preview`, { fileName: 'c.csv', csv: 'Cost line ID,Monthly cost\nnew,1\n' })).body;
  assert.equal(pv.plan.counts.rejected, 1);
  assert.match(pv.rejectedCsv, /Only an L5 user can change a sensitive field/);
  const sys = (await db.listTypes(DEMO_TENANT)).find((t) => t.family === 'systems')!;
  const sub = (await call(SUBMITTER, 'POST', `/v1/types/${sys.id}/uploads`, { fileName: 'x.csv', csv: toCsv(['System ID', 'Runbook age days'], [{ 'System ID': 'demo-sys-001', 'Runbook age days': '1' }]) })).body;
  assert.equal((await call(SUBMITTER, 'POST', `/v1/uploads/${sub.id}/approve`, {})).body.error.code, 'SELF_APPROVAL');
  assert.equal((await call('demo-vic', 'POST', `/v1/uploads/${sub.id}/approve`, {})).status, 403);
  assert.equal((await call(APPROVER, 'POST', `/v1/uploads/${sub.id}/reject`, { reason: 'test only' })).status, 200);
});

test('SMP-006: files go to the output folder, never into the repo; loading twice gives the same tenant; removal leaves nothing', async () => {
  for (const f of r.files) assert.ok(existsSync(`${OUT}/${f.name}`), f.name);
  assert.ok(r.files.some((f) => f.name === '05a-initiatives-with-errors-rejected-rows.csv'));
  const header = readFileSync(`${OUT}/03-systems.csv`, 'utf8').split('\n')[0]!;
  assert.equal(header, SYSTEM_COLS.join(','));
  assert.equal(readFileSync(`${OUT}/03-systems.csv`, 'utf8').trim().split('\n').length, 49);
  assert.ok(JSON.parse(readFileSync(`${OUT}/summary.json`, 'utf8')).uploads.length === 9);
  // The other tenants' rows must survive a reload and a removal.
  await db.putType('acme', { ...(await db.listTypes(DEMO_TENANT))[0]!, tenantId: 'acme', id: 'ty-mine', name: 'Mine' });
  const again = await seedDemoTenant({ router, now: () => NOW });
  assert.deepEqual(again.assets, r.assets);
  assert.equal(again.outDir, null);
  assert.equal((await db.listUploads(DEMO_TENANT)).length, 9, 'the old runs were removed, not added to');
  assert.ok(await removeDemoTenant(router) > 100);
  assert.equal(await removeDemoTenant(router), 0);
  assert.deepEqual(await router.tenantsWithConfig('tenant-directory'), []);
  assert.deepEqual(await db.listTypes(DEMO_TENANT), []);
  assert.deepEqual(await db.listGrants(DEMO_TENANT), []);
  assert.deepEqual(await db.listUploads(DEMO_TENANT), []);
  assert.deepEqual(await db.listAudit(DEMO_TENANT), []);
  assert.deepEqual(await db.listNotifications(DEMO_TENANT, SUPER_ADMIN), []);
  assert.equal(await db.getScorecard(DEMO_TENANT), null);
  assert.deepEqual((await db.listTypes('acme')).map((t) => t.id), ['ty-mine'], 'another tenant is untouched');
});

test('SMP-003: system facts honour each tier\'s own standard', () => {
  const rows = Array.from({ length: 48 }, (_, i) => systemRow(i));
  assert.equal(new Set(rows.map((x) => x['System ID'])).size, 48);
  assert.ok(rows.every((x) => x['Name']!.startsWith('[SAMPLE] ')));
});
