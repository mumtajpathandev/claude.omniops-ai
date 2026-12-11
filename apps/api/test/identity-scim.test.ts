import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeIdp, OIDC_SETTINGS, harness, type Harness } from './idp-fixture.ts';

const SCIM_SETTINGS = {
  provider: 'none', allowedEmailDomains: ['acme.example'], directory: { kind: 'scim', syncIntervalMinutes: 60 },
  groupMapping: [{ group: 'Engineers', level: 'L3' }, { group: 'Auditors', role: 'auditor' }, { group: 'Ops', level: 'L4', role: 'agent-admin' }],
};
const ENT = 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User';
const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

async function setup(): Promise<{ h: Harness; scim: (method: string, path: string, body?: unknown, token?: string) => Promise<{ status: number; body: any }>; token: string }> {
  const h = await harness({ fetch: new FakeIdp().fetch });
  assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', SCIM_SETTINGS)).status, 200);
  const rot = await h.call('dara', 'POST', '/v1/tenant/identity/scim-token');
  assert.equal(rot.status, 201);
  const scim = (method: string, path: string, body?: unknown, token = rot.body.token) => h.call('', method, `/scim/v2${path}`, body, { authorization: `Bearer ${token}` });
  return { h, scim, token: rot.body.token };
}
const user = (name: string, extra: Record<string, unknown> = {}) => ({
  schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'], userName: `${name}@acme.example`, name: { givenName: name, familyName: 'Test' },
  emails: [{ value: `${name}@acme.example`, primary: true }], active: true, ...extra,
});

test('IDN-007: the SCIM token is shown once, only its hash is stored, rotating kills the old one, and it is for tenant administrators only', async () => {
  const { h, scim, token } = await setup();
  try {
    assert.match(token, /^scim_/);
    assert.ok(!JSON.stringify(await h.db.getConfig('acme', 'scim-token')).includes(token), 'the token itself is never stored');
    assert.equal((await h.db.getConfig('acme', 'scim-token') as { hash: string }).hash.length, 64);
    assert.equal((await scim('GET', '/Users')).status, 200);
    assert.equal((await h.call('', 'GET', '/scim/v2/Users')).status, 401, 'no token');
    assert.equal((await scim('GET', '/Users', undefined, 'scim_wrong')).status, 401);
    assert.equal((await h.call('', 'GET', '/scim/v2/Users', undefined, { authorization: 'Token abc' })).status, 401);
    assert.equal((await h.call('aisha', 'POST', '/v1/tenant/identity/scim-token')).status, 403, 'a viewer cannot rotate');
    const second = await h.call('dara', 'POST', '/v1/tenant/identity/scim-token');
    assert.notEqual(second.body.token, token); assert.equal(second.body.shownOnce, true);
    assert.equal((await scim('GET', '/Users')).status, 401, 'the old token stopped working');
    assert.equal((await scim('GET', '/Users', undefined, second.body.token)).status, 200);
    const view = (await h.call('dara', 'GET', '/v1/tenant/identity')).body;
    assert.deepEqual([view.scim.enabled, view.scim.hasToken], [true, true]);
    assert.ok(!JSON.stringify(view).includes(second.body.token));
    // rotation is audited and emailed to tenant administrators
    await h.app.idle();
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'tenant.scim-token'));
    assert.ok(h.box.sent.some((m) => m.to === 'dara@acme.example' && /scim token/i.test(m.subject)), 'tenant administrators are emailed');
    // SCIM off for a tenant: the token is refused with a reason; a token cannot be made until SCIM is chosen
    await h.call('dara', 'PUT', '/v1/tenant/identity', { ...SCIM_SETTINGS, directory: { kind: 'none' } });
    const off = await scim('GET', '/Users', undefined, second.body.token);
    assert.equal(off.status, 403); assert.match(off.body.detail, /not turned on/);
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/identity/scim-token')).status, 409);
  } finally { await h.close(); }
});

test('IDN-007: users are created as viewers, found by userName, replaced and patched', async () => {
  const { h, scim } = await setup();
  try {
    const spc = await scim('GET', '/ServiceProviderConfig');
    assert.equal(spc.body.patch.supported, true); assert.equal(spc.body.bulk.supported, false);
    assert.equal((await scim('GET', '/ResourceTypes')).body.totalResults, 2);
    assert.equal((await scim('GET', '/Schemas')).status, 404);
    assert.equal((await scim('GET', '')).status, 404);

    const c = await scim('POST', '/Users', user('ada', { title: 'Engineer', externalId: 'ext-1', [ENT]: { department: 'Platform' } }));
    assert.equal(c.status, 201, JSON.stringify(c.body));
    assert.equal(c.body.id, 'ada@acme.example'); assert.equal(c.body.active, true); assert.equal(c.body.title, 'Engineer');
    assert.equal(c.body[ENT].department, 'Platform'); assert.equal(c.body.externalId, 'ext-1'); assert.equal(c.body.displayName, 'ada Test');
    assert.deepEqual(await h.db.rolesFor('acme', 'acme:ada@acme.example'), [], 'no roles by default');
    assert.equal((await h.call('acme:ada@acme.example', 'GET', '/v1/types')).status, 200, 'a person the directory vouches for can read at once (ROL-014)');
    assert.equal((await h.call('acme:ada@acme.example', 'POST', '/v1/types', { name: 'X', fieldLines: 'a: Text' })).status, 403);
    assert.equal((await scim('POST', '/Users', user('ada'))).body.scimType, 'uniqueness');
    assert.equal((await scim('POST', '/Users', user('ada'))).status, 409);

    const f = await scim('GET', `/Users?filter=${encodeURIComponent('userName eq "ADA@acme.example"')}`);
    assert.equal(f.body.totalResults, 1); assert.equal(f.body.Resources[0].id, 'ada@acme.example');
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('userName eq "nobody@acme.example"')}`)).body.totalResults, 0);
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('emails.value eq "ada@acme.example"')}`)).body.totalResults, 1);
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('externalId eq "ext-1"')}`)).body.totalResults, 1);
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('id eq "ada@acme.example"')}`)).body.totalResults, 1);
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('displayName eq "ada Test"')}`)).body.totalResults, 1);
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('title eq "x"')}`)).body.scimType, 'invalidFilter');
    assert.equal((await scim('GET', `/Users?filter=${encodeURIComponent('userName co "x"')}`)).body.scimType, 'invalidFilter');

    await scim('POST', '/Users', user('bo')); await scim('POST', '/Users', user('cy'));
    const p1 = await scim('GET', '/Users?startIndex=2&count=1');
    assert.deepEqual([p1.body.totalResults, p1.body.itemsPerPage, p1.body.startIndex, p1.body.Resources[0].userName], [3, 1, 2, 'bo@acme.example']);
    assert.equal((await scim('GET', '/Users?count=0')).body.Resources.length, 0);
    assert.equal((await scim('GET', '/Users')).body.itemsPerPage, 3);

    assert.equal((await scim('GET', '/Users/ada@acme.example')).body.userName, 'ada@acme.example');
    assert.equal((await scim('GET', '/Users/nobody')).status, 404);
    assert.equal((await scim('PUT', '/Users', {})).status, 405);
    assert.equal((await scim('POST', '/Users', { emails: [] })).body.scimType, 'invalidValue');
    assert.equal((await scim('POST', '/Users', user('x', { active: 'maybe' }))).status, 400);
    const out = await scim('POST', '/Users', user('mallory', { userName: 'mallory@other.example', emails: [{ value: 'mallory@other.example' }] }));
    assert.equal(out.status, 400); assert.match(out.body.detail, /allowed email domains/);
    assert.equal((await scim('POST', '/Users', { userName: 'plain', displayName: 'Plain Name' })).status, 201, 'no email at all is fine for the directory');
    assert.equal((await scim('POST', '/Users', { userName: 'plain2', name: { formatted: 'Formatted' }, active: 'True' })).body.displayName, 'Formatted');

    // PUT replaces; title and department can be cleared; manager resolves to the person
    const put = await scim('PUT', '/Users/ada@acme.example', user('ada', { title: 'Senior Engineer', displayName: 'Ada L', [ENT]: { department: 'Data', manager: { value: 'bo@acme.example' } } }));
    assert.deepEqual([put.body.title, put.body.displayName, put.body[ENT].department, put.body[ENT].manager.displayName], ['Senior Engineer', 'Ada L', 'Data', 'bo@acme.example']);
    const cleared = await scim('PUT', '/Users/ada@acme.example', user('ada', { title: '', [ENT]: { department: '', manager: { displayName: 'Someone Else' } } }));
    assert.deepEqual([cleared.body.title, cleared.body[ENT].department, cleared.body[ENT].manager.displayName], [undefined, undefined, 'Someone Else']);
    assert.equal((await scim('PUT', '/Users/ada@acme.example', { name: {} })).body.userName, 'ada@acme.example', 'userName is kept when omitted');
    assert.equal((await scim('PUT', '/Users/nobody', user('x'))).status, 404);

    // PATCH, in the shapes Entra ID and Okta send
    const pa = (id: string, ops: unknown[]) => scim('PATCH', `/Users/${id}`, { schemas: [PATCH], Operations: ops });
    const t = await pa('bo@acme.example', [
      { op: 'Replace', path: 'title', value: 'Lead' }, { op: 'add', path: `${ENT}:department`, value: 'Ops' }, { op: 'replace', path: 'name.formatted', value: 'Bo Lead' },
      { op: 'replace', path: 'emails[type eq "work"].value', value: 'bo@acme.example' }, { op: 'replace', path: `${ENT}:manager`, value: 'cy@acme.example' }, { op: 'replace', path: 'phoneNumbers', value: '+1' },
      { op: 'replace', path: 'externalId', value: 'e-bo' }, { op: 'replace', path: 'userName', value: 'bo@acme.example' },
    ]);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    assert.deepEqual([t.body.title, t.body.displayName, t.body[ENT].department, t.body[ENT].manager.displayName, t.body.externalId], ['Lead', 'Bo Lead', 'Ops', 'cy@acme.example', 'e-bo']);
    assert.equal((await pa('bo@acme.example', [{ op: 'remove', path: 'title' }])).body.title, undefined);
    assert.equal((await pa('bo@acme.example', [{ op: 'replace', value: { title: 'Again', [ENT]: { department: 'Eng' } } }])).body.title, 'Again');
    assert.equal((await pa('bo@acme.example', [{ op: 'remove' }])).status, 200);
    assert.equal((await pa('bo@acme.example', [{ op: 'frobnicate' }])).status, 400);
    assert.equal((await scim('PATCH', '/Users/bo@acme.example', {})).body.scimType, 'invalidSyntax');
    assert.equal((await pa('nobody', [])).status, 404);
    assert.equal((await pa('bo@acme.example', [{ op: 'replace', path: 'active', value: 'perhaps' }])).status, 400);
  } finally { await h.close(); }
});

test('ROL-015, IDN-008: active=false removes access at once, removes named roles, keeps audit and emails tenant administrators', async () => {
  const { h, scim } = await setup();
  try {
    await scim('POST', '/Users', user('lee'));
    const g = await scim('POST', '/Groups', { schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'], displayName: 'Ops', members: [{ value: 'lee@acme.example' }] });
    assert.equal(g.status, 201, JSON.stringify(g.body));
    const aud = await scim('POST', '/Groups', { displayName: 'Auditors', members: [{ value: 'lee@acme.example' }] });
    assert.equal(aud.status, 201);
    const lee = 'acme:lee@acme.example';
    assert.deepEqual(await h.db.rolesFor('acme', lee), ['agent-admin', 'auditor']);
    assert.equal((await h.call(lee, 'GET', '/v1/types')).status, 200);
    assert.equal((await h.call('dara', 'POST', '/v1/tenant/roles', { userId: lee, role: 'data-import-admin' })).status, 201, 'a tenant administrator also gave one by hand');

    const patch = await scim('PATCH', '/Users/lee@acme.example', { Operations: [{ op: 'Replace', path: 'active', value: 'False' }] });
    assert.equal(patch.status, 200); assert.equal(patch.body.active, false);
    assert.equal((await h.call(lee, 'GET', '/v1/types')).status, 401, 'access is gone at once');
    assert.deepEqual(await h.db.rolesFor('acme', lee), [], 'every named role is removed');
    await h.app.idle();
    const audit = await h.db.listAudit('acme');
    assert.ok(audit.some((e) => e.action === 'identity.leaver' && e.target === lee && /agent-admin/.test(e.detail)), 'audit keeps the leaver');
    assert.ok(audit.some((e) => e.action === 'identity.leavers' && /lee@acme.example/.test(e.detail) || e.action === 'identity.leavers'));
    const mails = h.box.sent.filter((m) => /identity leavers/.test(m.subject));
    assert.deepEqual(mails.map((m) => m.to).sort(), ['dara@acme.example', 'elena@acme.example', 'farid@acme.example'], 'all tenant administrators and the super administrator, and nobody else');
    assert.match(mails[0]!.body, /Access removed for: .*roles removed/);
    // a second deactivation is a no-op; a deleted group member list is tidy; the record stays
    const n = (await h.db.listAudit('acme')).length;
    await scim('PATCH', '/Users/lee@acme.example', { Operations: [{ op: 'replace', path: 'active', value: false }] });
    assert.equal((await h.db.listAudit('acme')).length, n);
    assert.equal((await scim('GET', '/Users/lee@acme.example')).body.active, false);
    // back in the directory: viewer again, groups still decide nothing because membership was cleared
    const back = await scim('PATCH', '/Users/lee@acme.example', { Operations: [{ op: 'replace', path: 'active', value: true }] });
    assert.equal(back.body.active, true);
    assert.equal((await h.call(lee, 'GET', '/v1/types')).status, 200);
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'identity.rejoiner'));
    // DELETE deactivates and keeps the record
    assert.equal((await scim('DELETE', '/Users/lee@acme.example')).status, 204);
    assert.equal((await h.call(lee, 'GET', '/v1/types')).status, 401);
    assert.equal((await scim('GET', '/Users/lee@acme.example')).body.active, false);
    assert.equal((await scim('DELETE', '/Users/lee@acme.example')).status, 204, 'deleting twice is harmless');
    assert.equal((await scim('DELETE', '/Users/nobody')).status, 404);
    assert.equal((await scim('PATCH', '/Users/lee@acme.example', { Operations: [] })).status, 200);
    assert.equal((await scim('OPTIONS', '/Users/lee@acme.example')).status, 405);
    // PUT with no active field brings a leaver back as an ordinary viewer
    assert.equal((await scim('PUT', '/Users/lee@acme.example', user('lee'))).body.active, true);
  } finally { await h.close(); }
});

test('ROL-010: a leaver who is the super administrator loses access but the role stays, flagged for a hand-over', async () => {
  const { h, scim } = await setup();
  try {
    await scim('POST', '/Users', user('sam'));
    await h.db.transferSuperAdmin('acme', 'acme:sam@acme.example');
    await scim('PATCH', '/Users/sam@acme.example', { Operations: [{ op: 'replace', path: 'active', value: false }] });
    assert.deepEqual(await h.db.rolesFor('acme', 'acme:sam@acme.example'), ['tenant-super-admin'], 'there is never zero super administrators');
    assert.equal((await h.call('acme:sam@acme.example', 'GET', '/v1/types')).status, 401);
    await h.app.idle();
    assert.ok(h.box.sent.some((m) => /WAS SUPER ADMINISTRATOR/.test(m.body)));
    assert.ok((await h.db.listAudit('acme')).some((e) => e.action === 'identity.leaver' && /hand the role over/.test(e.detail)));
  } finally { await h.close(); }
});

test('IDN-007: groups feed levels and roles; membership changes re-decide access', async () => {
  const { h, scim } = await setup();
  try {
    for (const n of ['ann', 'ben', 'cat']) await scim('POST', '/Users', user(n));
    const gr = (b: unknown) => scim('POST', '/Groups', b);
    const eng = await gr({ displayName: 'Engineers', externalId: 'g1', members: [{ value: 'ann@acme.example' }] });
    assert.equal(eng.status, 201);
    const level = async (n: string) => ((await h.db.getConfig('acme', `idp-person:${n}@acme.example`)) as { level: string } | null)!.level;
    assert.equal(await level('ann'), 'L3'); assert.equal(await level('ben'), 'L1');
    assert.equal((await h.call('acme:ann@acme.example', 'GET', '/v1/stale')).status, 200);
    assert.equal((await scim('GET', '/Users/ann@acme.example')).body.groups[0].display, 'Engineers');
    assert.equal((await gr({ displayName: 'engineers' })).status, 409);
    assert.equal((await gr({})).status, 400);
    assert.equal((await gr({ displayName: 'Bad', members: [{ value: 'ghost' }] })).status, 400);
    assert.equal((await gr({ displayName: 'Bad2', members: [{}] })).status, 400);
    const id = eng.body.id;
    const pa = (ops: unknown[]) => scim('PATCH', `/Groups/${id}`, { Operations: ops });
    assert.equal((await pa([{ op: 'add', path: 'members', value: [{ value: 'ben@acme.example' }] }])).body.members.length, 2);
    assert.equal(await level('ben'), 'L3');
    assert.equal((await pa([{ op: 'remove', path: 'members[value eq "ben@acme.example"]' }])).body.members.length, 1);
    assert.equal(await level('ben'), 'L1', 'removed from the group: viewer again');
    assert.equal((await pa([{ op: 'add', value: { members: [{ value: 'cat@acme.example' }] } }])).body.members.length, 2);
    assert.equal((await pa([{ op: 'remove', path: 'members', value: [{ value: 'cat@acme.example' }] }])).body.members.length, 1);
    assert.equal((await pa([{ op: 'replace', path: 'members', value: [{ value: 'ben@acme.example' }] }])).body.members[0].value, 'ben@acme.example');
    assert.equal(await level('ann'), 'L1'); assert.equal(await level('ben'), 'L3');
    assert.equal((await pa([{ op: 'remove', path: 'members' }])).body.members.length, 0);
    assert.equal((await pa([{ op: 'replace', path: 'displayName', value: 'Engineers' }, { op: 'add', path: 'members', value: [{ value: 'ann@acme.example' }] }])).body.members.length, 1);
    assert.equal((await pa([{ op: 'replace', path: 'displayName', value: '' }])).body.displayName, 'Engineers');
    assert.equal((await pa([{ op: 'zap' }])).status, 400);
    assert.equal((await pa([{ op: 'add', path: 'members', value: [{ value: 'ghost' }] }])).status, 400);
    assert.equal((await scim('PATCH', `/Groups/${id}`, {})).status, 400);
    assert.equal((await pa([{ op: 'add', path: 'externalId', value: 'x' }])).status, 200, 'an unknown path is ignored');
    const put = await scim('PUT', `/Groups/${id}`, { displayName: 'Engineers', members: [{ value: 'cat@acme.example' }] });
    assert.equal(put.body.members[0].value, 'cat@acme.example'); assert.equal(await level('cat'), 'L3'); assert.equal(await level('ann'), 'L1');
    assert.equal((await scim('PUT', `/Groups/${id}`, { members: [{ value: 'ghost' }] })).status, 400);
    assert.equal((await scim('PUT', `/Groups/${id}`, {})).body.members.length, 0, 'PUT with no members empties it, name kept');
    assert.equal((await scim('GET', `/Groups/${id}`)).body.displayName, 'Engineers');
    assert.equal((await scim('GET', '/Groups/nope')).status, 404);
    assert.equal((await scim('GET', '/Groups')).body.totalResults, 1);
    assert.equal((await scim('GET', `/Groups?filter=${encodeURIComponent('displayName eq "engineers"')}`)).body.totalResults, 1);
    assert.equal((await scim('GET', `/Groups?filter=${encodeURIComponent('displayName eq "zzz"')}`)).body.totalResults, 0);
    assert.equal((await scim('GET', `/Groups?filter=${encodeURIComponent('id eq "x"')}`)).status, 400);
    assert.equal((await scim('GET', `/Groups?filter=bad`)).status, 400);
    assert.equal((await scim('PUT', '/Groups', {})).status, 405);
    assert.equal((await scim('OPTIONS', `/Groups/${id}`)).status, 405);
    await scim('PUT', `/Groups/${id}`, { displayName: 'Engineers', members: [{ value: 'cat@acme.example' }] });
    assert.equal((await scim('DELETE', `/Groups/${id}`)).status, 204);
    assert.equal(await level('cat'), 'L1', 'the group is gone, so is the access it gave');
    // deleting a person removes them from groups
    const g2 = await gr({ displayName: 'Engineers', members: [{ value: 'ann@acme.example' }] });
    await scim('DELETE', '/Users/ann@acme.example');
    assert.equal((await scim('GET', `/Groups/${g2.body.id}`)).body.members.length, 0);
  } finally { await h.close(); }
});

test('ARC-007: tenants cannot see or change each other through SCIM', async () => {
  const { h, scim } = await setup();
  try {
    assert.equal((await h.call('zoe', 'PUT', '/v1/tenant/identity', { allowedEmailDomains: ['globex.example'], directory: { kind: 'scim' }, groupMapping: [{ group: 'Engineers', level: 'L5' }] })).status, 200);
    const gt = (await h.call('zoe', 'POST', '/v1/tenant/identity/scim-token')).body.token;
    const gx = (method: string, path: string, body?: unknown) => scim(method, path, body, gt);
    await scim('POST', '/Users', user('dup'));
    const globexUser = { userName: 'dup@globex.example', emails: [{ value: 'dup@globex.example' }] };
    assert.equal((await gx('POST', '/Users', globexUser)).status, 201, 'the same name in another tenant is another person');
    assert.equal((await gx('GET', '/Users')).body.totalResults, 1);
    assert.equal((await gx('GET', '/Users/dup@acme.example')).status, 404, 'acme’s person does not exist for globex');
    assert.equal((await gx('PATCH', '/Users/dup@acme.example', { Operations: [{ op: 'replace', path: 'active', value: false }] })).status, 404);
    assert.equal((await gx('POST', '/Users', user('x'))).status, 400, 'an acme address is outside globex’s domains');
    assert.equal((await scim('GET', '/Users/dup@globex.example')).status, 404);
    const eng = await scim('POST', '/Groups', { displayName: 'Engineers', members: [{ value: 'dup@acme.example' }] });
    assert.equal((await gx('GET', `/Groups/${eng.body.id}`)).status, 404);
    assert.equal((await gx('GET', '/Groups')).body.totalResults, 0);
    assert.equal((await gx('POST', '/Groups', { displayName: 'Engineers', members: [{ value: 'dup@acme.example' }] })).status, 400, 'cannot add acme’s person to a globex group');
    assert.equal((await gx('DELETE', `/Groups/${eng.body.id}`)).status, 404);
    // levels differ per tenant because mapping is per tenant
    assert.equal(((await h.db.getConfig('acme', 'idp-person:dup@acme.example')) as { level: string } | null)!.level, 'L3');
    assert.equal(await h.db.getConfig('globex', 'idp-person:dup@acme.example'), null);
    assert.equal((await h.db.listConfigByPrefix('globex', 'idp-person:')).length, 1);
    // a leaver in one tenant does not touch the other, and administrators of the other are not emailed
    await scim('PATCH', '/Users/dup@acme.example', { Operations: [{ op: 'replace', path: 'active', value: false }] });
    assert.equal(((await h.db.getConfig('globex', 'idp-person:dup@globex.example')) as { active: boolean } | null)!.active, true);
    await h.app.idle();
    assert.ok(!h.box.sent.some((m) => m.to.endsWith('globex.example') && /leavers/.test(m.subject)));
    // each tenant's token only opens its own door; a tenant administrator of one cannot read the other's settings or people
    assert.equal((await h.call('zoe', 'GET', '/v1/tenant/identity/people')).body.length, 1);
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body[0].id.startsWith('acme:'), true);
  } finally { await h.close(); }
});

test('ROL-015: a person who signs in with OIDC and then leaves the directory loses the session at once and cannot sign in again', async () => {
  const idp = new FakeIdp(); const h = await harness({ fetch: idp.fetch });
  try {
    assert.equal((await h.call('dara', 'PUT', '/v1/tenant/identity', { ...OIDC_SETTINGS, directory: { kind: 'scim' } })).status, 200);
    const token = (await h.call('dara', 'POST', '/v1/tenant/identity/scim-token')).body.token;
    const s = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const code = idp.authorize(s.body.authorizationUrl, 'ada@acme.example');
    const cb = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s.body.state, code });
    const bearer = { authorization: `Bearer ${cb.body.token}` };
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, bearer)).status, 200);
    // the person the IdP knew from sign-in is the same person SCIM talks about (matched by email)
    const found = await h.call('', 'GET', `/scim/v2/Users?filter=${encodeURIComponent('userName eq "ada@acme.example"')}`, undefined, { authorization: `Bearer ${token}` });
    assert.equal(found.body.totalResults, 1);
    await h.call('', 'PATCH', '/scim/v2/Users/ada@acme.example', { Operations: [{ op: 'replace', path: 'active', value: false }] }, { authorization: `Bearer ${token}` });
    assert.equal((await h.call('', 'GET', '/v1/types', undefined, bearer)).status, 401, 'the session stops working at once');
    const s2 = await h.call('', 'POST', '/v1/auth/oidc/start', { email: 'ada@acme.example' });
    const c2 = idp.authorize(s2.body.authorizationUrl, 'ada@acme.example');
    const again = await h.call('', 'POST', '/v1/auth/oidc/callback', { state: s2.body.state, code: c2 });
    assert.equal(again.status, 403); assert.equal(again.body.error.code, 'ACCESS_REMOVED');
    assert.equal((await h.call('dara', 'GET', '/v1/tenant/identity/people')).body[0].active, false);
  } finally { await h.close(); }
});
