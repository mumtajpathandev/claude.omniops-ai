import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Browser, P, START, T, signedIn, startApp, type Running } from './web-helpers.ts';
import { parseCookies, cookieHeader, sameOrigin, clientIp, isHttps, Throttle } from '../src/sessions.ts';
import { PLATFORM_TENANT, findAccount, saveAccount } from '../src/accounts.ts';

let r: Running;
before(async () => { r = await startApp(); });
after(async () => { await r.close(); });

test('APP-001: a tenant person signs in; the cookies are HttpOnly and SameSite, signed, and the answer says who they are', async () => {
  const b = new Browser(r.base);
  const res = await b.login(r, T('chen'));
  assert.equal(res.status, 200);
  const session = res.setCookies.find((c) => c.startsWith('omniops_session='))!;
  const csrf = res.setCookies.find((c) => c.startsWith('omniops_csrf='))!;
  assert.match(session, /HttpOnly/); assert.match(session, /SameSite=Lax/); assert.match(session, /Path=\//); assert.match(session, /Max-Age=28800/);
  assert.doesNotMatch(session, /Secure/, 'plain http in tests: no Secure flag');
  assert.doesNotMatch(csrf, /HttpOnly/, 'the page must be able to read the CSRF cookie');
  assert.equal(res.body.me.email, T('chen')); assert.equal(res.body.me.realm, 'tenant'); assert.equal(res.body.csrfToken, b.cookies.get('omniops_csrf'));
  assert.equal(res.body.expiresAt, new Date(START + 8 * 3600_000).toISOString());
  assert.ok(!JSON.stringify(res.body).includes(r.passwords.get(T('chen'))!), 'the password is never returned');
});

test('APP-003: /v1/me gives level, roles (implied ones included), tenant and a permission summary', async () => {
  const elena = await signedIn(r, T('elena'));
  const me = (await elena.get('/v1/me')).body;
  assert.equal(me.level, 'L5'); assert.equal(me.tenant.id, 'acme'); assert.equal(me.tenant.name, 'Acme Demo'); assert.equal(me.tenant.sample, true);
  assert.deepEqual(me.roles, ['data-import-admin', 'mcp-dashboard-admin', 'tenant-admin', 'tenant-super-admin']);
  assert.equal(me.permissions['tenant.admins'], true); assert.equal(me.permissions['program.confirm'], true); assert.equal(me.permissions['team.edit'], true);
  assert.equal(me.permissions['audit.read'], false);
  assert.equal(me.session.expiresAt, new Date(START + 8 * 3600_000).toISOString());
  const aisha = (await (await signedIn(r, T('aisha'))).get('/v1/me')).body;
  assert.equal(aisha.level, 'L1'); assert.deepEqual(aisha.roles, []); assert.equal(aisha.permissions.view, true); assert.equal(aisha.permissions['program.delegate'], false); assert.equal(aisha.permissions['team.edit'], false);
  const omar = (await (await signedIn(r, T('omar'))).get('/v1/me')).body;
  assert.deepEqual(omar.roles, ['auditor']); assert.equal(omar.permissions['audit.read'], true);
  const gita = (await (await signedIn(r, T('gita'))).get('/v1/me')).body;
  assert.equal(gita.permissions['agent.control'], true);
});

test('SEC-012: wrong password, unknown email and wrong realm give the same plain answer', async () => {
  const b = new Browser(r.base);
  const wrong = await b.login(r, T('hugo'), 'tenant', 'not the password');
  const unknown = await b.login(r, 'nobody@acme.example', 'tenant', 'not the password');
  const realm = await b.login(r, T('hugo'), 'platform');
  const platAsTenant = await b.login(r, P('platform-admin'), 'tenant', r.passwords.get(P('platform-admin')));
  for (const x of [wrong, unknown, realm, platAsTenant]) { assert.equal(x.status, 401); assert.equal(x.body.error.code, 'INVALID_CREDENTIALS'); assert.equal(x.body.error.message, 'Email or password is not right.'); assert.equal(x.setCookies.length, 0); }
  assert.equal((await b.raw('POST', '/v1/auth/login', { email: T('hugo') })).status, 400);
  assert.equal((await b.raw('POST', '/v1/auth/login', { email: T('hugo'), password: 'x', realm: 'other' })).status, 400);
  assert.equal((await b.get('/v1/me')).status, 401, 'nothing was signed in');
});

test('SEC-012: five failures lock the account and address for 15 minutes with a plain message, then it clears', async () => {
  const b = new Browser(r.base);
  for (let i = 0; i < 5; i++) assert.equal((await b.login(r, T('ruth'), 'tenant', 'bad-password-' + i)).status, 401);
  const locked = await b.login(r, T('ruth'));
  assert.equal(locked.status, 429); assert.equal(locked.body.error.code, 'TOO_MANY_ATTEMPTS');
  assert.match(locked.body.error.message, /Too many attempts\. Try again in 15 minutes\./);
  assert.equal(locked.headers.get('retry-after'), '900');
  // an email nobody has is locked the same way, so lockout cannot be used to find out which emails exist
  for (let i = 0; i < 5; i++) await b.login(r, 'ghost@acme.example', 'tenant', 'bad' + i);
  const ghost = await b.login(r, 'ghost@acme.example', 'tenant', 'bad');
  assert.equal(ghost.status, 429); assert.equal(ghost.body.error.message, locked.body.error.message);
  r.clock.t += 16 * 60_000;
  assert.equal((await b.login(r, T('ruth'))).status, 200, 'the lock ends');
  // the audit trail records failures for a real account only, with no password in it
  const audit = await r.db.listAudit('acme');
  const failed = audit.filter((e) => e.action === 'auth.login-failed' && e.actor === 'ruth');
  assert.equal(failed.length, 5);
  assert.ok(audit.every((e) => !/bad-password|password/i.test(e.detail.replace('Wrong password from', ''))));
  assert.equal(audit.filter((e) => e.actor === 'ghost').length, 0);
});

test('SEC-012: a burst of failures from one address locks the address for every account', async () => {
  const t = new Throttle(() => 1000, { max: 100, ipMax: 3, windowMs: 60_000, lockMs: 60_000 });
  assert.equal(t.wait('a@x', '1.1.1.1'), 0);
  for (const e of ['a@x', 'b@x', 'c@x']) t.fail(e, '1.1.1.1');
  assert.equal(t.wait('z@x', '1.1.1.1'), 60); assert.equal(t.wait('z@x', '2.2.2.2'), 0);
  t.succeed('z@x', '2.2.2.2');
  const t2 = new Throttle(() => 5, { max: 2 });
  t2.fail('a', 'ip'); t2.succeed('a', 'ip'); t2.fail('a', 'ip'); assert.equal(t2.wait('a', 'ip'), 0, 'a good sign-in resets the count');
  t2.fail('a', 'ip'); assert.ok(t2.wait('a', 'ip') > 0);
  // old entries are dropped when the table grows
  let now = 0; const big = new Throttle(() => now, { windowMs: 10, lockMs: 10 });
  for (let i = 0; i < 20_001; i++) big.fail(`u${i}`, 'ip');
  now = 1000; big.fail('late', 'ip'); assert.equal(big.wait('u1', 'ip'), 0);
});

test('SEC-010: a session lasts 8 hours; an expired, forged or foreign cookie is the same as no cookie', async () => {
  const b = await signedIn(r, T('lena'));
  assert.equal((await b.get('/v1/me')).status, 200);
  const good = b.cookies.get('omniops_session')!;
  const forged = new Browser(r.base);
  const [t, rand] = good.split('.');
  for (const bad of [`${t}.${rand}.AAAA`, `${t}.${rand}`, 'garbage', `${Buffer.from('other').toString('base64url')}.${rand}.${good.split('.')[2]}`, '']) {
    forged.cookies.set('omniops_session', bad);
    assert.equal((await forged.get('/v1/me')).status, 401, bad);
  }
  r.clock.t += 8 * 3600_000 + 1;
  assert.equal((await b.get('/v1/me')).status, 401, 'expired');
});

test('SEC-011: signing in again rotates the session; logout revokes at once; sessions can be listed and revoked', async () => {
  const b = new Browser(r.base);
  await b.login(r, T('chen'));
  const first = b.cookies.get('omniops_session')!;
  await b.login(r, T('chen'));
  const second = b.cookies.get('omniops_session')!;
  assert.notEqual(first, second);
  const old = new Browser(r.base); old.cookies.set('omniops_session', first);
  assert.equal((await old.get('/v1/me')).status, 401, 'the presented session was revoked by the new sign-in');
  // a second device
  const phone = await signedIn(r, T('chen'));
  const list = (await b.get('/v1/auth/sessions')).body;
  assert.equal(list.length, 2); assert.equal(list.filter((s: any) => s.current).length, 1);
  assert.ok(list.every((s: any) => s.id.length === 16 && !('csrf' in s)));
  const other = list.find((s: any) => !s.current);
  assert.equal((await b.delete('/v1/auth/sessions/' + other.id)).status, 200);
  assert.equal((await phone.get('/v1/me')).status, 401, 'the other device was signed out');
  assert.equal((await b.delete('/v1/auth/sessions/' + other.id)).status, 404);
  assert.equal((await b.delete('/v1/auth/sessions/abc')).status, 404);
  assert.equal((await new Browser(r.base).get('/v1/auth/sessions')).status, 401);
  const out = await b.post('/v1/auth/logout');
  assert.equal(out.status, 200); assert.deepEqual(out.body, { ok: true });
  assert.ok(out.setCookies.every((c) => /Max-Age=0/.test(c)));
  assert.equal(b.cookies.size, 0);
  const stolen = new Browser(r.base); stolen.cookies.set('omniops_session', second);
  assert.equal((await stolen.get('/v1/me')).status, 401, 'the old cookie no longer works');
  assert.equal((await new Browser(r.base).post('/v1/auth/logout')).status, 200, 'logout without a session is fine');
  const audit = await r.db.listAudit('acme');
  assert.ok(audit.some((e) => e.action === 'auth.login' && e.actor === 'chen') && audit.some((e) => e.action === 'auth.logout' && e.actor === 'chen'));
});

test('SEC-014: a change by cookie needs the CSRF token twice and the right origin; reads and header logins do not', async () => {
  const b = await signedIn(r, T('dara'));
  const body = { title: 'csrf probe', kind: 'other', team: 'Platform', targetMonthly: 100 };
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { csrf: false })).status, 403);
  const none = await b.raw('POST', '/v1/initiatives', body, { csrf: false });
  assert.equal(none.body.error.code, 'CSRF');
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { csrf: 'wrong-token' })).body.error.code, 'CSRF');
  const cookie = b.cookies.get('omniops_csrf')!;
  b.cookies.set('omniops_csrf', 'tampered');
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { csrf: cookie })).body.error.code, 'CSRF', 'header and cookie must match');
  b.cookies.set('omniops_csrf', cookie);
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { headers: { origin: 'https://evil.example' } })).body.error.code, 'CSRF', 'a foreign origin is refused');
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { headers: { origin: 'not a url' } })).status, 403);
  assert.equal((await b.raw('POST', '/v1/initiatives', body, { headers: { origin: r.base } })).status, 201, 'this site as origin is fine');
  assert.equal((await b.get('/v1/initiatives')).status, 200, 'reads need no token');
  assert.equal((await b.raw('POST', '/v1/auth/logout', {}, { csrf: false })).status, 403, 'logout is a change too');
  assert.equal((await b.raw('DELETE', '/v1/auth/sessions/x', undefined, { csrf: false })).status, 403);
  const evil = new Browser(r.base);
  assert.equal((await evil.raw('POST', '/v1/auth/login', { email: T('dara'), password: 'x', realm: 'tenant' }, { headers: { origin: 'https://evil.example' } })).body.error.code, 'CSRF', 'login from another site is refused');
});

test('SEC-013: a tenant session cannot reach platform routes and a platform session cannot reach tenant routes', async () => {
  const tenant = await signedIn(r, T('elena'));
  for (const path of ['/v1/platform/tenants']) { const x = await tenant.get(path); assert.equal(x.status, 403); assert.equal(x.body.error.code, 'REALM_MISMATCH'); }
  assert.equal((await tenant.post('/v1/platform/tenants', { id: 'sneaky-co', name: 'x', superAdminEmail: 'a@b.co' })).status, 403);
  const op = await signedIn(r, P('platform-super-admin'), 'platform');
  for (const path of ['/v1/scorecard', '/v1/systems', '/v1/types', '/v1/audit']) { const x = await op.get(path); assert.equal(x.status, 403, path); assert.equal(x.body.error.code, 'REALM_MISMATCH'); }
  assert.equal((await new Browser(r.base).get('/v1/platform/tenants')).status, 401);
  const me = (await op.get('/v1/me')).body;
  assert.equal(me.realm, 'platform'); assert.equal(me.tenant, null); assert.equal(me.level, null); assert.deepEqual(me.roles, ['platform-super-admin']); assert.equal(me.permissions['platform.tenants.create'], true);
  const support = (await (await signedIn(r, P('platform-support'), 'platform')).get('/v1/me')).body;
  assert.equal(support.permissions['platform.tenants.create'], false);
  // the platform accounts are held in a reserved tenant that a tenant person cannot read through any route
  assert.ok(await findAccount(r.router, P('platform-admin'), 'platform'));
  assert.equal(await findAccount(r.router, P('platform-admin'), 'tenant'), undefined);
  assert.equal(await findAccount(r.router, T('chen'), 'platform'), undefined);
  const stored = await r.db.listConfigByPrefix(PLATFORM_TENANT, 'account:');
  assert.equal(stored.length, 3);
  assert.ok(stored.every((x) => !JSON.stringify(x).includes(r.passwords.get((x.value as any).email)!)), 'only hashes are stored');
  // the platform audit records sign-ins
  assert.ok((await r.db.listAudit(PLATFORM_TENANT)).some((e) => e.action === 'auth.login'));
});

test('APP-008, APP-012: an operator creates a tenant with no sample data; the invited person sets a password and signs in', async () => {
  const admin = await signedIn(r, P('platform-admin'), 'platform');
  const list0 = (await admin.get('/v1/platform/tenants')).body;
  assert.deepEqual(list0.map((t: any) => t.id), ['acme']); assert.equal(list0[0].sample, true); assert.equal(list0[0].name, 'Acme Demo');
  for (const bad of [{}, { id: 'AB', name: 'x', superAdminEmail: 'a@b.co' }, { id: 'omniops-platform', name: 'x', superAdminEmail: 'a@b.co' }, { id: 'fresh-co', name: '', superAdminEmail: 'a@b.co' }, { id: 'fresh-co', name: 'Fresh', superAdminEmail: 'nope' }]) {
    const x = await admin.post('/v1/platform/tenants', bad); assert.equal(x.status, 422, JSON.stringify(bad)); assert.equal(x.body.error.code, 'INVALID_TENANT');
  }
  assert.equal((await admin.post('/v1/platform/tenants', { id: 'fresh-co', name: 'Fresh Co', superAdminEmail: T('chen') })).body.error.code, 'EMAIL_IN_USE');
  const created = await admin.post('/v1/platform/tenants', { id: 'fresh-co', name: 'Fresh Co', superAdminEmail: 'Owner@Fresh.example' });
  assert.equal(created.status, 201); assert.equal(created.body.tenant.name, 'Fresh Co'); assert.equal(created.body.invitation.email, 'Owner@Fresh.example');
  const token = created.body.invitation.token as string;
  assert.ok(token.startsWith('fresh-co.'));
  assert.equal((await admin.post('/v1/platform/tenants', { id: 'fresh-co', name: 'Again', superAdminEmail: 'x@fresh.example' })).body.error.code, 'TENANT_EXISTS');
  assert.equal((await signedIn(r, P('platform-support'), 'platform').then((s) => s.post('/v1/platform/tenants', { id: 'nope-co', name: 'N', superAdminEmail: 'n@n.co' }))).body.error.code, 'ROLE_TOO_LOW');
  assert.deepEqual((await admin.get('/v1/platform/tenants')).body.map((t: any) => [t.id, t.sample]), [['acme', true], ['fresh-co', false]]);
  assert.equal((await admin.get('/v1/platform/nothing')).status, 404);
  // the invitation is stored only as a hash, and a fresh tenant holds no sample data
  const rows = await r.db.listConfigByPrefix('fresh-co', 'invitation:');
  assert.equal(rows.length, 1); assert.ok(!JSON.stringify(rows).includes(token.split('.')[1]!));
  assert.equal((await r.db.listConfigByPrefix('fresh-co', 'system:')).length, 0);
  assert.equal(await r.db.getConfig('fresh-co', 'live-sample'), null);

  const anon = new Browser(r.base);
  const invalid = (body: object) => anon.post('/v1/auth/accept-invitation', body);
  assert.equal((await invalid({ token: 'nodot', name: 'Pat', password: 'a long enough phrase 1' })).body.error.code, 'INVITATION_INVALID');
  assert.equal((await invalid({ token: 'unknown-co.abc', name: 'Pat', password: 'a long enough phrase 1' })).body.error.code, 'INVITATION_INVALID');
  assert.equal((await invalid({ token: 'fresh-co.wrong', name: 'Pat', password: 'a long enough phrase 1' })).body.error.code, 'INVITATION_INVALID');
  assert.equal((await invalid({ token, name: '', password: 'a long enough phrase 1' })).body.error.code, 'NAME_REQUIRED');
  assert.equal((await invalid({ token, name: 'Olivia Owner', password: 'short' })).body.error.code, 'PASSWORD_WEAK');
  assert.equal((await anon.raw('POST', '/v1/auth/accept-invitation', { token, name: 'x', password: 'y' }, { headers: { origin: 'https://evil.example' } })).body.error.code, 'CSRF');
  const ok = await invalid({ token, name: 'Olivia Owner', password: 'a long enough phrase 1' });
  assert.equal(ok.status, 201); assert.equal(ok.body.tenant.id, 'fresh-co');
  assert.equal((await invalid({ token, name: 'Olivia Owner', password: 'a long enough phrase 1' })).body.error.code, 'INVITATION_INVALID', 'the token works once');
  const olivia = new Browser(r.base);
  assert.equal((await olivia.raw('POST', '/v1/auth/login', { email: 'owner@fresh.example', password: 'a long enough phrase 1', realm: 'tenant' })).status, 200);
  const me = (await olivia.get('/v1/me')).body;
  assert.equal(me.tenant.id, 'fresh-co'); assert.equal(me.tenant.sample, false); assert.equal(me.level, 'L5'); assert.ok(me.roles.includes('tenant-super-admin')); assert.ok(me.permissions['tenant.admins']);
  // fresh tenant: empty lists, no sample, and no sight of another tenant's data
  assert.deepEqual((await olivia.get('/v1/systems')).body.systems, []);
  assert.equal((await olivia.get('/v1/initiatives')).body.sample, false);
  assert.deepEqual((await olivia.get('/v1/trends')).body.series, []);
  assert.equal((await olivia.get('/v1/systems/sys-1')).status, 404);
  assert.equal((await olivia.get('/v1/people')).body.people.length, 1);
  // an invitation can expire
  const second = await admin.post('/v1/platform/tenants', { id: 'late-co', name: 'Late', superAdminEmail: 'late@late.example' });
  r.clock.t += 8 * 86_400_000;
  assert.equal((await invalid({ token: second.body.invitation.token, name: 'Late', password: 'a long enough phrase 1' })).body.error.code, 'INVITATION_INVALID');
});

test('a disabled account cannot sign in and its open session stops working', async () => {
  const b = await signedIn(r, T('hugo'));
  const acct = (await findAccount(r.router, T('hugo'), 'tenant'))!;
  await saveAccount(r.router, { ...acct, disabled: true });
  assert.equal((await b.get('/v1/me')).status, 401);
  assert.equal((await new Browser(r.base).login(r, T('hugo'))).status, 401);
  await saveAccount(r.router, acct);
  assert.equal((await new Browser(r.base).login(r, T('hugo'))).status, 200);
});

test('the cookie helpers: parse, format, origin, address and scheme', () => {
  assert.deepEqual(parseCookies('a=1; b=%20x; bad; c=%E0%A4%A'), { a: '1', b: ' x' });
  assert.deepEqual(parseCookies(['a=1', 'b=2']), { a: '1', b: '2' });
  assert.deepEqual(parseCookies(undefined), {});
  assert.equal(cookieHeader('n', 'v w', { secure: true, httpOnly: true, maxAgeSec: 5 }), 'n=v%20w; Path=/; Max-Age=5; SameSite=Lax; HttpOnly; Secure');
  const req = (headers: Record<string, string>, extra: object = {}) => ({ headers, socket: { remoteAddress: '10.0.0.1', ...extra } }) as any;
  assert.equal(sameOrigin(req({ host: 'a.example' }), ''), true);
  assert.equal(sameOrigin(req({ host: 'a.example', origin: 'https://a.example' }), ''), true);
  assert.equal(sameOrigin(req({ host: 'internal:8080', origin: 'https://app.example' }), 'https://app.example'), true, 'the configured app address counts');
  assert.equal(sameOrigin(req({ host: 'internal:8080', origin: 'https://app.example' }), 'not a url'), false);
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }), true), '1.2.3.4');
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }), false), '10.0.0.1', 'the header is ignored unless a proxy is trusted');
  assert.equal(clientIp({ headers: {}, socket: {} } as any, false), 'unknown');
  assert.equal(clientIp(req({}), true), '10.0.0.1');
  assert.equal(isHttps(req({}, { encrypted: true }), false), true);
  assert.equal(isHttps(req({ 'x-forwarded-proto': 'https' }), true), true);
  assert.equal(isHttps(req({ 'x-forwarded-proto': 'https' }), false), false);
  assert.equal(isHttps(req({}), true), false);
});
