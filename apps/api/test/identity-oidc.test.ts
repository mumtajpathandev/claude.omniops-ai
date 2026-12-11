import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSession, signSession, verifyIdToken, type Jwk } from '../src/identity/jwt.ts';
import { FakeIdp, ISSUER, NOW, OIDC_SETTINGS, b64, harness, makeKeys, signJwt, type Harness } from './idp-fixture.ts';

const claims = (o: Record<string, unknown> = {}) => ({ iss: ISSUER, aud: 'omniops-client', sub: 's1', iat: NOW / 1000, exp: NOW / 1000 + 600, nonce: 'n1', ...o });
const opts = (jwks: Jwk[], o: Record<string, unknown> = {}) => ({ jwks, issuer: ISSUER, audience: 'omniops-client', nonce: 'n1', nowSec: NOW / 1000, ...o });

test('IDN-006: ID token verification accepts RS256 and ES256 and refuses every other kind of token', () => {
  const k = makeKeys(); const jwks = [k.rsa.jwk, k.ec.jwk];
  const why = (t: string, o = {}) => { const r = verifyIdToken(t, opts(jwks, o)); assert.equal(r.ok, false); return r.ok ? '' : r.code; };
  assert.equal(verifyIdToken(signJwt('RS256', k.rsa.priv, claims(), { kid: 'rsa-1' }), opts(jwks)).ok, true);
  assert.equal(verifyIdToken(signJwt('ES256', k.ec.priv, claims(), { kid: 'ec-1' }), opts(jwks)).ok, true);
  assert.equal(verifyIdToken(signJwt('RS256', k.rsa.priv, claims()), opts(jwks)).ok, true, 'no kid: any matching key is tried');
  const other = makeKeys();
  assert.equal(why(signJwt('RS256', other.rsa.priv, claims(), { kid: 'rsa-1' })), 'BAD_SIGNATURE');
  assert.equal(why(signJwt('ES256', other.ec.priv, claims(), { kid: 'ec-1' })), 'BAD_SIGNATURE');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims(), { kid: 'unknown' })), 'NO_KEY');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ iss: 'https://evil.example' }), { kid: 'rsa-1' })), 'BAD_ISSUER');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ aud: 'someone-else' }), { kid: 'rsa-1' })), 'BAD_AUDIENCE');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ aud: ['omniops-client', 'other'] }), { kid: 'rsa-1' })), 'BAD_AUDIENCE', 'several audiences need azp');
  assert.equal(verifyIdToken(signJwt('RS256', k.rsa.priv, claims({ aud: ['omniops-client', 'other'], azp: 'omniops-client' }), { kid: 'rsa-1' }), opts(jwks)).ok, true);
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ exp: NOW / 1000 - 3600 }), { kid: 'rsa-1' })), 'EXPIRED');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ exp: 'soon' }), { kid: 'rsa-1' })), 'EXPIRED');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ nbf: NOW / 1000 + 3600 }), { kid: 'rsa-1' })), 'NOT_YET_VALID');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ iat: NOW / 1000 + 3600 }), { kid: 'rsa-1' })), 'NOT_YET_VALID');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ nonce: 'replayed' }), { kid: 'rsa-1' })), 'BAD_NONCE');
  assert.equal(why(signJwt('RS256', k.rsa.priv, claims({ sub: '' }), { kid: 'rsa-1' })), 'NO_SUBJECT');
  assert.equal(why('a.b'), 'MALFORMED');
  assert.equal(why('a.b.c'), 'MALFORMED');
  assert.equal(why(`${b64('[]')}.${b64('null')}.x`), 'MALFORMED');
  const none = `${b64(JSON.stringify({ alg: 'none' }))}.${b64(JSON.stringify(claims()))}.x`;
  assert.equal(why(none), 'ALG_NOT_ALLOWED');
  const hs = `${b64(JSON.stringify({ alg: 'HS256' }))}.${b64(JSON.stringify(claims()))}.x`;
  assert.equal(why(hs), 'ALG_NOT_ALLOWED');
  // an ES256 token with a signature of the wrong length, and keys of the wrong type or curve
  const h = b64(JSON.stringify({ alg: 'ES256', kid: 'ec-1' })); const c = b64(JSON.stringify(claims()));
  assert.equal(why(`${h}.${c}.${b64('short')}`), 'BAD_SIGNATURE');
  assert.equal(verifyIdToken(signJwt('ES256', k.ec.priv, claims(), { kid: 'rsa-1' }), opts([k.rsa.jwk])).ok, false, 'an RSA key never verifies ES256');
  assert.equal(why(signJwt('ES256', k.ec.priv, claims(), { kid: 'ec-1' }).replace(/\.[^.]+$/, '.' + b64(new Uint8Array(64)))), 'BAD_SIGNATURE');
  assert.equal(verifyIdToken(signJwt('RS256', k.rsa.priv, claims(), { kid: 'rsa-1' }), opts([{ ...k.rsa.jwk, n: 'AQAB' }])).ok, false, 'a malformed published key is not a match');
  assert.equal(verifyIdToken(signJwt('ES256', k.ec.priv, claims(), { kid: 'ec-1' }), opts([{ ...k.ec.jwk, crv: 'P-384' }])).ok, false);
});

test('IDN-005: session tokens are signed, expire and cannot be altered', () => {
  const secret = 's'.repeat(40);
  const t = signSession(secret, { sub: 'acme:ada@acme.example', iat: 100, exp: 200 });
  assert.equal(readSession(secret, t, 150)?.sub, 'acme:ada@acme.example');
  assert.equal(readSession(secret, t, 200), null, 'expired');
  assert.equal(readSession('t'.repeat(40), t, 150), null, 'another secret');
  const [a, , c] = t.split('.');
  assert.equal(readSession(secret, `${a}.${b64(JSON.stringify({ sub: 'acme:boss', exp: 999, iat: 1 }))}.${c}`, 150), null, 'edited payload');
  assert.equal(readSession(secret, 'omni1.x', 150), null);
  assert.equal(readSession(secret, 'other.x.y', 150), null);
  const forged = signSession(secret, { sub: 1 as unknown as string, iat: 1, exp: 999 });
  assert.equal(readSession(secret, forged, 150), null, 'a payload with no subject is refused');
  assert.equal(readSession(secret, `omni1.${b64('{bad')}.${c}`, 150), null);
});

async function setup(idp: FakeIdp, extra: { secrets?: Record<string, string> } = {}): Promise<Harness> {
  const h = await harness({ fetch: idp.fetch, ...extra });
  assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', OIDC_SETTINGS)).status, 200);
  return h;
}
async function login(h: Harness, idp: FakeIdp, email: string, start: Record<string, unknown> = { email }): Promise<{ status: number; body: any }> {
  const s = await h.call('', 'POST', '/v1/auth/oidc/start', start);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const code = idp.authorize(s.body.authorizationUrl, email);
  return h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
}
const as = (token: string) => ({ authorization: `Bearer ${token}` });

test('IDN-005, ROL-014: sign-in with PKCE, state and nonce; tenant chosen by email domain; first sight makes a person with the access the groups give', async () => {
  const idp = new FakeIdp(); const h = await setup(idp);
  try {
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'Ada@Acme.example' });
    const u = new URL(s.body.authorizationUrl);
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(u.searchParams.get('client_id'), 'omniops-client');
    assert.equal(u.searchParams.get('redirect_uri'), 'https://app.example/auth/callback');
    assert.equal(u.searchParams.get('login_hint'), 'ada@acme.example');
    assert.ok(u.searchParams.get('state') && u.searchParams.get('nonce') && u.searchParams.get('code_challenge'));
    assert.equal(s.body.expiresInSeconds, 600);
    const code = idp.authorize(s.body.authorizationUrl, 'ada@acme.example');
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
    assert.equal(cb.status, 200, JSON.stringify(cb.body));
    assert.equal(cb.body.person.level, 'L3', 'group eng maps to L3');
    assert.equal(cb.body.person.id, 'acme:ada@acme.example');
    assert.equal(cb.body.tokenType, 'Bearer');
    // the token is the session: it reads, and L3 cannot do L5 things
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, as(cb.body.token))).status, 200);
    assert.equal((await h.call('', 'POST', '/v1/types', { name: 'X', fieldLines: 'Name: Text' }, as(cb.body.token))).status, 403);
    assert.equal((await h.call('', 'GET', '/v1/tenant/identity', undefined, as(cb.body.token))).status, 403, 'not a tenant administrator');
    // the same by tenant slug, and a person no group mentions is a viewer
    idp.o.claims = (b) => ({ ...b, groups: ['nobody-cares'], name: undefined });
    const second = await login(h, idp, 'newbie@acme.example', { tenant: 'acme' });
    assert.equal(second.status, 200, JSON.stringify(second.body));
    assert.deepEqual([second.body.person.level, second.body.person.roles, second.body.person.viewerByDefault], ['L1', [], true]);
    assert.equal(second.body.person.name, 'newbie@acme.example', 'no name claim: the email is shown');
    assert.equal((await h.call('', 'POST', '/v1/types', { name: 'X', fieldLines: 'Name: Text' }, as(second.body.token))).status, 403);
    // no groups claim at all leaves groups alone; a person is audited as signed in
    idp.o.claims = (b) => { const { groups: _g, ...rest } = b; return rest; };
    assert.equal((await login(h, idp, 'ada@acme.example')).body.person.level, 'L3', 'the claim was absent, so the earlier groups stand');
    assert.ok((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body.some((p: any) => p.id === 'acme:ada@acme.example' && p.lastSignInAt));
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'identity.sign-in' && e.actor === 'acme:ada@acme.example'));
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'identity.joiner'));
    // groups as a single string
    idp.o.claims = (b) => ({ ...b, groups: 'auditors' });
    assert.deepEqual((await login(h, idp, 'str@acme.example')).body.person.roles, ['auditor']);
  } finally { await h.close(); }
});

test('ROL-015: a group never lowers a role a tenant administrator gave; roles a group gave go when the group does', async () => {
  const idp = new FakeIdp(); const h = await setup(idp);
  try {
    idp.o.claims = (b) => ({ ...b, groups: ['platform-owners', 'auditors'] });
    const first = await login(h, idp, 'pat@acme.example');
    assert.deepEqual([first.body.person.level, first.body.person.roles], ['L5', ['auditor', 'mcp-dashboard-admin']]);
    // a tenant administrator gives auditor by hand (and mcp-dashboard-admin is group-given only)
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/roles', { userId: 'acme:pat@acme.example', role: 'auditor' })).status, 201);
    idp.o.claims = (b) => ({ ...b, groups: [] });
    const again = await login(h, idp, 'pat@acme.example');
    assert.deepEqual([again.body.person.level, again.body.person.roles], ['L1', ['auditor']], 'level follows the groups; the hand-given role stays; the group-given one is removed');
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'identity.access-changed' && /Roles removed because the group no longer applies: mcp-dashboard-admin/.test(e.detail)));
    // idempotent: signing in again with the same groups changes nothing
    const count = async () => (await h.db.listAudit('acme')).length;
    const n = await count();
    await login(h, idp, 'pat@acme.example');
    assert.equal(await count() - n, 1, 'only the sign-in itself is audited; no access changed');
    // changing the table re-checks everyone at once
    idp.o.claims = (b) => ({ ...b, groups: ['eng'] });
    assert.equal((await login(h, idp, 'pat@acme.example')).body.person.level, 'L3');
    const put = await h.call('dara', 'PUT', '/v1/tenant/identity', { ...OIDC_SETTINGS, groupMapping: [] });
    assert.equal(put.status, 200);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body.find((p: any) => p.name === 'Ada Lovelace').level, 'L1', 'no group rows: everyone is a viewer again');
  } finally { await h.close(); }
});

test('IDN-006: sign-in failures, each refused with a plain reason', async () => {
  const keys = makeKeys();
  const cases: [string, Record<string, unknown>, number, RegExp, string][] = [
    ['bad signature', { signWith: makeKeys().rsa.priv }, 401, /signature/, 'TOKEN_BAD_SIGNATURE'],
    ['wrong audience', { claims: (b: any) => ({ ...b, aud: 'another-app' }) }, 401, /different application/, 'TOKEN_BAD_AUDIENCE'],
    ['expired', { claims: (b: any) => ({ ...b, exp: NOW / 1000 - 7200 }) }, 401, /expired/, 'TOKEN_EXPIRED'],
    ['nonce from another attempt', { claims: (b: any) => ({ ...b, nonce: 'from-an-older-attempt' }) }, 401, /nonce/, 'TOKEN_BAD_NONCE'],
    ['wrong issuer', { claims: (b: any) => ({ ...b, iss: 'https://evil.example' }) }, 401, /different identity provider/, 'TOKEN_BAD_ISSUER'],
    ['wrong tenant domain', { claims: (b: any) => ({ ...b, email: 'mallory@other.example' }) }, 403, /domain/, 'WRONG_DOMAIN'],
    ['no email', { claims: (b: any) => ({ ...b, email: undefined }) }, 401, /email/, 'NO_EMAIL'],
    ['unverified email', { claims: (b: any) => ({ ...b, email_verified: false }) }, 401, /not verified/, 'NO_EMAIL'],
    ['token endpoint refuses', { tokenStatus: 500 }, 502, /answered 500/, 'IDP_ERROR'],
  ];
  for (const [name, o, status, re, code] of cases) {
    const idp = new FakeIdp({ keys, ...o } as never); const h = await setup(idp);
    try {
      const r = await login(h, idp, 'ada@acme.example');
      assert.equal(r.status, status, `${name}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error.code, code, name);
      assert.match(r.body.error.message, re, name);
      assert.equal(r.body.token, undefined, name);
      assert.equal((await h.db.listConfigByPrefix('acme', 'idp-person:')).length, 0, `${name}: nobody was created`);
    } finally { await h.close(); }
  }
  // preferred_username as the email, and the algorithm ES256
  const idp = new FakeIdp({ keys, alg: 'ES256', claims: (b: any) => ({ ...b, email: undefined, preferred_username: 'Eve@acme.example' }) }); const h = await setup(idp);
  try { assert.equal((await login(h, idp, 'eve@acme.example')).body.person.email, 'eve@acme.example'); } finally { await h.close(); }
});

test('IDN-006: a state works once (replay), expires, and an unknown one is refused', async () => {
  const idp = new FakeIdp(); const h = await setup(idp);
  try {
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const code = idp.authorize(s.body.authorizationUrl, 'ada@acme.example');
    assert.equal((await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code })).status, 200);
    const replay = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
    assert.equal(replay.status, 400); assert.equal(replay.body.error.code, 'LOGIN_UNKNOWN');
    assert.equal((await h.call('', 'POST', '/v1/auth/oidc/callback', { state: 'made-up', code: 'x' })).body.error.code, 'LOGIN_UNKNOWN');
    assert.equal((await h.call('', 'POST', '/v1/auth/oidc/callback', {})).status, 400);
    const slow = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const c2 = idp.authorize(slow.body.authorizationUrl, 'ada@acme.example');
    h.clock.t += 11 * 60_000;
    const late = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: slow.body.state, code: c2 });
    assert.equal(late.body.error.code, 'LOGIN_EXPIRED');
    // an expired attempt is cleaned up by the next start
    await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    assert.equal((await h.db.listConfigByPrefix('acme', 'oidc-pending:')).length, 1);
  } finally { await h.close(); }
});

test('IDN-005: start refuses what cannot sign in, and says why', async () => {
  const idp = new FakeIdp(); const h = await setup(idp);
  try {
    const post = (b: unknown) => h.call('', 'POST', '/v1/auth/oidc/start', b);
    assert.equal((await post({ email: 'x@unknown.example' })).body.error.code, 'NO_SSO');
    assert.equal((await post({})).body.error.code, 'NO_SSO');
    assert.equal((await post({ tenant: 'nowhere' })).body.error.code, 'NO_SSO');
    assert.equal((await post({ tenant: 'acme', email: 'x@other.example' })).body.error.code, 'WRONG_DOMAIN');
    // two tenants claiming one domain (cannot happen through the API) is refused rather than guessed
    await h.db.putConfig('globex', 'identity-settings', { ...OIDC_SETTINGS, defaultAccess: 'viewer' });
    assert.equal((await post({ email: 'x@acme.example' })).body.error.code, 'AMBIGUOUS_DOMAIN');
    await h.db.putConfig('globex', 'identity-settings', { provider: 'none', allowedEmailDomains: [], groupMapping: [], defaultAccess: 'viewer', directory: { kind: 'none', syncIntervalMinutes: 60 } });
    // SAML is stored but cannot sign anyone in yet
    assert.equal((await h.call('zoe', 'PUT', '/v1/tenant/identity', { provider: 'saml-metadata-later', samlMetadataUrl: 'https://idp.globex.example/metadata', allowedEmailDomains: ['globex.example'] })).status, 200);
    const saml = await post({ tenant: 'globex' });
    assert.equal(saml.status, 409); assert.match(saml.body.error.message, /cannot sign anyone in yet/);
    const view = (await h.call('zoe', 'GET', '/v1/tenant/identity')).body;
    assert.equal(view.signIn.canSignIn, false); assert.match(view.signIn.note, /Cannot sign in yet/);
    // the identity provider is down or names another issuer
    const down = new FakeIdp({ discovery: { issuer: 'https://someone.else', authorization_endpoint: `${ISSUER}/a`, token_endpoint: `${ISSUER}/t`, jwks_uri: `${ISSUER}/j` } });
    const h2 = await setup(down);
    try {
      const r = await h2.call('', 'POST', '/v1/auth/oidc/start', { email: 'a@acme.example' });
      assert.equal(r.status, 502); assert.match(r.body.error.message, /different issuer/);
    } finally { await h2.close(); }
    const h3 = await setup(new FakeIdp({ discovery: { issuer: ISSUER, authorization_endpoint: 'http://insecure.example/a', token_endpoint: `${ISSUER}/t`, jwks_uri: `${ISSUER}/j` } }));
    try { assert.match((await h3.call('', 'POST', '/v1/auth/oidc/start', { email: 'a@acme.example' })).body.error.message, /authorization_endpoint/); } finally { await h3.close(); }
  } finally { await h.close(); }
});

test('SEC-005: with no client secret in the vault nobody signs in, and the administrator is told which reference; settings turned off later are honoured', async () => {
  const idp = new FakeIdp(); const h = await setup(idp, { secrets: {} });
  try {
    const r = await login(h, idp, 'ada@acme.example');
    assert.equal(r.status, 503); assert.match(r.body.error.message, /vault:identity\/acme/);
    // started, then switched off before the callback
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    await h.call('dara', 'PUT', '/v1/tenant/identity', { provider: 'none' });
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code: 'c' });
    assert.equal(cb.body.error.code, 'SSO_NOT_AVAILABLE');
    await h.db.deleteConfig('acme', 'identity-settings');
    const s2 = await h.call('', 'POST', '/v1/auth/oidc/start', { tenant: 'acme' });
    assert.equal(s2.status, 404);
  } finally { await h.close(); }
  // settings deleted between start and callback
  const h2 = await setup(new FakeIdp());
  try {
    const s = await h2.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    await h2.db.deleteConfig('acme', 'identity-settings');
    assert.equal((await h2.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code: 'c' })).body.error.code, 'SSO_NOT_AVAILABLE');
  } finally { await h2.close(); }
});

test('SEC-001: the development login stays behind its guard; with it off only a signed session works', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch, devLogin: false });
  try {
    assert.equal((await h.call('dara', 'GET', '/v1/types')).status, 401, 'the x-principal header is ignored when the development login is off');
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, { authorization: 'Bearer omni1.fake.fake' })).status, 401);
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, { authorization: 'Basic abc' })).status, 401);
    assert.equal((await h.call('', 'GET', '/v1/health')).status, 200);
    await h.db.putConfig('acme', 'identity-settings', { ...OIDC_SETTINGS, defaultAccess: 'viewer' });
    const r = await login(h, idp, 'ada@acme.example');
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, as(r.body.token))).status, 200);
    h.clock.t += 9 * 3600_000;
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, as(r.body.token))).status, 401, 'the session expired');
  } finally { await h.close(); }
  const { identityModule } = await import('../src/identity/module.ts');
  assert.throws(() => identityModule({ fetch: idp.fetch, sessionSecret: 'short', redirectUri: 'x' }), /32 characters/);
});
