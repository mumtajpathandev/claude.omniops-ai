import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

test('ROL-014, ROL-015: anyone the identity source vouches for is a read-only viewer by default', async () => {
  const { router, db } = testDb();
  const app = createApp({
    router, directory: devDirectory(), connectorFor: () => new SimConnector(),
    identify: (id) => (id === 'new.hire' ? { tenantId: 'acme', email: 'new.hire@acme.example' } : id === 'bare' || id === 'ghost' ? { tenantId: 'acme' } : undefined),
  });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  try {
    assert.equal((await call('stranger', 'GET', '/v1/types')).status, 401, 'unknown to the identity source: no access');
    assert.equal((await call('new.hire', 'GET', '/v1/types')).status, 200, 'a new colleague can read without any grant');
    assert.equal((await call('bare', 'GET', '/v1/types')).status, 200, 'an email address is not needed to read');
    assert.equal((await call('new.hire', 'POST', '/v1/types', { name: 'X', fieldLines: 'Name: Text' })).status, 403, 'viewers cannot change anything');
    assert.equal((await call('new.hire', 'GET', '/v1/tenant/roles')).status, 403);
    assert.deepEqual(await db.rolesFor('acme', 'new.hire'), [], 'no named roles by default');
    // a tenant administrator can give a role to a colleague who has not signed in yet, but not to someone the identity source does not know
    assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'ghost', role: 'auditor' })).status, 201);
    assert.equal((await call('dara', 'POST', '/v1/tenant/roles', { userId: 'nobody', role: 'auditor' })).status, 422);
  } finally { app.server.close(); await db.close(); }
});

test('NTF-012: quiet hours and digests hold only asset-change email; the digest sends once and clears the queue', async () => {
  const { OutboxMailer } = await import('@omniops/notify');
  const { router, db } = testDb(); const box = new OutboxMailer();
  const app = createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector(), mailer: box, clock: { now: () => Date.parse('2026-12-07T10:00:00Z') } });
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address(); const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  try {
    assert.deepEqual((await call('chen', 'GET', '/v1/notifications/preferences')).body, {});
    assert.equal((await call('chen', 'PUT', '/v1/notifications/preferences', { digest: 'monthly' })).status, 422);
    assert.equal((await call('chen', 'PUT', '/v1/notifications/preferences', { digest: 'daily' })).status, 200);
    assert.equal((await call('aisha', 'PUT', '/v1/notifications/preferences', { assetChangeInAppOnly: true })).status, 200);
    assert.deepEqual((await call('chen', 'POST', '/v1/notifications/digest')).body, { sent: 0 });
    await db.putType('acme', { id: 'ty-1', tenantId: 'acme', kind: 'asset', family: 'custom', name: 'X', version: { major: 1, minor: 0 }, fields: [{ id: 'f', name: 'N', type: 'Text', managed: true }], identityKey: ['f'], source: 's', scope: '', schedule: { frequency: 'Hourly', mode: 'balanced', expectedCount: 1, fullReconciliation: 'Weekly' }, retry: { attempts: 3, waitMinutes: 5 }, retentionDays: 90, audience: '', owner: 'elena' });
    const up = await call('dara', 'POST', '/v1/types/ty-1/uploads', { fileName: 'a.csv', csv: 'N\nrow1\n' });
    await call('elena', 'POST', `/v1/uploads/${up.body.id}/approve`, {});
    await app.idle();
    const mine = (await call('chen', 'GET', '/v1/notifications')).body;
    assert.equal(mine[0].status, 'held', 'chen chose a daily digest');
    assert.equal(box.sent.filter((m) => m.to === 'chen@acme.example').length, 0);
    assert.equal((await call('aisha', 'GET', '/v1/notifications')).body.length, 0, 'L1 gets no asset-change notices');
    const d = await call('chen', 'POST', '/v1/notifications/digest');
    assert.equal(d.body.sent, 1); assert.equal(d.body.status, 'sent');
    assert.match(box.sent.at(-1)!.subject, /digest/);
    assert.deepEqual((await call('chen', 'POST', '/v1/notifications/digest')).body, { sent: 0 });
    const dara = (await call('dara', 'GET', '/v1/notifications')).body;
    assert.ok(dara.every((n: { status: string }) => n.status !== 'held'), 'approval notices are never held');
  } finally { app.server.close(); await db.close(); }
});
