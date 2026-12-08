import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { OutboxMailer } from '@omniops/notify';
import type { TypeDefinition } from '@omniops/catalog';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { Store } from '../src/store.ts';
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
const put = (s: Store, tenant: string, t: TypeDefinition, key: string, v: Record<string, string>) => {
  const id = (n: string) => t.fields.find((f) => f.name === n)!.id;
  s.putManaged(tenant, t.id, key, Object.fromEntries(Object.entries(v).map(([k, x]) => [id(k), x])));
};

test('SMP-004: nothing imported means no scorecard, and nothing is written over what was there', () => {
  const s = new Store();
  assert.equal(computeScorecard(s, 't1', NOW), null);
  assert.equal(refreshScorecard(s, 't1', NOW), false);
  s.putScorecard('t1', { spend: { total: 1, budget: 2 }, saving: null, tiers: [], overdue: [] });
  assert.equal(refreshScorecard(s, 't1', NOW), false);
  assert.deepEqual(s.getScorecard('t1')!.spend, { total: 1, budget: 2 }, 'the earlier figures stay');
  assert.deepEqual(scorecardView(s, 't2', NOW), { spend: null, saving: null, tiers: [], overdue: [], detail: null });
  s.close();
});

test('SMP-004: the figures come from the domain functions over the imported rows', () => {
  const s = new Store();
  const sys = typeOf('t1', 'sys', 'systems', SYS), cost = typeOf('t1', 'cost', 'costs', COST), init = typeOf('t1', 'init', 'initiatives', INIT);
  [sys, cost, init].forEach((t) => s.putType(t));
  const ok = { Criticality: 'Critical', Team: 'a', Owner: 'o', Monitoring: 'yes', 'On-call': 'yes', 'Runbook age days': '30', 'SLO target': '99.99', 'SLO actual': '99.995', 'DR test age days': '30', 'DR met RTO': 'yes', 'Restore test age days': '30', 'Overdue critical fixes': '0', 'Security review age days': '30' };
  put(s, 't1', sys, 's1', { 'System ID': 's1', Name: 'meets', ...ok });
  put(s, 't1', sys, 's2', { 'System ID': 's2', Name: 'fails', ...ok, 'DR met RTO': 'no', Owner: '' });
  put(s, 't1', sys, 's3', { 'System ID': 's3', Name: 'unproven', ...ok, 'DR test age days': '', 'DR met RTO': '', 'Restore test age days': 'not a number', 'Security review age days': '', 'Overdue critical fixes': '' });
  put(s, 't1', sys, 's4', { 'System ID': 's4', Name: 'tier 1, meets', ...ok, Criticality: 'high' });
  put(s, 't1', sys, 's5', { 'System ID': 's5', Name: 'tier 2 is not in the digest', ...ok, Criticality: 'Medium' });
  put(s, 't1', sys, 's6', { 'System ID': 's6', Name: 'untiered', Criticality: 'Unknown' });
  put(s, 't1', sys, 's7', { 'System ID': 's7', Name: 'no criticality at all' });
  put(s, 't1', cost, 'c1', { 'Cost line ID': 'c1', Month: '2026-10', 'Monthly cost': '999', 'Monthly budget': '999' });
  put(s, 't1', cost, 'c2', { 'Cost line ID': 'c2', Month: '2026-11', 'Monthly cost': '100', 'Monthly budget': '120' });
  put(s, 't1', cost, 'c3', { 'Cost line ID': 'c3', Month: '2026-11', 'Monthly cost': '50' });
  put(s, 't1', cost, 'c4', { 'Cost line ID': 'c4', Month: '2026-11', 'Monthly budget': '30' });
  put(s, 't1', init, 'i1', { 'Initiative ID': 'i1', Title: 'late', Kind: 'rightsize', Team: 'a', Owner: 'o', 'Due date': '2026-12-01', 'Target monthly saving': '500', Status: 'in-progress' });
  put(s, 't1', init, 'i2', { 'Initiative ID': 'i2', Title: 'done', Kind: 'stale', Team: 'a', Owner: 'o', 'Due date': '2026-11-01', 'Target monthly saving': '300', 'Verified monthly saving': '280', Status: 'verified' });
  put(s, 't1', init, 'i3', { 'Initiative ID': 'i3', Title: 'unowned and undated, odd words', Kind: 'whatever', 'Target monthly saving': 'lots', Status: 'whenever' });
  put(s, 't1', init, 'i4', { Title: 'no owner, late', Team: 'b', 'Due date': '2026-12-02', 'Target monthly saving': '100', Status: 'assigned' });
  assert.equal(refreshScorecard(s, 't1', NOW), true);
  const sc = s.getScorecard('t1')!;
  assert.deepEqual(sc.spend, { total: 150, budget: 150 }, 'the latest month only; blanks count as zero');
  assert.deepEqual(sc.saving, { verified: 280, target: 900 });
  assert.deepEqual(sc.tiers, [{ tier: 0, systems: 3, meeting: 1 }, { tier: 1, systems: 1, meeting: 1 }]);
  assert.deepEqual(sc.overdue, [{ id: 'i1', title: 'late', dueDate: '2026-12-01', owner: 'o' }, { id: 'i4', title: 'no owner, late', dueDate: '2026-12-02' }]);
  const v = scorecardView(s, 't1', NOW);
  assert.equal(v.detail!.systems, 5);
  assert.equal(v.detail!.tiers[0]!.failing, 1); assert.equal(v.detail!.tiers[0]!.unproven, 1);
  assert.equal(v.detail!.program!.overdue, 2);
  assert.equal(v.detail!.asOf, '2026-12-07T10:00:00.000Z');
  s.close();
});

test('SMP-004: a tenant with only some of the data still gets a scorecard, and one without a stored copy gets the computed one', () => {
  const s = new Store();
  s.putType(typeOf('t1', 'sys', 'systems', SYS));
  s.putType(typeOf('t1', 'cost', 'costs', COST));
  const c = computeScorecard(s, 't1', NOW)!;
  assert.equal(c.scorecard.spend, null, 'a cost type with no lines is not a zero');
  assert.equal(c.scorecard.saving, null);
  assert.deepEqual(c.scorecard.tiers, []);
  assert.equal(c.detail.program, null);
  assert.deepEqual(scorecardView(s, 't1', NOW).tiers, [], 'computed, because nothing was stored yet');
  s.close();
});

test('SMP-006: settings and tenant removal touch one tenant only; stored people join the directory', () => {
  const s = new Store();
  s.putConfig('t1', 'tenant-directory', [{ id: 'p1', tenantId: 't1', role: 'L5' }, { id: 'aisha', tenantId: 't1', role: 'L5' }]);
  s.putConfig('t2', 'tenant-directory', [{ id: 'p2', tenantId: 't2', role: 'L2' }]);
  s.putConfig('t3', 'other', { x: 1 });
  assert.deepEqual(s.tenantsWithConfig('tenant-directory'), ['t1', 't2']);
  assert.deepEqual(s.getConfig('t3', 'other'), { x: 1 });
  assert.equal(s.getConfig('t3', 'tenant-directory'), null);
  const d = loadStoredDirectories(devDirectory(), s);
  assert.equal(d.get('p1')!.tenantId, 't1'); assert.equal(d.get('p2')!.role, 'L2');
  assert.equal(d.get('aisha')!.tenantId, 'acme', 'a person already in the directory is left as it is');
  s.putType(typeOf('t1', 'sys', 'systems', SYS)); put(s, 't1', typeOf('t1', 'sys', 'systems', SYS), 'k', { 'System ID': 'k' });
  s.grant('t1', 'p1', 'tenant-admin');
  s.putType(typeOf('t2', 'sys', 'systems', SYS));
  assert.ok(s.deleteTenant('t1') >= 4);
  assert.equal(s.listTypes('t1').length, 0); assert.equal(s.listManaged('t1', 'sys').length, 0); assert.equal(s.listGrants('t1').length, 0);
  assert.equal(s.listTypes('t2').length, 1, 'the other tenant keeps its rows');
  assert.deepEqual(s.tenantsWithConfig('tenant-directory'), ['t2']);
  assert.equal(s.deleteTenant('t1'), 0);
  s.close();
});

// ---- over HTTP: GET /v1/scorecard, the refresh after each applied upload and after an undo, tenant isolation ----
const store = new Store();
const box = new OutboxMailer();
const app = createApp({ store, directory: devDirectory(), clock: { now: () => NOW }, sleep: async () => {}, connectorFor: () => new SimConnector(), mailer: box });
let base = '';
before(async () => { await new Promise<void>((r) => app.server.listen(0, () => r())); const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; });
after(() => { app.server.close(); store.close(); });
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
  assert.equal(store.getScorecard('acme'), null, 'submitting writes nothing');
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
  assert.equal(store.getScorecard('globex'), null, 'nothing is written for globex until its upload is approved');
});
