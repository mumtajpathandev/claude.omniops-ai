import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createPublicKey, verify } from 'node:crypto';
import { mapGoogleUser, mapGraphUser, mapOktaUser } from '../src/identity/mappers.ts';
import type { Fetch } from '../src/identity/http.ts';
import { FakeIdp, ISSUER, OIDC_SETTINGS, harness, res, type Harness } from './idp-fixture.ts';

const GROUPS = [{ group: 'Engineers', level: 'L3' }, { group: 'Auditors', role: 'auditor' }, { group: 'Ops', level: 'L4', role: 'agent-admin' }];
const base = { provider: 'none', allowedEmailDomains: ['acme.example'], groupMapping: GROUPS };
const OKTA = { ...base, directory: { kind: 'okta', orgUrl: 'https://acme.okta.com', apiTokenRef: 'vault:okta/token', syncIntervalMinutes: 30 } };
const GRAPH = { ...base, directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientId: 'app-1', clientSecretRef: 'vault:graph/secret' } };
const gkeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: 'sync@acme-proj.iam.example', private_key: gkeys.privateKey.export({ format: 'pem', type: 'pkcs8' }) });
const GOOGLE = { ...base, directory: { kind: 'google-workspace', adminEmail: 'admin@acme.example', serviceAccountRef: 'vault:google/key' } };
const SECRETS = { 'vault:identity/acme': 'the-secret', 'vault:okta/token': 'okta-tok', 'vault:graph/secret': 'graph-secret', 'vault:google/key': SA };

test('IDN-009: Microsoft Graph, Google Workspace and Okta JSON map to one directory person (fixtures)', () => {
  assert.deepEqual(mapGraphUser({ id: 'g-1', displayName: 'Ada L', mail: 'Ada@acme.example', userPrincipalName: 'ada@acme.onmicrosoft.com', jobTitle: 'Engineer', department: 'Platform', accountEnabled: true, userType: 'Member', manager: { id: 'g-2', displayName: 'Bo', mail: 'bo@acme.example' } }, ['Engineers']),
    { externalId: 'g-1', userName: 'ada@acme.onmicrosoft.com', email: 'ada@acme.example', displayName: 'Ada L', title: 'Engineer', department: 'Platform', manager: 'bo@acme.example', groups: ['Engineers'], active: true });
  const upnOnly = mapGraphUser({ id: 'g-3', userPrincipalName: 'cy@acme.example', accountEnabled: false, manager: { displayName: 'Boss' } }, [])!;
  assert.deepEqual([upnOnly.email, upnOnly.active, upnOnly.manager, upnOnly.displayName, upnOnly.title], ['cy@acme.example', false, 'Boss', 'cy@acme.example', undefined]);
  assert.equal(mapGraphUser({ id: 'g-4', userPrincipalName: 'ext_x#EXT#@acme.onmicrosoft.com', userType: 'Guest' }, []), null, 'a guest is not one of the organisation’s own people');
  assert.equal(mapGraphUser({ id: 'g-5', userPrincipalName: 'svc' }, [])!.email, undefined);
  assert.equal(mapGraphUser({ displayName: 'no id' }, []), null);
  assert.equal(mapGraphUser(null, []), null);
  assert.equal(mapGraphUser({ id: 'x' }, []), null);
  assert.equal(mapGraphUser({ id: 'g-6', mail: 'm@acme.example', manager: { userPrincipalName: 'boss@acme.example' } }, [])!.manager, 'boss@acme.example');

  assert.deepEqual(mapGoogleUser({ id: 'u1', primaryEmail: 'Dee@acme.example', name: { fullName: 'Dee D' }, organizations: [{ title: 'Intern' }, { title: 'Lead', department: 'Data', primary: true }], relations: [{ type: 'assistant', value: 'x' }, { type: 'manager', value: 'ed@acme.example' }] }, ['g']),
    { externalId: 'u1', userName: 'Dee@acme.example', email: 'dee@acme.example', displayName: 'Dee D', title: 'Lead', department: 'Data', manager: 'ed@acme.example', groups: ['g'], active: true });
  const gs = mapGoogleUser({ id: 'u2', primaryEmail: 'ed@acme.example', suspended: true, organizations: [{ title: 'First' }] }, [])!;
  assert.deepEqual([gs.active, gs.title, gs.displayName], [false, 'First', 'ed@acme.example']);
  assert.equal(mapGoogleUser({ id: 'u3', primaryEmail: 'f@acme.example', archived: true }, [])!.active, false);
  assert.equal(mapGoogleUser({ id: 'u4' }, []), null);
  assert.equal(mapGoogleUser(null, []), null);

  assert.deepEqual(mapOktaUser({ id: 'o1', status: 'ACTIVE', profile: { login: 'ann@acme.example', email: 'Ann@acme.example', firstName: 'Ann', lastName: 'A', title: 'PM', department: 'Prod', manager: 'Zed' } }, ['x']),
    { externalId: 'o1', userName: 'ann@acme.example', email: 'ann@acme.example', displayName: 'Ann A', title: 'PM', department: 'Prod', manager: 'Zed', groups: ['x'], active: true });
  for (const [st, want] of [['DEPROVISIONED', false], ['SUSPENDED', false], ['STAGED', false], ['LOCKED_OUT', true], ['PASSWORD_EXPIRED', true], ['RECOVERY', true], ['PROVISIONED', true]] as const) {
    assert.equal(mapOktaUser({ id: 'o', status: st, profile: { login: 'a@acme.example', displayName: 'A', managerId: 'm1' } }, [])!.active, want, st);
  }
  assert.equal(mapOktaUser({ id: 'o', status: 'ACTIVE', profile: { email: 'only@acme.example' } }, [])!.userName, 'only@acme.example');
  assert.equal(mapOktaUser({ id: 'o', status: 'ACTIVE', profile: { login: 'nameless@acme.example' } }, [])!.displayName, 'nameless@acme.example');
  assert.equal(mapOktaUser({ id: 'o', status: 'ACTIVE', profile: {} }, []), null);
  assert.equal(mapOktaUser(null, []), null);
});

// ---------- a fake Okta ----------
type OktaUser = { id: string; status: string; profile: Record<string, string> };
const person = (n: string, status = 'ACTIVE', extra: Record<string, string> = {}): OktaUser => ({ id: `id-${n}`, status, profile: { login: `${n}@acme.example`, email: `${n}@acme.example`, displayName: n.toUpperCase(), title: 'Staff', ...extra } });
function fakeOkta(state: { users: OktaUser[]; groups: Record<string, string[]>; fail?: number }): { fetch: Fetch; calls: string[] } {
  const calls: string[] = [];
  const f: Fetch = async (url, init) => {
    calls.push(url);
    if (init?.headers?.['authorization'] !== 'SSWS okta-tok') return res(401, { error: 'bad token' });
    if (state.fail) return res(state.fail, {});
    if (url === 'https://acme.okta.com/api/v1/users?limit=200') return res(200, state.users.slice(0, 3), { link: '<https://acme.okta.com/api/v1/users?limit=200&after=3>; rel="next"' });
    if (url === 'https://acme.okta.com/api/v1/users?limit=200&after=3') return res(200, state.users.slice(3));
    if (url === 'https://acme.okta.com/api/v1/users?limit=1') return res(200, state.users.slice(0, 1));
    if (url === 'https://acme.okta.com/api/v1/groups?limit=200') return res(200, Object.keys(state.groups).map((g) => ({ id: `grp-${g}`, profile: { name: g } })));
    const m = /\/groups\/grp-([^/]+)\/users/.exec(url);
    if (m) return res(200, state.users.filter((u) => state.groups[m[1]!]!.includes(u.profile['login']!)));
    return res(404, {});
  };
  return { fetch: f, calls };
}
const people = (h: Harness) => h.call('dara', 'GET', '/v1/tenant/identity/people').then((r) => r.body as { id: string; name: string; level: string; roles: string[]; active: boolean; title: string | null; groups: string[] }[]);
const roster = ['ann', 'ben', 'cat', 'dev', 'eli', 'fay', 'gus', 'hal'];

test('IDN-009: a pull sync adds, changes and removes people idempotently, and records the run', async () => {
  const state = { users: roster.map((n) => person(n)), groups: { Engineers: ['ann@acme.example', 'ben@acme.example'], Auditors: ['cat@acme.example'], Ops: ['dev@acme.example'] } as Record<string, string[]> } as Parameters<typeof fakeOkta>[0];
  const okta = fakeOkta(state); const h = await harness({ fetch: okta.fetch, secrets: SECRETS });
  try {
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OKTA)).status, 200);
    const r1 = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    assert.deepEqual([r1.body.status, r1.body.counts.read, r1.body.counts.added, r1.body.counts.left, r1.body.watermark, r1.body.mode], ['succeeded', 8, 8, 0, null, 'full']);
    const ps = await people(h);
    assert.equal(ps.length, 8);
    const by = (n: string) => ps.find((p) => p.id === `acme:${n}@acme.example`)!;
    assert.deepEqual([by('ann').level, by('ben').level, by('cat').roles, by('dev').level, by('dev').roles, by('eli').level, by('eli').roles], ['L3', 'L3', ['auditor'], 'L4', ['agent-admin'], 'L1', []]);
    assert.equal(by('ann').title, 'Staff');
    assert.equal((await h.call('acme:eli@acme.example', 'GET', '/v1/types')).status, 200, 'everyone found is a viewer (ROL-014)');
    assert.equal(okta.calls.filter((c) => c.endsWith('after=3')).length, 1, 'the second page was followed');

    // idempotent: the same data again changes nothing and audits nothing
    const audits = (await h.db.listAudit('acme')).length;
    const r2 = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.deepEqual([r2.body.counts.added, r2.body.counts.changed, r2.body.counts.unchanged, r2.body.counts.left], [0, 0, 8, 0]);
    assert.equal((await h.db.listAudit('acme')).length, audits);
    assert.equal(r2.body.watermark, r1.body.startedAt, 'the watermark is the start of the last good run');

    // one changes (title, group), one leaves (absent), one is switched off in the directory: 2 of 8 is within the brake
    state.users = state.users.filter((u) => u.id !== 'id-hal').map((u) => (u.id === 'id-ann' ? { ...u, profile: { ...u.profile, title: 'Principal' } } : u.id === 'id-gus' ? { ...u, status: 'DEPROVISIONED' } : u));
    state.groups['Engineers'] = ['ann@acme.example'];
    h.clock.t += 3600_000;
    const r3 = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.deepEqual([r3.body.status, r3.body.counts.changed, r3.body.counts.left, r3.body.leavers.sort()], ['succeeded', 2, 2, ['GUS', 'HAL']]);
    const after = await people(h);
    assert.deepEqual([after.find((p) => p.name === 'ANN')!.title, after.find((p) => p.name === 'BEN')!.level, after.find((p) => p.name === 'HAL')!.active, after.find((p) => p.name === 'GUS')!.active], ['Principal', 'L1', false, false]);
    assert.equal((await h.call('acme:hal@acme.example', 'GET', '/v1/types')).status, 401);
    await h.app.idle();
    const leaverMails = h.box.sent.filter((m) => /identity leavers/.test(m.subject));
    assert.equal(leaverMails.length, 3, 'one email per tenant administrator for the batch, not per person');
    assert.match(leaverMails[0]!.body, /GUS.*HAL|HAL.*GUS/);

    // the run list, newest first
    const runs = (await h.call('dara', 'GET', '/v1/tenant/identity/runs')).body;
    assert.deepEqual(runs.map((r: any) => r.status), ['succeeded', 'succeeded', 'succeeded']);
    assert.equal(runs[0].startedAt > runs[2].startedAt, true);
    const view = (await h.call('dara', 'GET', '/v1/tenant/identity')).body;
    assert.deepEqual([view.sync.pull, view.sync.lastRun.runId, view.people], [true, runs[0].runId, { active: 6, left: 2 }]);

    // outside the allowed domains is reported, not applied
    state.users.push(person('mallory', 'ACTIVE', { login: 'mallory@other.example', email: 'mallory@other.example' }));
    const r4 = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.match(r4.body.errors[0], /allowed email domains/);
    assert.equal(r4.body.status, 'succeeded');
  } finally { await h.close(); }
});

test('IDN-009: a failed or suspicious read changes nothing and never advances the watermark', async () => {
  const state = { users: roster.map((n) => person(n)), groups: { Engineers: ['ann@acme.example'] } as Record<string, string[]>, fail: 0 };
  const okta = fakeOkta(state); const h = await harness({ fetch: okta.fetch, secrets: SECRETS });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OKTA);
    const good = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    // the provider errors: failed, nobody becomes a leaver, administrators are emailed
    state.fail = 500; h.clock.t += 60_000;
    const bad = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.deepEqual([bad.body.status, bad.body.counts.left], ['failed', 0]); assert.match(bad.body.errors[0], /Okta users answered 500/);
    assert.equal((await people(h)).filter((p) => p.active).length, 8);
    await h.app.idle();
    assert.ok(h.box.sent.some((m) => /identity sync failed/.test(m.subject) && m.to === 'dara@acme.example'));
    state.fail = 0; h.clock.t += 60_000;
    const next = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.equal(next.watermark, good.startedAt, 'the failed run did not advance it');

    // an empty answer is held
    const saved = state.users; state.users = []; h.clock.t += 60_000;
    const empty = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.equal(empty.status, 'held'); assert.match(empty.errors[0], /returned nobody/);
    // most people missing is held until confirmed
    state.users = saved.slice(0, 3); h.clock.t += 60_000;
    const held = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.equal(held.status, 'held'); assert.match(held.errors[0], /5 of 8 people would lose access/);
    assert.equal((await people(h)).filter((p) => p.active).length, 8, 'nothing was removed');
    h.clock.t += 60_000;
    const forced = (await h.call('dara', 'POST', '/v1/tenant/identity/sync', { force: true })).body;
    assert.deepEqual([forced.status, forced.counts.left], ['succeeded', 5]);
    // a bad token is a plain failure, not a crash
    h.secrets['vault:okta/token'] = 'wrong'; h.clock.t += 60_000;
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /answered 401/);
    delete h.secrets['vault:okta/token'];
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /not available in the vault/);
  } finally { await h.close(); }
});

test('IDN-009: only the latest 30 runs are kept; syncs fall due by their interval; two never overlap; nothing to pull is a plain refusal', async () => {
  const state = { users: roster.slice(0, 2).map((n) => person(n)), groups: {} as Record<string, string[]> };
  let gate: (() => void) | null = null; let held: Promise<void> | null = null;
  const okta = fakeOkta(state);
  const slow: Fetch = async (url, init) => { if (held) await held; return okta.fetch(url, init); };
  const h = await harness({ fetch: slow, secrets: SECRETS });
  try {
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).status, 409, 'nothing set up yet');
    await h.call('dara', 'PUT', '/v1/tenant/identity', { ...base, directory: { kind: 'scim' } });
    const scim = await h.call('dara', 'POST', '/v1/tenant/identity/sync');
    assert.equal(scim.status, 409); assert.match(scim.body.error.message, /pushed by the identity provider/);
    await h.call('dara', 'PUT', '/v1/tenant/identity', OKTA);
    const idn = h.app.identity!;
    assert.deepEqual(await idn.runDueSyncs().then((r) => r.map((x) => x.status)), ['succeeded'], 'never run: due now');
    assert.deepEqual(await idn.runDueSyncs(), [], 'ran a moment ago: not due');
    h.clock.t += 29 * 60_000; assert.equal((await idn.runDueSyncs()).length, 0);
    h.clock.t += 2 * 60_000; const due = await idn.runDueSyncs(); assert.equal(due[0]!.trigger, 'schedule');
    // overlap
    held = new Promise<void>((r) => { gate = r; });
    const a = idn.runSync('acme'); const b = await idn.runSync('acme');
    assert.equal(b.status, 'skipped'); assert.match(b.errors[0]!, /already running/);
    gate!(); held = null; assert.equal((await a).status, 'succeeded');
    for (let i = 0; i < 35; i++) { h.clock.t += 1000; await idn.runSync('acme'); }
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/runs')).body.length, 30);
    assert.deepEqual(await idn.runSync('globex').then((r) => r.status), 'skipped');
    // another tenant's due list never includes tenants with no pull source
    assert.equal((await h.router.tenantsWithConfig('identity-settings')).length, 1);
  } finally { await h.close(); }
});

test('IDN-009: Microsoft Graph sync reads users with managers, groups and members; guests are left out', async () => {
  const calls: string[] = []; let token = true;
  const graph: Fetch = async (url, init) => {
    calls.push(url);
    if (url === 'https://login.microsoftonline.com/acme.onmicrosoft.com/oauth2/v2.0/token') {
      const f = new URLSearchParams(init!.body!);
      return f.get('client_secret') === 'graph-secret' && f.get('client_id') === 'app-1' && f.get('grant_type') === 'client_credentials' ? res(200, token ? { access_token: 'at' } : {}) : res(401, { error: 'invalid_client' });
    }
    if (init?.headers?.['authorization'] !== 'Bearer at') return res(401, {});
    if (url.startsWith('https://graph.microsoft.com/v1.0/users?$select=id,displayName')) {
      return res(200, { value: [{ id: 'g1', displayName: 'Gia', mail: 'gia@acme.example', userPrincipalName: 'gia@acme.example', jobTitle: 'CTO', accountEnabled: true, manager: { mail: 'ceo@acme.example' } }], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/users?page=2' });
    }
    if (url === 'https://graph.microsoft.com/v1.0/users?page=2') return res(200, { value: [{ id: 'g2', displayName: 'Hugo', userPrincipalName: 'hugo@acme.example', userType: 'Member' }, { id: 'g3', userPrincipalName: 'x_ext#EXT#@acme.example', userType: 'Guest' }] });
    if (url.startsWith('https://graph.microsoft.com/v1.0/groups?')) return res(200, { value: [{ id: 'grp1', displayName: 'Ops' }] });
    if (url.includes('/groups/grp1/members')) return res(200, { value: [{ id: 'g1' }] });
    if (url === 'https://graph.microsoft.com/v1.0/users?$top=1&$select=id') return res(200, { value: [] });
    return res(404, {});
  };
  const h = await harness({ fetch: graph, secrets: SECRETS });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', GRAPH);
    const r = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.deepEqual([r.status, r.counts.added, r.counts.guests], ['succeeded', 2, 1]);
    const gia = (await people(h)).find((p) => p.name === 'Gia')!;
    assert.deepEqual([gia.level, gia.roles, gia.title, gia.groups], ['L4', ['agent-admin'], 'CTO', ['Ops']]);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body.find((p: any) => p.name === 'Gia').manager, 'ceo@acme.example');
    token = false;
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /did not return an access token/);
    h.secrets['vault:graph/secret'] = 'nope';
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /Microsoft sign-in answered 401 \(invalid_client\)/);
    const t = (await h.call('dara', 'POST', '/v1/tenant/identity/test')).body;
    assert.equal(t.ok, false); assert.equal(t.checks.find((c: any) => c.name === 'Directory connection').ok, false);
    h.secrets['vault:graph/secret'] = 'graph-secret'; token = true;
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/test')).body.checks.at(-1).ok, true);
  } finally { await h.close(); }
});

test('IDN-009: Google Workspace sync signs a service-account request with the key from the vault', async () => {
  let assertionOk = false; const seen: string[] = [];
  const pub = createPublicKey(gkeys.publicKey.export({ format: 'pem', type: 'spki' }));
  const google: Fetch = async (url, init) => {
    seen.push(url);
    if (url === 'https://oauth2.googleapis.com/token') {
      const f = new URLSearchParams(init!.body!); const [h, c, s] = f.get('assertion')!.split('.');
      const claims = JSON.parse(Buffer.from(c!, 'base64url').toString());
      assertionOk = verify('sha256', Buffer.from(`${h}.${c}`), pub, Buffer.from(s!, 'base64url')) && claims.sub === 'admin@acme.example' && claims.iss === 'sync@acme-proj.iam.example' && /admin.directory.user.readonly/.test(claims.scope);
      return res(200, { access_token: 'gt' });
    }
    if (init?.headers?.['authorization'] !== 'Bearer gt') return res(401, {});
    if (url.startsWith('https://admin.googleapis.com/admin/directory/v1/users?customer=my_customer&maxResults=500') && !url.includes('pageToken')) return res(200, { users: [{ id: 'u1', primaryEmail: 'ida@acme.example', name: { fullName: 'Ida' }, organizations: [{ title: 'SRE', primary: true }] }], nextPageToken: 'p2' });
    if (url.includes('pageToken=p2')) return res(200, { users: [{ id: 'u2', primaryEmail: 'jo@acme.example', suspended: true }, { id: 'u3' }] });
    if (url.includes('/groups?customer=')) return res(200, { groups: [{ id: 'gr1', name: 'Auditors', email: 'aud@acme.example' }] });
    if (url.includes('/groups/gr1/members')) return res(200, { members: [{ type: 'USER', email: 'IDA@acme.example' }, { type: 'GROUP', email: 'x@acme.example' }] });
    if (url.includes('maxResults=1')) return res(200, { users: [] });
    return res(404, {});
  };
  const h = await harness({ fetch: google, secrets: SECRETS });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', GOOGLE);
    const r = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.equal(assertionOk, true, 'the assertion is signed by the key from the vault and names the administrator');
    assert.deepEqual([r.status, r.counts.read, r.counts.guests, r.counts.added], ['succeeded', 2, 1, 1]);
    const ida = (await people(h)).find((p) => p.name === 'Ida')!;
    assert.deepEqual([ida.level, ida.roles, ida.title], ['L1', ['auditor'], 'SRE']);
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/test')).body.checks.at(-1).ok, true);
    // key problems are plain
    h.secrets['vault:google/key'] = 'not json';
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /not valid JSON/);
    h.secrets['vault:google/key'] = '{}';
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /no client_email or private_key/);
    h.secrets['vault:google/key'] = SA;
    // an answer without a token
    const noTok: Fetch = async () => res(200, {});
    const h2 = await harness({ fetch: noTok, secrets: SECRETS });
    try {
      await h2.call('dara', 'PUT', '/v1/tenant/identity', GOOGLE);
      assert.match((await h2.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /did not return an access token/);
    } finally { await h2.close(); }
  } finally { await h.close(); }
});

test('IDN-004: the test button reports plain reasons for OIDC and for each directory source', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch, secrets: SECRETS });
  try {
    const t = async (b?: unknown) => (await h.call('dara', 'POST', '/v1/tenant/identity/test', b)).body;
    assert.deepEqual((await t()).checks.map((c: any) => c.name), ['Sign-in'], 'nothing saved yet: sign-in is off');
    const good = await t(OIDC_SETTINGS);
    assert.equal(good.ok, true, JSON.stringify(good));
    assert.deepEqual(good.checks.map((c: any) => c.name), ['Discovery document', 'Signing keys (JWKS)', 'PKCE', 'Client secret', 'Redirect address']);
    assert.ok(!JSON.stringify(good).includes('the-secret'), 'the secret value is never reported');
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/test', { provider: 'oidc' })).status, 422);
    assert.equal((await t({ provider: 'saml-metadata-later' })).checks[0].message.startsWith('Cannot sign in yet'), true);
    h.secrets['vault:identity/acme'] = '';
    assert.match((await t(OIDC_SETTINGS)).checks.find((c: any) => c.name === 'Client secret').message, /not available in the vault yet/);
    h.secrets['vault:identity/acme'] = 'the-secret';
    // discovery unreachable
    const down = await harness({ fetch: async () => res(404, {}), secrets: SECRETS });
    try {
      const r = (await down.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body;
      assert.equal(r.ok, false); assert.match(r.checks[0].message, /discovery document answered 404/);
    } finally { await down.close(); }
    const throwing = await harness({ fetch: async () => { throw new Error('connection refused'); }, secrets: SECRETS });
    try { assert.match((await throwing.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body.checks[0].message, /could not be reached \(connection refused\)/); } finally { await throwing.close(); }
    const notJson = await harness({ fetch: async () => ({ status: 200, headers: { get: () => null }, json: async () => { throw new Error('x'); }, text: async () => '' }), secrets: SECRETS });
    try { assert.match((await notJson.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body.checks[0].message, /did not answer with JSON/); } finally { await notJson.close(); }
    // keys with nothing usable, and a provider without PKCE
    const odd: Fetch = async (url) => url.endsWith('openid-configuration')
      ? res(200, { issuer: ISSUER, authorization_endpoint: `${ISSUER}/a`, token_endpoint: `${ISSUER}/t`, jwks_uri: `${ISSUER}/j`, code_challenge_methods_supported: ['plain'] })
      : res(200, { keys: [{ kty: 'oct', kid: 'x' }] });
    const h4 = await harness({ fetch: odd, secrets: SECRETS });
    try {
      const r = (await h4.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body;
      assert.match(r.checks.find((c: any) => c.name === 'Signing keys (JWKS)').message, /no RS256 or ES256 key/);
      assert.match(r.checks.find((c: any) => c.name === 'PKCE').message, /does not offer PKCE S256/);
    } finally { await h4.close(); }
    const empty: Fetch = async (url) => url.endsWith('openid-configuration') ? res(200, { issuer: ISSUER, authorization_endpoint: `${ISSUER}/a`, token_endpoint: `${ISSUER}/t`, jwks_uri: `${ISSUER}/j` }) : res(200, { keys: [] });
    const h5 = await harness({ fetch: empty, secrets: SECRETS });
    try { assert.match((await h5.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body.checks[1].message, /key set is empty/); } finally { h5.close(); }
    // SCIM and Okta
    await h.call('dara', 'PUT', '/v1/tenant/identity', { ...base, directory: { kind: 'scim' } });
    assert.match((await t()).checks.find((c: any) => c.name === 'SCIM token').message, /No token yet/);
    await h.call('dara', 'POST', '/v1/tenant/identity/scim-token');
    assert.equal((await t()).ok, true);
    const okta = fakeOkta({ users: [person('ann')], groups: {} });
    const h6 = await harness({ fetch: okta.fetch, secrets: SECRETS });
    try {
      assert.equal((await h6.call('dara', 'POST', '/v1/tenant/identity/test', OKTA)).body.ok, true);
      h6.secrets['vault:okta/token'] = 'bad';
      assert.match((await h6.call('dara', 'POST', '/v1/tenant/identity/test', OKTA)).body.checks.at(-1).message, /answered 401/);
    } finally { h6.close(); }
  } finally { await h.close(); }
});
