import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer } from '@omniops/notify';
import type { TypeDefinition } from '@omniops/catalog';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';
import type { TenantStorage } from '../src/storage/types.ts';
import { ensureRegistered } from '../src/tenancy.ts';
import { computeScorecard, refreshScorecard, scorecardView } from '../src/scorecard.ts';
import { loadStoredDirectories } from '../src/people.ts';

/** The server-side scorecard (SMP-004, SMP-005) and the per-tenant settings it relies on (SMP-002, SMP-006). */
const NOW = Date.parse('2026-12-07T10:00:00Z');

function typeOf(tenantId: string, id: string, family: string, names: string[]): TypeDefinition {
  return {
    id, tenantId, kind: 'asset', family, name: id, version: { major: 1, minor: 0 }, fields: names.map((n) => ({ id: `f-${n.toLowerCase().replace(/ /g, '-')}`, name: n, type: 'Text' as const, managed: true })),
    identityKey: ['f-' + names[0]!.toLowerCase().replace(/ /g, '-')], source: 'x', scope: '', schedule: { frequency: 'Daily', mode: 'balanced', expectedCount: 10, fullReconciliation: 'Weekly' },
    retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: 'all', owner: 'x',
  };
}
const SYS = ['System ID', 'Name', 'Criticality', 'Team', 'Owner', 'Monitoring', 'On-call', 'Runbook age days', 'SLO target', 'SLO actual', 'DR test age days', 'DR met RTO', 'Restore test age days', 'Overdue critical fixes', 'Security review age days'];
const COST = ['Cost line ID', 'Month', 'Monthly cost', 'Monthly budget'];
const INIT = ['Initiative ID', 'Title', 'Kind', 'Team', 'Owner', 'Due date', 'Target monthly saving', 'Verified monthly saving', 'Status'];
/** A test database and the storage of one tenant in it, asked of the router the way a request does. */
async function tenantOf(tenantId: string) {
  const t = testDb();
  await ensureRegistered(t.router, tenantId);
  return { ...t, st: await t.router.forTenant(tenantId) };
}
const put = (st: TenantStorage, t: TypeDefinition, key: string, v: Record<string, string>) => {
  const id = (n: string) => t.fields.find((f) => f.name === n)!.id;
  return st.putManaged(t.id, key, Object.fromEntries(Object.entries(v).map(([k, x]) => [id(k), x])));
};

test('SMP-004: nothing imported means no scorecard, and nothing is written over what was there', async () => {
  const { st, db } = await tenantOf('t1');
  assert.equal(await computeScorecard(st, NOW), null);
  assert.equal(await refreshScorecard(st, NOW), false);
  await st.putScorecard({ spend: { total: 1, budget: 2 }, saving: null, tiers: [], overdue: [] });
  assert.equal(await refreshScorecard(st, NOW), false);
  assert.deepEqual((await st.getScorecard())!.spend, { total: 1, budget: 2 }, 'the earlier figures stay');
  const other = testDb(); await ensureRegistered(other.router, 't2');
  assert.deepEqual(await scorecardView(await other.router.forTenant('t2'), NOW), { spend: null, saving: null, tiers: [], overdue: [], detail: null });
  await db.close(); await other.db.close();
});

test('SMP-004: the figures come from the domain functions over the imported rows', async () => {
  const { st, db } = await tenantOf('t1');
  const sys = typeOf('t1', 'sys', 'systems', SYS), cost = typeOf('t1', 'cost', 'costs', COST), init = typeOf('t1', 'init', 'initiatives', INIT);
  for (const t of [sys, cost, init]) await st.putType(t);
  const ok = { Criticality: 'Critical', Team: 'a', Owner: 'o', Monitoring: 'yes', 'On-call': 'yes', 'Runbook age days': '30', 'SLO target': '99.99', 'SLO actual': '99.995', 'DR test age days': '30', 'DR met RTO': 'yes', 'Restore test age days': '30', 'Overdue critical fixes': '0', 'Security review age days': '30' };
  await put(st, sys, 's1', { 'System ID': 's1', Name: 'meets', ...ok });
  await put(st, sys, 's2', { 'System ID': 's2', Name: 'fails', ...ok, 'DR met RTO': 'no', Owner: '' });
  await put(st, sys, 's3', { 'System ID': 's3', Name: 'unproven', ...ok, 'DR test age days': '', 'DR met RTO': '', 'Restore test age days': 'not a number', 'Security review age days': '', 'Overdue critical fixes': '' });
  await put(st, sys, 's4', { 'System ID': 's4', Name: 'tier 1, meets', ...ok, Criticality: 'high' });
  await put(st, sys, 's5', { 'System ID': 's5', Name: 'tier 2 is not in the digest', ...ok, Criticality: 'Medium' });
  await put(st, sys, 's6', { 'System ID': 's6', Name: 'untiered', Criticality: 'Unknown' });
  await put(st, sys, 's7', { 'System ID': 's7', Name: 'no criticality at all' });
  await put(st, cost, 'c1', { 'Cost line ID': 'c1', Month: '2026-10', 'Monthly cost': '999', 'Monthly budget': '999' });
  await put(st, cost, 'c2', { 'Cost line ID': 'c2', Month: '2026-11', 'Monthly cost': '100', 'Monthly budget': '120' });
  await put(st, cost, 'c3', { 'Cost line ID': 'c3', Month: '2026-11', 'Monthly cost': '50' });
  await put(st, cost, 'c4', { 'Cost line ID': 'c4', Month: '2026-11', 'Monthly budget': '30' });
  await put(st, init, 'i1', { 'Initiative ID': 'i1', Title: 'late', Kind: 'rightsize', Team: 'a', Owner: 'o', 'Due date': '2026-12-01', 'Target monthly saving': '500', Status: 'in-progress' });
  await put(st, init, 'i2', { 'Initiative ID': 'i2', Title: 'done', Kind: 'stale', Team: 'a', Owner: 'o', 'Due date': '2026-11-01', 'Target monthly saving': '300', 'Verified monthly saving': '280', Status: 'verified' });
  await put(st, init, 'i3', { 'Initiative ID': 'i3', Title: 'unowned and undated, odd words', Kind: 'whatever', 'Target monthly saving': 'lots', Status: 'whenever' });
  await put(st, init, 'i4', { Title: 'no owner, late', Team: 'b', 'Due date': '2026-12-02', 'Target monthly saving': '100', Status: 'assigned' });
  assert.equal(await refreshScorecard(st, NOW), true);
  const sc = (await st.getScorecard())!;
  assert.deepEqual(sc.spend, { total: 150, budget: 150 }, 'the latest month only; blanks count as zero');
  assert.deepEqual(sc.saving, { verified: 280, target: 900 });
  assert.deepEqual(sc.tiers, [{ tier: 0, systems: 3, meeting: 1 }, { tier: 1, systems: 1, meeting: 1 }]);
  assert.deepEqual(sc.overdue, [{ id: 'i1', title: 'late', dueDate: '2026-12-01', owner: 'o' }, { id: 'i4', title: 'no owner, late', dueDate: '2026-12-02' }]);
  const v = await scorecardView(st, NOW);
  assert.equal(v.detail!.systems, 5);
  assert.equal(v.detail!.tiers[0]!.failing, 1); assert.equal(v.detail!.tiers[0]!.unproven, 1);
  assert.equal(v.detail!.program!.overdue, 2);
  assert.equal(v.detail!.asOf, '2026-12-07T10:00:00.000Z');
  await db.close();
});

test('SMP-004: a tenant with only some of the data still gets a scorecard, and one without a stored copy gets the computed one', async () => {
  const { st, db } = await tenantOf('t1');
  await st.putType(typeOf('t1', 'sys', 'systems', SYS));
  await st.putType(typeOf('t1', 'cost', 'costs', COST));
  const c = (await computeScorecard(st, NOW))!;
  assert.equal(c.scorecard.spend, null, 'a cost type with no lines is not a zero');
  assert.equal(c.scorecard.saving, null);
  assert.deepEqual(c.scorecard.tiers, []);
  assert.equal(c.detail.program, null);
  assert.deepEqual((await scorecardView(st, NOW)).tiers, [], 'computed, because nothing was stored yet');
  await db.close();
});

test('SMP-006: settings and tenant removal touch one tenant only; stored people join the directory', async () => {
  const { router, db } = testDb();
  for (const t of ['t1', 't2', 't3']) await ensureRegistered(router, t);
  const [t1, t2, t3] = [await router.forTenant('t1'), await router.forTenant('t2'), await router.forTenant('t3')];
  await t1.putConfig('tenant-directory', [{ id: 'p1', tenantId: 't1', role: 'L5' }, { id: 'aisha', tenantId: 't1', role: 'L5' }]);
  await t2.putConfig('tenant-directory', [{ id: 'p2', tenantId: 't2', role: 'L2' }]);
  await t3.putConfig('other', { x: 1 });
  assert.deepEqual(await router.tenantsWithConfig('tenant-directory'), ['t1', 't2']);
  assert.deepEqual(await t3.getConfig('other'), { x: 1 });
  assert.equal(await t3.getConfig('tenant-directory'), null);
  const d = await loadStoredDirectories(devDirectory(), router);
  assert.equal(d.get('p1')!.tenantId, 't1'); assert.equal(d.get('p2')!.role, 'L2');
  assert.equal(d.get('aisha')!.tenantId, 'acme', 'a person already in the directory is left as it is');
  await t1.putType(typeOf('t1', 'sys', 'systems', SYS)); await put(t1, typeOf('t1', 'sys', 'systems', SYS), 'k', { 'System ID': 'k' });
  await t1.grant('p1', 'tenant-admin');
  await t2.putType(typeOf('t2', 'sys', 'systems', SYS));
  assert.ok(await t1.deleteTenant() >= 4);
  assert.equal((await t1.listTypes()).length, 0); assert.equal((await t1.listManaged('sys')).length, 0); assert.equal((await t1.listGrants()).length, 0);
  assert.equal((await t2.listTypes()).length, 1, 'the other tenant keeps its rows');
  assert.deepEqual(await router.tenantsWithConfig('tenant-directory'), ['t2']);
  assert.equal(await t1.deleteTenant(), 0);
  await db.close();
});

// ---- over HTTP: GET /v1/scorecard, the refresh after each applied upload and after an undo, tenant isolation ----
const { router, db } = testDb();
const box = new OutboxMailer();
const app = createApp({ router, directory: devDirectory(), clock: { now: () => NOW }, sleep: async () => {}, connectorFor: () => new SimConnector(), mailer: box });
let base = '';
before(async () => { await new Promise<void>((r) => app.server.listen(0, () => r())); const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; });
after(async () => { await app.idle(); app.server.close(); await db.close(); });
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(who ? { 'x-principal': who } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}

test('SMP-005: GET /v1/scorecard needs a signed-in member and is empty until something is imported', async () => {
  assert.equal((await call(null, 'GET', '/v1/scorecard')).status, 401);
  const r = await call('aisha', 'GET', '/v1/scorecard');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { spend: null, saving: null, tiers: [], overdue: [], detail: null });
  assert.equal((await call('aisha', 'POST', '/v1/scorecard', {})).status, 404);
});

let initType = '';
test('SMP-004: an applied upload writes the scorecard, an undo rewrites it, and the digest reports it', async () => {
  const d = await call('elena', 'POST', '/v1/types', { name: 'Initiatives', family: 'initiatives', source: 'upload', frequency: 'Daily', fieldLines: 'Initiative ID: Text\nTitle: Text (managed)\nTeam: Text (managed)\nDue date: Time (managed)\nTarget monthly saving: Money (managed)\nStatus: Text (managed)' });
  assert.equal(d.status, 201, JSON.stringify(d.body)); initType = d.body.id;
  const csv = 'Initiative ID,Title,Team,Due date,Target monthly saving,Status\ni1,Late one,a,2026-11-01,1000,assigned\ni2,Future one,a,2027-01-01,500,assigned\n';
  const sub = await call('farid', 'POST', `/v1/types/${initType}/uploads`, { fileName: 'i.csv', csv });
  assert.equal(sub.status, 200, JSON.stringify(sub.body));
  assert.equal(await db.getScorecard('acme'), null, 'submitting writes nothing');
  assert.equal((await call('elena', 'POST', `/v1/uploads/${sub.body.id}/approve`, {})).status, 200);
  const sc = (await call('aisha', 'GET', '/v1/scorecard')).body;
  assert.deepEqual(sc.saving, { verified: 0, target: 1500 });
  assert.deepEqual(sc.overdue, [{ id: 'i1', title: 'Late one', dueDate: '2026-11-01' }]);
  assert.equal(sc.detail.program.overdue, 1);
  const pv = (await call('elena', 'POST', '/v1/digests/executive/preview', {})).body;
  assert.match(pv.sections.find((x: any) => x.id === 'overdue').text, /Late one/);
  assert.match(pv.sections.find((x: any) => x.id === 'saving').text, /\$0 a month .* target of \$1\.5k/);
  const undo = await call('elena', 'POST', `/v1/uploads/${sub.body.id}/undo`, {});
  assert.equal(undo.status, 200);
  assert.deepEqual((await call('aisha', 'GET', '/v1/scorecard')).body.saving, { verified: 0, target: 0 }, 'undone rows no longer count');
});

test('SMP-005: another tenant sees none of it, and its own import does not change this one', async () => {
  assert.deepEqual((await call('zoe', 'GET', '/v1/scorecard')).body, { spend: null, saving: null, tiers: [], overdue: [], detail: null });
  const pv = (await call('zoe', 'POST', '/v1/digests/executive/preview', {})).body;
  assert.match(JSON.stringify(pv), /No saving figure has been reported yet/);
  const d = await call('zoe', 'POST', '/v1/types', { name: 'Initiatives', family: 'initiatives', source: 'upload', frequency: 'Daily', fieldLines: 'Initiative ID: Text\nTitle: Text (managed)\nTarget monthly saving: Money (managed)' });
  assert.equal(d.status, 201);
  assert.equal((await call('zoe', 'POST', `/v1/types/${d.body.id}/uploads`, { fileName: 'z.csv', csv: 'Initiative ID,Title,Target monthly saving\nz1,Globex thing,777\n' })).status, 200);
  assert.deepEqual((await call('aisha', 'GET', '/v1/scorecard')).body.saving, { verified: 0, target: 0 });
  assert.equal(await db.getScorecard('globex'), null, 'nothing is written for globex until its upload is approved');
});
