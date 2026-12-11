import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Fetch } from '../src/identity/http.ts';
import { verifyIdToken } from '../src/identity/jwt.ts';
import { FakeIdp, ISSUER, NOW, OIDC_SETTINGS, harness, makeKeys, res, signJwt } from './idp-fixture.ts';

const E = 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User';
const base = { provider: 'none', allowedEmailDomains: ['acme.example'], groupMapping: [{ group: 'Engineers', level: 'L3' }] };

async function login(h: Awaited<ReturnType<typeof harness>>, idp: FakeIdp, email = 'ada@acme.example') {
  const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const code = idp.authorize(s.body.authorizationUrl, email);
  return h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
}

test('IDN-005: providers that use HTTP Basic client authentication, odd endpoints and bad token responses', async () => {
  const basic = new FakeIdp({ discovery: { issuer: ISSUER, authorization_endpoint: `${ISSUER}/authorize?tenant=acme`, token_endpoint: `${ISSUER}/token`, jwks_uri: `${ISSUER}/jwks`, token_endpoint_auth_methods_supported: ['client_secret_basic'] } });
  let h = await harness({ fetch: basic.fetch });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { tenant: 'acme' });
    assert.match(s.body.authorizationUrl, /authorize\?tenant=acme&response_type=code/);
    assert.equal((await login(h, basic)).status, 200, 'Basic authentication reached the token endpoint');
  } finally { await h.close(); }

  const noToken = new FakeIdp({ noIdToken: true }); h = await harness({ fetch: noToken.fetch });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
    const r = await login(h, noToken);
    assert.equal(r.status, 502); assert.match(r.body.error.message, /did not return an ID token/);
  } finally { await h.close(); }

  for (const [name, tokenAnswer, re] of [
    ['not JSON', async () => ({ status: 200, headers: { get: () => null }, json: async () => { throw new Error('x'); }, text: async () => '' }), /did not answer with JSON/],
    ['an error without JSON', async () => ({ status: 502, headers: { get: () => null }, json: async () => { throw new Error('x'); }, text: async () => '' }), /answered 502\./],
    ['a network error', async () => { throw new Error('reset'); }, /could not be reached \(reset\)/],
  ] as const) {
    const idp = new FakeIdp();
    const f: Fetch = (url, init) => (url.endsWith('/token') ? (tokenAnswer as () => Promise<never>)() : idp.fetch(url, init));
    const hh = await harness({ fetch: f });
    try {
      await hh.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
      const r = await login(hh, idp);
      assert.equal(r.status, 502, name); assert.match(r.body.error.message, re, name);
    } finally { await hh.close(); }
  }
  // two attempts in a row: the second start keeps the first's pending state; a malformed published key is not a match
  const idp = new FakeIdp(); h = await harness({ fetch: idp.fetch });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
    await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'a@acme.example' }); await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'b@acme.example' });
    assert.equal((await h.db.listConfigByPrefix('acme', 'oidc-pending:')).length, 2);
    const k = makeKeys();
    const claims = { iss: ISSUER, aud: 'omniops-client', sub: 's', iat: NOW / 1000, exp: NOW / 1000 + 600, nonce: 'n' };
    const t = signJwt('RS256', k.rsa.priv, claims, { kid: 'rsa-1' });
    assert.equal(verifyIdToken(t, { jwks: [{ ...k.rsa.jwk, n: undefined } as never], issuer: ISSUER, audience: 'omniops-client', nonce: 'n', nowSec: NOW / 1000 }).ok, false);
    // one usable key reads in the singular; people with no email or title list cleanly
    const one: Fetch = async (url, init) => (url.endsWith('/jwks') ? res(200, { keys: [k.rsa.jwk] }) : idp.fetch(url, init));
    const h2 = await harness({ fetch: one });
    try {
      const r = (await h2.call('dara', 'POST', '/v1/tenant/identity/test', OIDC_SETTINGS)).body;
      assert.match(r.checks.find((c: any) => c.name === 'Signing keys (JWKS)').message, /1 usable RS256 or ES256 key published/);
    } finally { await h2.close(); }
  } finally { await h.close(); }
});

test('IDN-007: SCIM edge cases identity providers produce', async () => {
  const h = await harness({ fetch: new FakeIdp().fetch });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', { ...base, directory: { kind: 'scim' } });
    const token = (await h.call('dara', 'POST', '/v1/tenant/identity/scim-token')).body.token;
    const scim = (m: string, p: string, b?: unknown) => h.call('', m, `/scim/v2${p}`, b, { authorization: `Bearer ${token}` });
    const ops = (id: string, o: unknown[]) => scim('PATCH', `/Users/${id}`, { Operations: o });

    assert.equal((await scim('GET', '/Users?startIndex=abc&count=x')).body.startIndex, 1);
    // several emails with none marked primary: the first is used
    const u = await scim('POST', '/Users', { userName: 'one', emails: [{ value: 'first@acme.example' }, { value: 'second@acme.example' }], displayName: 'One' });
    assert.equal(u.body.emails[0].value, 'first@acme.example');
    const id = u.body.id;
    // a user without an email keeps working through PATCH
    const plain = await scim('POST', '/Users', { userName: 'plain', displayName: 'Plain' });
    assert.equal((await ops('plain', [{ op: 'replace', path: 'title', value: 'Clerk' }])).body.title, 'Clerk');
    assert.equal(plain.body.emails, undefined);
    // managers: by id, by an id nobody has, and empty
    const mgr = (v: unknown) => scim('PUT', `/Users/${id}`, { userName: 'one', emails: [{ value: 'first@acme.example' }], [E]: { manager: v } });
    assert.equal((await mgr({ value: 'plain' })).body[E].manager.displayName, 'plain');
    assert.equal((await mgr({ value: 'ghost-id' })).body[E].manager.displayName, 'ghost-id');
    assert.equal((await mgr({})).body[E].manager, undefined);
    assert.equal((await mgr({ displayName: 'Named Boss' })).body[E].manager.displayName, 'Named Boss');
    // null title and department clear them; a replace that carries a manager object
    assert.equal((await scim('PUT', `/Users/${id}`, { userName: 'one', title: null, [E]: { department: null } })).body.title, undefined);
    assert.equal((await ops(id, [{ op: 'replace', path: `${E}:manager`, value: { value: 'plain' } }])).body[E].manager.displayName, 'plain');
    assert.equal((await ops(id, [{ op: 'remove', path: 'active' }])).body.active, false, 'removing active is switching it off');
    assert.equal((await ops(id, [{ path: 'active', value: true }])).status, 400, 'an operation with no verb');
    assert.equal((await scim('PUT', `/Users/${id}`, { userName: 'one', active: 'maybe' })).status, 400);
    assert.equal((await scim('PUT', `/Users/${id}`, { userName: 'one', emails: [{ value: 'first@acme.example' }], active: true })).body.active, true);

    // groups: members who have left are skipped; a person with no email can be in a group; bodies without members
    const g = await scim('POST', '/Groups', { displayName: 'Engineers', members: [{ value: 'plain' }, { value: id }] });
    assert.equal(g.status, 201);
    assert.equal(((await h.db.getConfig('acme', 'idp-person:plain')) as { level: string } | null)!.level, 'L3');
    await ops('plain', [{ op: 'replace', path: 'active', value: false }]);
    const empty = await scim('POST', '/Groups', { displayName: 'Nobody', members: 'x' });
    assert.deepEqual(empty.body.members, []);
    const gid = g.body.id;
    const gp = (o: unknown[]) => scim('PATCH', `/Groups/${gid}`, { Operations: o });
    assert.equal((await gp([{ path: 'members', value: [] }])).status, 400, 'an operation with no verb');
    assert.equal((await gp([{ op: 'remove', path: 'members', value: [{}, { value: id }] }])).body.members.length, 1, 'entries without a value are ignored');
    assert.equal((await gp([{ op: 'add', path: 'members', value: [{ value: id }] }, { op: 'replace', value: { displayName: 'x' } }])).status, 200);
    assert.equal((await scim('GET', `/Groups?startIndex=1&count=1`)).body.Resources.length, 1);
    // people list shows people with no email, title, department or manager as null
    const list = (await h.call('dara', 'GET', '/v1/tenant/identity/people')).body;
    const p = list.find((x: any) => x.id === 'acme:plain');
    assert.deepEqual([p.email, p.department, p.manager, p.active], [null, null, null, false]);
  } finally { await h.close(); }
});

type U = Record<string, any>;
test('IDN-009: sparse and unusual provider answers are read safely', async () => {
  // Okta: a person with a login but no email, a record with no login, a group with no name, non-array answers
  const okta = (users: unknown, groups: unknown, members: unknown): Fetch => async (url) => {
    if (url.includes('/groups/')) return res(200, members);
    if (url.includes('/groups?')) return res(200, groups);
    return res(200, users);
  };
  const OKTA = { ...base, directory: { kind: 'okta', orgUrl: 'https://acme.okta.com', apiTokenRef: 'vault:okta/token' } };
  const secrets = { 'vault:okta/token': 't', 'vault:g/key': '', 'vault:graph/secret': 's' };
  let h = await harness({ fetch: okta([{ id: 'a', status: 'ACTIVE', profile: { login: 'nomail@acme.example' } }, { id: 'b', status: 'ACTIVE', profile: {} }], [{ id: 'g1', profile: {} }, { id: 'g2', profile: { name: 'Engineers' } }], [{ id: 'a' }]), secrets });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OKTA);
    const r = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.deepEqual([r.status, r.counts.added, r.counts.guests], ['succeeded', 1, 1]);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body[0].level, 'L3');
    const again = (await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body;
    assert.equal(again.counts.unchanged, 1);
  } finally { await h.close(); }
  h = await harness({ fetch: okta('not a list', 'nope', 'nope'), secrets });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', OKTA);
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.counts.read, 0);
  } finally { await h.close(); }

  // Graph: pages with no value list; a probe that finds a user
  const GRAPH = { ...base, directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientId: 'app', clientSecretRef: 'vault:graph/secret' } };
  const graph = (probe: U): Fetch => async (url) => {
    if (url.includes('oauth2')) return res(200, { access_token: 'at' });
    if (url.includes('$top=1&')) return res(200, probe);
    return res(200, {});
  };
  h = await harness({ fetch: graph({ value: [{ id: 'x' }] }), secrets });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', GRAPH);
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.counts.read, 0);
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/test')).body.checks.at(-1).message, /read a user/);
    delete h.secrets['vault:graph/secret'];
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /Microsoft client secret \(vault:graph\/secret\) is not available/);
  } finally { await h.close(); }

  // Google: groups without a name, users and groups missing from the answer, a key that is not in the vault
  const GOOGLE = { ...base, directory: { kind: 'google-workspace', customerId: 'C01abc', adminEmail: 'admin@acme.example', serviceAccountRef: 'vault:g/key' } };
  h = await harness({ fetch: async () => res(200, {}), secrets });
  try {
    await h.call('dara', 'PUT', '/v1/tenant/identity', GOOGLE);
    assert.match((await h.call('dara', 'POST', '/v1/tenant/identity/sync')).body.errors[0], /Google service account key \(vault:g\/key\) is not available/);
  } finally { await h.close(); }
});
