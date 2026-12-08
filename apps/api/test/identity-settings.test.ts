import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminRows, emptySettings, evaluateGroups, isPublicHttpsUrl, validateIdentitySettings } from '../src/identity/settings.ts';
import { OIDC_SETTINGS } from './idp-fixture.ts';

const ok = (o: Record<string, unknown>) => { const r = validateIdentitySettings(o); assert.ok(r.ok, r.ok ? '' : r.error); return r.settings; };
const bad = (o: Record<string, unknown>, re: RegExp) => { const r = validateIdentitySettings(o); assert.equal(r.ok, false); if (!r.ok) assert.match(r.error, re); };

test('IDN-001: a complete OIDC setting is accepted and normalised; viewer stays the default', () => {
  const s = ok({ ...OIDC_SETTINGS, allowedEmailDomains: ['@ACME.example', 'acme.example', 'corp.acme.example'] });
  assert.deepEqual(s.allowedEmailDomains, ['acme.example', 'corp.acme.example']);
  assert.equal(s.defaultAccess, 'viewer');
  assert.equal(s.clientSecretRef, 'vault:identity/acme');
  assert.deepEqual(ok({}).provider, 'none');
  assert.deepEqual(emptySettings().directory, { kind: 'none', syncIntervalMinutes: 60 });
});

test('IDN-001, SEC-005: anything that looks like a secret is refused; only vault references are stored', () => {
  bad({ ...OIDC_SETTINGS, clientSecret: 'abc' }, /clientSecret.*looks like a secret/);
  bad({ ...OIDC_SETTINGS, directory: { kind: 'okta', orgUrl: 'https://acme.okta.com', apiToken: 'x' } }, /apiToken/);
  bad({ ...OIDC_SETTINGS, clientId: '-----BEGIN PRIVATE KEY-----abc' }, /looks like a secret or key/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: 'x', role: 'auditor', password: 'p' }] }, /password/);
  bad({ ...OIDC_SETTINGS, clientSecretRef: 'hunter2' }, /vault:path\/name/);
  bad({ ...OIDC_SETTINGS, clientSecretRef: '' }, /client secret reference is needed/);
});

test('IDN-001: provider and field rules, each with a plain reason', () => {
  bad({ provider: 'ldap' }, /Sign-in method/);
  bad({ ...OIDC_SETTINGS, issuer: 'http://idp.acme.example' }, /public https/);
  bad({ ...OIDC_SETTINGS, issuer: 'https://localhost' }, /public https/);
  bad({ ...OIDC_SETTINGS, issuer: 'https://10.0.0.1' }, /public https/);
  bad({ ...OIDC_SETTINGS, issuer: 'https://idp.acme.example?x=1' }, /public https/);
  bad({ ...OIDC_SETTINGS, clientId: '' }, /client id/);
  bad({ ...OIDC_SETTINGS, allowedEmailDomains: [] }, /at least one allowed email domain/);
  bad({ ...OIDC_SETTINGS, allowedEmailDomains: 'acme.example' }, /list of domains/);
  bad({ ...OIDC_SETTINGS, allowedEmailDomains: ['not a domain'] }, /not a domain name/);
  bad({ ...OIDC_SETTINGS, allowedEmailDomains: Array.from({ length: 51 }, (_, i) => `d${i}.example`) }, /At most 50/);
  const saml = ok({ provider: 'saml-metadata-later', samlMetadataUrl: 'https://idp.acme.example/metadata', allowedEmailDomains: [] });
  assert.equal(saml.samlMetadataUrl, 'https://idp.acme.example/metadata');
  assert.equal(ok({ provider: 'saml-metadata-later' }).samlMetadataUrl, undefined);
  bad({ provider: 'saml-metadata-later', samlMetadataUrl: 'http://x.example/m' }, /SAML metadata/);
});

test('IDN-003, ROL-014: group rows give a level, a role or both; no match means viewer; the super administrator is never given by a group', () => {
  bad({ ...OIDC_SETTINGS, groupMapping: 'x' }, /list of rows/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: '', level: 'L2' }] }, /needs a group name/);
  bad({ ...OIDC_SETTINGS, groupMapping: [null] }, /needs a group name/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: 'g', level: 'L9' }] }, /level must be/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: 'g', role: 'king' }] }, /role must be/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: 'g', role: 'tenant-super-admin' }] }, /exactly one person/);
  bad({ ...OIDC_SETTINGS, groupMapping: [{ group: 'g' }] }, /needs a level, a role, or both/);
  bad({ ...OIDC_SETTINGS, groupMapping: Array.from({ length: 201 }, (_, i) => ({ group: `g${i}`, level: 'L2' })) }, /At most 200/);
  const rules = ok(OIDC_SETTINGS).groupMapping;
  assert.deepEqual(evaluateGroups(rules, []), { level: 'L1', roles: [] }, 'nobody matched: viewer');
  assert.deepEqual(evaluateGroups(rules, ['ENG']), { level: 'L3', roles: [] }, 'case-insensitive');
  assert.deepEqual(evaluateGroups(rules, ['eng', 'platform-owners', 'auditors']), { level: 'L5', roles: ['auditor', 'mcp-dashboard-admin'] }, 'highest level, union of roles');
  assert.deepEqual(evaluateGroups([{ group: 'x', level: 'L2' }, { group: 'y', level: 'L1' }], ['x', 'y']), { level: 'L2', roles: [] });
  assert.deepEqual(evaluateGroups([{ group: 'x', role: 'tenant-super-admin' }], ['x']), { level: 'L1', roles: [] }, 'defence in depth');
  assert.equal(adminRows([{ group: 'B', role: 'tenant-admin' }, { group: 'a', role: 'tenant-admin' }, { group: 'c', role: 'auditor' }]), '["a","b"]');
});

test('IDN-002: directory source rules per provider', () => {
  bad({ directory: { kind: 'ldap' } }, /Directory source must be/);
  bad({ directory: { kind: 'scim', syncIntervalMinutes: 5 } }, /between 15 and 1440/);
  bad({ directory: { kind: 'scim', syncIntervalMinutes: 'soon' } }, /between 15 and 1440/);
  assert.equal(ok({ directory: { kind: 'scim' } }).directory.syncIntervalMinutes, 60);
  bad({ directory: { kind: 'microsoft-graph', azureTenantId: '!', clientId: 'c', clientSecretRef: 'vault:a/b' } }, /directory \(tenant\) id/);
  bad({ directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientSecretRef: 'vault:a/b' } }, /application \(client\) id/);
  bad({ directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientId: 'c' } }, /client secret reference is needed/);
  bad({ directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientId: 'c', clientSecretRef: 'nope' } }, /vault:path/);
  assert.equal(ok({ directory: { kind: 'microsoft-graph', azureTenantId: 'acme.onmicrosoft.com', clientId: 'c', clientSecretRef: 'vault:a/b', syncIntervalMinutes: 30 } }).directory.clientId, 'c');
  bad({ directory: { kind: 'google-workspace', customerId: '!', adminEmail: 'a@acme.example', serviceAccountRef: 'vault:g/k' } }, /customer id/);
  bad({ directory: { kind: 'google-workspace', adminEmail: 'nope', serviceAccountRef: 'vault:g/k' } }, /administrator/);
  bad({ directory: { kind: 'google-workspace', adminEmail: 'a@acme.example' } }, /service account key reference is needed/);
  const g = ok({ directory: { kind: 'google-workspace', adminEmail: 'a@acme.example', serviceAccountRef: 'vault:g/k' } }).directory;
  assert.equal(g.customerId, 'my_customer');
  bad({ directory: { kind: 'okta', orgUrl: 'http://acme.okta.com', apiTokenRef: 'vault:o/t' } }, /organisation address/);
  bad({ directory: { kind: 'okta', orgUrl: 'https://acme.okta.com/path', apiTokenRef: 'vault:o/t' } }, /organisation address/);
  bad({ directory: { kind: 'okta', orgUrl: 'https://acme.okta.com' } }, /API token reference is needed/);
  assert.equal(ok({ directory: { kind: 'okta', orgUrl: 'https://acme.okta.com/', apiTokenRef: 'vault:o/t' } }).directory.orgUrl, 'https://acme.okta.com');
});

test('IDN-001: only public https addresses are called from the server', () => {
  assert.equal(isPublicHttpsUrl('https://login.example.com/x'), true);
  for (const u of ['http://a.example.com', 'https://user:pw@a.example.com', 'https://a.example.com/#f', 'https://intranet', 'https://a.internal', 'https://127.0.0.1', 'https://[::1]/', 'not a url', 'https://svc.local']) assert.equal(isPublicHttpsUrl(u), false, u);
});
