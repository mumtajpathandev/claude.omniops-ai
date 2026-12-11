import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { identityModule } from '../src/identity/module.ts';
import { testDb } from './helpers.ts';
import { FakeIdp, NOW, OIDC_SETTINGS, harness } from './idp-fixture.ts';

test('IDN-001, IDN-012: settings are for tenant administrators, validated, audited and emailed to every tenant administrator', async () => {
  const h = await harness({ fetch: new FakeIdp().fetch });
  try {
    assert.equal((await h.call('', 'GET', '/v1/tenant/identity')).status, 401);
    for (const who of ['aisha', 'chen', 'ben', 'gita']) assert.equal((await h.call(who, 'GET', '/v1/tenant/identity')).status, 403, who);
    const denied = await h.call('chen', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
    assert.equal(denied.status, 403); assert.equal(denied.body.error.code, 'NEEDS_TENANT_ADMIN');
    assert.equal((await h.call('zoe', 'GET', '/v1/tenant/identity')).status, 200, 'the super administrator of another tenant is an administrator there');
    // an empty tenant: nothing configured, viewer by default
    const empty = (await h.call('dara', 'GET', '/v1/tenant/identity')).body;
    assert.deepEqual([empty.settings.provider, empty.settings.defaultAccess, empty.signIn.canSignIn, empty.scim.hasToken, empty.sync.lastRun], ['none', 'viewer', false, false, null]);
    // validation: secrets refused, vault references only
    const secret = await h.call('dara', 'PUT', '/v1/tenant/identity', { ...OIDC_SETTINGS, clientSecret: 'hunter2' });
    assert.equal(secret.status, 422); assert.equal(secret.body.error.code, 'INVALID_IDENTITY_SETTINGS'); assert.match(secret.body.error.message, /vault/);
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', { ...OIDC_SETTINGS, clientSecretRef: 'plain-text' })).status, 422);
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', 'nope')).status, 422);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity')).body.settings.provider, 'none', 'a refused change saves nothing');
    // a valid change
    const put = await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS);
    assert.equal(put.status, 200);
    assert.deepEqual([put.body.settings.provider, put.body.signIn.canSignIn, put.body.settings.updatedBy, put.body.settings.updatedAt], ['oidc', true, 'dara', new Date(NOW).toISOString()]);
    assert.equal(put.body.signIn.redirectUri, 'https://app.example/auth/callback');
    assert.ok(!JSON.stringify(put.body).includes('the-secret'));
    await h.app.idle();
    const entry = (await h.db.listAudit('acme')).find((e) => e.action === 'tenant.identity-config')!;
    assert.equal(entry.actor, 'dara'); assert.match(entry.detail, /Sign-in: oidc \(idp.acme.example\)\. Directory: none\. Domains: acme.example\. Group rows: 3/);
    assert.ok(!entry.detail.includes('vault:'), 'the audit text carries no credential reference either');
    const mails = h.box.sent.filter((m) => /identity config/.test(m.subject));
    assert.deepEqual(mails.map((m) => m.to).sort(), ['dara@acme.example', 'elena@acme.example', 'farid@acme.example'], 'every tenant administrator and the super administrator (NTF-010)');
    assert.match(mails[0]!.body, /dara did/);
    assert.equal(h.box.sent.filter((m) => m.to.endsWith('globex.example')).length, 0);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/nowhere')).status, 404);
    assert.equal((await h.call('dara', 'DELETE', '/v1/tenant/identity')).status, 404);
  } finally { await h.close(); }
});

test('ARC-007: one domain belongs to one organisation; each tenant has its own settings', async () => {
  const h = await harness({ fetch: new FakeIdp().fetch });
  try {
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS)).status, 200);
    const clash = await h.call('zoe', 'PUT', '/v1/tenant/identity', { allowedEmailDomains: ['ACME.example'] });
    assert.equal(clash.status, 409); assert.equal(clash.body.error.code, 'DOMAIN_IN_USE');
    assert.equal((await h.call('zoe', 'PUT', '/v1/tenant/identity', { allowedEmailDomains: ['globex.example'], groupMapping: [{ group: 'x', level: 'L5' }] })).status, 200);
    assert.equal((await h.call('zoe', 'GET', '/v1/tenant/identity')).body.settings.allowedEmailDomains[0], 'globex.example');
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity')).body.settings.groupMapping.length, 3);
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS)).status, 200, 'saving your own domain again is fine');
  } finally { await h.close(); }
});

test('ROL-012: giving the tenant administrator role through a group is handing out an administrator role, so only the super administrator may', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch });
  try {
    const withAdmin = { ...OIDC_SETTINGS, groupMapping: [...OIDC_SETTINGS.groupMapping, { group: 'it-admins', role: 'tenant-admin' }] };
    const no = await h.call('dara', 'PUT', '/v1/tenant/identity', withAdmin);
    assert.equal(no.status, 403); assert.equal(no.body.error.code, 'NEEDS_SUPER_ADMIN');
    assert.equal((await h.call('elena', 'PUT', '/v1/tenant/identity', withAdmin)).status, 200);
    // a tenant administrator may keep editing everything else while the row stays as it is
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', { ...withAdmin, allowedEmailDomains: ['acme.example', 'corp.acme.example'] })).status, 200);
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', { ...withAdmin, groupMapping: withAdmin.groupMapping.slice(0, 3) })).status, 403, 'removing it is also a super administrator decision');
    // and the group does give the role at sign-in
    idp.o.claims = (b) => ({ ...b, groups: ['it-admins'] });
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ivy@acme.example' });
    const code = idp.authorize(s.body.authorizationUrl, 'ivy@acme.example');
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
    assert.deepEqual(cb.body.person.roles, ['tenant-admin']);
    const asIvy = { authorization: `Bearer ${cb.body.token}` };
    assert.equal((await h.call('', 'GET', '/v1/tenant/identity', undefined, asIvy)).status, 200, 'the group-given administrator can open the settings');
  } finally { await h.close(); }
});

test('IDN-005: without the identity module none of it exists; with it, a person another instance signed in is recognised with their level', async () => {
  const bare = createApp({ router: testDb().router, directory: devDirectory(), connectorFor: () => new SimConnector() });
  await new Promise<void>((r) => bare.server.listen(0, () => r()));
  const a = bare.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  try {
    assert.equal((await fetch(`${base}/scim/v2/Users`)).status, 401, 'no module: not a SCIM endpoint, and no principal either');
    assert.equal((await fetch(`${base}/v1/tenant/identity`, { headers: { 'x-principal': 'dara' } })).status, 404);
    assert.equal(bare.identity, undefined);
  } finally { bare.server.close(); }

  const idp = new FakeIdp(); const { router, db } = testDb();
  const mk = () => createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector(), clock: { now: () => NOW }, secret: () => 'the-secret',
    identity: identityModule({ fetch: idp.fetch, sessionSecret: 'k'.repeat(40), redirectUri: 'https://app.example/auth/callback' }) });
  const one = mk(); const two = mk(); // two instances behind one database
  for (const app of [one, two]) await new Promise<void>((r) => app.server.listen(0, () => r()));
  const url = (app: ReturnType<typeof mk>) => { const x = app.server.address(); return `http://127.0.0.1:${typeof x === 'object' && x ? x.port : 0}`; };
  const post = (app: ReturnType<typeof mk>, path: string, body: unknown, headers: Record<string, string> = {}) => fetch(url(app) + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
  try {
    await db.putConfig('acme', 'identity-settings', { ...OIDC_SETTINGS, defaultAccess: 'viewer' });
    const s = await post(one, '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const code = idp.authorize(s.body.authorizationUrl, 'ada@acme.example');
    const cb = await post(one, '/v1/auth/oidc/callback', { state: s.body.state, code });
    assert.equal(cb.status, 200);
    // the second instance has never seen Ada; the database and the shared session secret are enough
    const r = await fetch(`${url(two)}/v1/types`, { headers: { authorization: `Bearer ${cb.body.token}` } });
    assert.equal(r.status, 200);
    const denied = await post(two, '/v1/types', { name: 'X', fieldLines: 'a: Text' }, { authorization: `Bearer ${cb.body.token}` });
    assert.equal(denied.status, 403, 'L3 from the group table, not L5');
    assert.equal((await two.identity!.identify('acme:ada@acme.example'))!.level, 'L3');
    assert.equal(await two.identity!.identify('acme:nobody'), undefined);
    assert.equal(await two.identity!.identify('nocolon'), undefined);
    assert.equal(await two.identity!.identify('globex:ada@acme.example'), undefined, 'the tenant in the id decides where to look');
    // a restart re-loads everyone still active into the directory
    const three = mk(); await three.ready; assert.equal((await fetch(`${url(one)}/v1/health`)).status, 200);
    assert.equal((await three.identity!.identify('acme:ada@acme.example'))!.tenantId, 'acme');
  } finally { one.server.close(); two.server.close(); await db.close(); }
});
