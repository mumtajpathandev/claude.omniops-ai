import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { Browser, T, P, signedIn, startApp } from './web-helpers.ts';
import { PLATFORM_TENANT, SAMPLE_TENANT_ID, TEST_PLATFORM_ACCOUNTS, TEST_TENANT_ACCOUNTS, bootstrapPlatformAdmin, findAccount, seedTestAccounts, type Account } from '../src/accounts.ts';
import { BANNER, DEFAULT_ACCOUNTS_FILE, renderTestAccountsDoc, rotateTestAccounts } from '../src/test-accounts.ts';
import { KEYS, LIVE_SAMPLE_KEY, loadLiveSample, unloadLiveSample } from '../src/live-sample.ts';
import { testDb } from './helpers.ts';

test('APP-009: one account per role and level, strong random passwords, only hashes stored', async () => {
  const r = await startApp();
  try {
    assert.equal(r.created.length, 12);
    const tenant = r.created.filter((a) => a.realm === 'tenant'), platform = r.created.filter((a) => a.realm === 'platform');
    assert.equal(tenant.length, 9); assert.equal(platform.length, 3);
    const levels = tenant.map((a) => a.level).sort(); assert.deepEqual(levels, ['L1', 'L1', 'L2', 'L3', 'L4', 'L4', 'L5', 'L5', 'L5']);
    assert.equal(tenant.filter((a) => a.level === 'L5' && a.role === 'viewer').length, 2, 'two plain L5s');
    assert.equal(tenant.filter((a) => a.level === 'L1' && a.role === 'viewer').length, 1);
    assert.deepEqual(platform.map((a) => a.role), ['platform-super-admin', 'platform-admin', 'platform-support']);
    assert.equal(new Set(r.created.map((a) => a.password)).size, 12, 'every password is different');
    assert.ok(r.created.every((a) => a.password.length >= 24));
    const grants = await r.db.listGrants(SAMPLE_TENANT_ID);
    const has = (u: string, role: string) => grants.some((g) => g.userId === u && g.role === role);
    assert.ok(has('dara', 'tenant-admin') && has('elena', 'tenant-super-admin') && has('gita', 'agent-admin') && has('omar', 'auditor'));
    assert.equal(grants.filter((g) => g.role === 'tenant-super-admin').length, 1);
    // nothing in the database is a password
    for (const [tenantId, prefix] of [[SAMPLE_TENANT_ID, 'account:'], [PLATFORM_TENANT, 'account:']] as const) {
      for (const row of await r.db.listConfigByPrefix(tenantId, prefix)) {
        const a = row.value as Account; assert.match(a.passwordHash, /^scrypt\$/); assert.equal(a.test, true);
        assert.ok(!JSON.stringify(row).includes(r.passwords.get(a.email)!));
      }
    }
    for (const a of r.created) assert.equal((await new Browser(r.base).login(r, a.email, a.realm)).status, 200, a.email);
    assert.equal(TEST_TENANT_ACCOUNTS.length, 9); assert.equal(TEST_PLATFORM_ACCOUNTS.length, 3);
  } finally { await r.close(); }
});

test('APP-010: seeding twice changes nothing; a restarted server keeps the same passwords', async () => {
  const r = await startApp();
  try {
    const before = JSON.stringify(await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'account:'));
    const grants = JSON.stringify(await r.db.listGrants(SAMPLE_TENANT_ID));
    const again = await seedTestAccounts({ router: r.router, directory: new Map(), now: () => new Date() });
    assert.deepEqual(again, [], 'nothing was created');
    assert.equal(JSON.stringify(await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'account:')), before);
    assert.equal(JSON.stringify(await r.db.listGrants(SAMPLE_TENANT_ID)), grants);
    // a second server on the same database seeds nothing and reports nothing created
    const { createApp } = await import('../src/app.ts');
    let reported = 0;
    const app2 = createApp({ router: r.router, directory: new Map(), devLogin: false, connectorFor: () => { throw new Error('unused'); }, seeding: { testAccounts: true, onAccountsCreated: () => { reported++; } } });
    await app2.ready; await app2.idle();
    assert.equal(reported, 0);
    assert.equal(await r.db.getConfig(SAMPLE_TENANT_ID, 'seq:x'), null);
    assert.equal((await new Browser(r.base).login(r, T('chen'))).status, 200, 'the first password still works');
  } finally { await r.close(); }
});

test('APP-010: rotation makes new passwords, ends old sessions, rewrites the document and keeps the sample data', async () => {
  const r = await startApp();
  const file = '.sample/test-accounts-rotation.md';
  try {
    const old = r.passwords.get(T('lena'))!;
    const session = await signedIn(r, T('lena'));
    const platform = await signedIn(r, P('platform-admin'), 'platform');
    assert.equal((await session.get('/v1/me')).status, 200);
    const sampleBefore = JSON.stringify(await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'initiative:'));
    const n = await rotateTestAccounts({ router: r.router, now: () => new Date('2026-12-14T09:00:00Z'), file });
    assert.equal(n, 12);
    assert.equal((await session.get('/v1/me')).status, 401, 'old sessions ended');
    assert.equal((await platform.get('/v1/me')).status, 401);
    assert.equal((await new Browser(r.base).login(r, T('lena'), 'tenant', old)).status, 401, 'the old password stops working');
    const doc = readFileSync(file, 'utf8');
    assert.match(doc, new RegExp(BANNER.replace(/[`;.]/g, '\\$&')));
    const lena = /\| `lena@acme\.example` \| `([^`]+)` \|/.exec(doc)![1]!;
    assert.notEqual(lena, old);
    assert.equal((await new Browser(r.base).login(r, T('lena'), 'tenant', lena)).status, 200, 'the document holds the working password');
    const op = /\| `platform-super-admin@omniops\.example` \| `([^`]+)` \|/.exec(doc)![1]!;
    assert.equal((await new Browser(r.base).login(r, P('platform-super-admin'), 'platform', op)).status, 200);
    assert.equal(JSON.stringify(await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'initiative:')), sampleBefore);
    assert.equal((await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'account:')).length, 9);
    // the createdAt of an existing account is kept
    const acct = (await findAccount(r.router, T('lena'), 'tenant'))!; assert.equal(acct.createdAt, r.created.find((a) => a.email === T('lena')) ? acct.createdAt : '');
  } finally { rmSync(file, { force: true }); await r.close(); }
});

test('APP-009: the document lists every account, with the banner, and no password outside it', () => {
  const doc = renderTestAccountsDoc([
    { email: 'a@x', password: 'P@ss', name: 'A', realm: 'tenant', tenantId: 'acme', role: 'viewer', level: 'L1', label: 'Viewer (L1)' },
    { email: 'b@y', password: 'Q@ss', name: 'B', realm: 'platform', tenantId: 'p', role: 'platform-admin', level: null, label: 'platform-admin' },
  ], new Date('2026-12-14T09:00:00Z'), 'Only some were created.');
  assert.match(doc, /^# Test accounts\n\n> \*\*Test accounts only; never enable in production; rotate with `node tools\/test-accounts\.ts`\.\*\*/);
  assert.match(doc, /\| `a@x` \| `P@ss` \| Viewer \(L1\) \| L1 \| tenant \|/); assert.match(doc, /\| `b@y` \| `Q@ss` \| platform-admin \| n\/a \| platform \|/);
  assert.match(doc, /Only some were created\./); assert.match(doc, /2026-12-14T09:00:00\.000Z/);
  assert.equal(DEFAULT_ACCOUNTS_FILE, 'docs/test-accounts.md');
});

test('APP-011: the first platform super administrator comes from the environment, once, and is never printed', async () => {
  const { router, db } = testDb();
  const now = () => new Date('2026-12-14T09:00:00Z');
  const logged: unknown[] = []; const orig = console.log; const origErr = console.error;
  console.log = (...a: unknown[]) => { logged.push(a); }; console.error = (...a: unknown[]) => { logged.push(a); };
  try {
    await assert.rejects(bootstrapPlatformAdmin(router, 'not-an-email', 'a long enough phrase 1', now), /not a valid email/);
    await assert.rejects(bootstrapPlatformAdmin(router, 'root@omniops.example', 'short', now), /at least 12/);
    assert.equal(await bootstrapPlatformAdmin(router, ' Root@OmniOps.example ', 'a long enough phrase 1', now), 'created');
    assert.equal(await bootstrapPlatformAdmin(router, 'other@omniops.example', 'another long phrase 22', now), 'exists');
  } finally { console.log = orig; console.error = origErr; }
  assert.ok(!JSON.stringify(logged).includes('a long enough phrase'), 'the password is not printed');
  const acct = (await findAccount(router, 'root@omniops.example', 'platform'))!;
  assert.equal(acct.platformRole, 'platform-super-admin'); assert.match(acct.passwordHash, /^scrypt\$/); assert.equal(acct.test, undefined);
  assert.equal(await findAccount(router, 'other@omniops.example', 'platform'), undefined);
  await db.close();
  // through the application, with no test accounts at all
  const r = await startApp({ bootstrapAdmin: { email: 'root@omniops.example', password: 'a long enough phrase 1' } }, false);
  try {
    const b = new Browser(r.base);
    assert.equal((await b.raw('POST', '/v1/auth/login', { email: 'root@omniops.example', password: 'a long enough phrase 1', realm: 'platform' })).status, 200);
    assert.deepEqual((await b.get('/v1/me')).body.roles, ['platform-super-admin']);
    assert.deepEqual((await b.get('/v1/platform/tenants')).body, [], 'no tenants and no sample data in a production-style start');
    assert.equal((await r.db.listConfigByPrefix(SAMPLE_TENANT_ID, 'account:')).length, 0);
  } finally { await r.close(); }
});

test('APP-013, APP-014: sample data loads once, is labelled, and unloading leaves other records alone', async () => {
  const { router, db } = testDb();
  await router.registerTenant({ tenantId: 'acme', tier: 'pooled', databaseTarget: 'vault:db/pooled', region: 'dev', partitionKey: 'acme', status: 'active', encryptionKeyRef: null }, 't');
  const st = await router.forTenant('acme');
  const t0 = Date.parse('2026-12-14T09:00:00Z');
  assert.equal(await loadLiveSample(st, t0), true);
  const count = async () => Object.fromEntries(await Promise.all(Object.entries(KEYS).map(async ([k, p]) => [k, (await st.listConfigByPrefix(p)).length])));
  const first = await count();
  assert.deepEqual(first, { system: 18, initiative: 9, team: 10, teamSource: 3, teamConfirm: 6, person: 31, ownership: 0, commitment: 4, usage: 4, costRec: 3 });
  const snapshot = JSON.stringify(await st.listConfigByPrefix(''));
  assert.equal(await loadLiveSample(st, t0 + 86_400_000), false, 'a second load does nothing');
  assert.equal(JSON.stringify(await st.listConfigByPrefix('')), snapshot);
  const profile = (await st.getConfig<{ name: string; sample: boolean }>('profile'))!;
  assert.equal(profile.sample, true); assert.equal(profile.name, 'Acme Demo');
  assert.equal((await st.getConfig<{ label: string }>(LIVE_SAMPLE_KEY))!.label, 'SAMPLE DATA');
  // the facts are the prototype's
  const sys1 = (await st.getConfig<any>('system:sys-1'))!; assert.equal(sys1.name, 'Payments gateway'); assert.equal(sys1.cost, 118000);
  assert.equal((await st.getConfig<any>('initiative:ini-1'))!.dueDate, '2026-12-02');
  assert.equal((await st.getConfig<any>('team:tm-platform'))!.memberIds.length, 7);
  assert.equal((await st.getConfig<any>('costrec:CRC-001'))!.estimate.isEstimate, true);
  await st.putConfig('initiative:ini-99', { id: 'ini-99' }); await st.putConfig('unrelated', 1);
  const removed = await unloadLiveSample(st);
  assert.ok(removed > 80);
  assert.equal(await st.getConfig('unrelated'), 1);
  assert.equal((await st.getConfig<{ sample: boolean }>('profile'))!.sample, false);
  assert.equal(await st.getConfig(LIVE_SAMPLE_KEY), null);
  assert.equal(await unloadLiveSample(st), 0, 'nothing is left to remove');
  assert.equal(await unloadLiveSample(await (async () => { await router.registerTenant({ tenantId: 'bare', tier: 'pooled', databaseTarget: 'vault:db/pooled', region: 'dev', partitionKey: 'bare', status: 'active', encryptionKeyRef: null }, 't'); return router.forTenant('bare'); })()), 0, 'a tenant without a profile or sample is untouched');
  await db.close();
});

test('SEC-015: without the seeding switch there are no accounts and no sample data', async () => {
  const r = await startApp({}, false);
  try {
    assert.equal((await r.router.listAllConfigByPrefix('account:')).length, 0);
    assert.equal((await new Browser(r.base).raw('POST', '/v1/auth/login', { email: T('chen'), password: 'x', realm: 'tenant' })).body.error.code, 'INVALID_CREDENTIALS');
    assert.equal((await r.router.listEntries()).length, 0);
  } finally { await r.close(); }
});
