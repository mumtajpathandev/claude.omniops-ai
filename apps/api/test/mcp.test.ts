import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SimConnector } from '@omniops/collector';
import { createApp } from '../src/app.ts';
import { devDirectory } from '../src/auth.ts';
import { testDb } from './helpers.ts';

const { router, db } = testDb();
const app = createApp({ router, directory: devDirectory(), connectorFor: () => new SimConnector() });
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, () => r()));
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
after(async () => { await app.idle(); app.server.close(); await db.close(); });
async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-principal': who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: await res.json() };
}
const mcp = {
  name: 'cost-explorer', origin: 'org-built', description: 'Reads cost data', transport: 'http', url: 'https://mcp.acme.example/cost', version: '1.0.0',
  owner: 'finops', repoUrl: 'https://github.com/acme/cost-mcp', authRef: 'vault:mcp/cost', dataClasses: ['cost'],
  tools: [{ name: 'get_costs', access: 'read' }, { name: 'tag_asset', access: 'write' }],
};
let id = '';

test('MCP-005: L4 and above, or the MCP dashboard administrator, register an MCP; others are refused; bad input says why', async () => {
  assert.equal((await call('chen', 'POST', '/v1/mcp', mcp)).status, 403);
  assert.equal((await call('dara', 'POST', '/v1/mcp', { ...mcp, name: 'X' })).body.error.code, 'INVALID_MCP');
  const ok = await call('dara', 'POST', '/v1/mcp', mcp);
  assert.equal(ok.status, 201); assert.equal(ok.body.status, 'pending-review');
  assert.deepEqual(ok.body.agentTools, [], 'nothing for agents until approved');
  assert.deepEqual(ok.body.blockedForAgents, ['tag_asset']);
  id = ok.body.id;
  assert.equal((await call('dara', 'POST', '/v1/mcp', mcp)).body.error.message.includes('already registered'), true);
  assert.equal((await call('ben', 'POST', '/v1/mcp', { ...mcp, name: 'other-mcp' })).status, 201, 'ben holds the MCP dashboard administrator role at level L2');
});

test('MCP-003: everyone sees approved MCPs; reviewers also see the ones in progress', async () => {
  assert.deepEqual((await call('aisha', 'GET', '/v1/mcp')).body, []);
  assert.equal((await call('aisha', 'GET', `/v1/mcp/${id}`)).status, 404, 'not approved, so not visible');
  assert.equal((await call('ben', 'GET', '/v1/mcp')).body.length, 2);
  assert.equal((await call('ben', 'GET', `/v1/mcp/${id}`)).status, 200);
  assert.equal((await call('zoe', 'GET', `/v1/mcp/${id}`)).status, 404, 'another tenant never sees it');
});

test('MCP-006: a different reviewer approves; the submitter and non-reviewers cannot', async () => {
  assert.equal((await call('dara', 'POST', `/v1/mcp/${id}/approve`, {})).status, 403, 'dara submitted it');
  assert.equal((await call('chen', 'POST', `/v1/mcp/${id}/approve`, {})).status, 404, 'chen cannot even see an MCP in review');
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/frobnicate`, {})).status, 404);
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/reject`, {})).body.error.code, 'REASON_REQUIRED');
  const ok = await call('ben', 'POST', `/v1/mcp/${id}/approve`, { reason: 'reviewed the tools' });
  assert.equal(ok.status, 200); assert.equal(ok.body.status, 'approved');
  assert.deepEqual(ok.body.agentTools, ['get_costs']);
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/approve`, {})).status, 409);
});

test('MCP-008: an approved MCP has a copyable setting with a vault placeholder; unapproved has none', async () => {
  const cfg = await call('aisha', 'GET', `/v1/mcp/${id}/config`);
  assert.equal(cfg.body.mcpServers['cost-explorer'].headers.Authorization, 'Bearer ${vault:mcp/cost}');
  assert.equal((await call('aisha', 'GET', '/v1/mcp')).body.length, 1);
  const list = (await call('ben', 'GET', '/v1/mcp')).body;
  const pending = list.find((m: { status: string }) => m.status === 'pending-review');
  assert.equal((await call('ben', 'GET', `/v1/mcp/${pending.id}/config`)).body.error.code, 'NOT_APPROVED');
});

test('MCP-007: a change to what was reviewed sends an approved MCP back to review; a harmless change does not', async () => {
  assert.equal((await call('chen', 'PUT', `/v1/mcp/${id}`, { description: 'x' })).status, 403);
  assert.equal((await call('dara', 'PUT', `/v1/mcp/${id}`, { url: 'http://insecure' })).body.error.code, 'INVALID_MCP');
  const harmless = await call('dara', 'PUT', `/v1/mcp/${id}`, { description: 'Reads cost data by service' });
  assert.equal(harmless.body.status, 'approved'); assert.equal(harmless.body.description, 'Reads cost data by service');
  const changed = await call('dara', 'PUT', `/v1/mcp/${id}`, { version: '1.1.0', tools: [...mcp.tools, { name: 'delete_tag', access: 'write' }] });
  assert.equal(changed.body.status, 'pending-review');
  assert.deepEqual(changed.body.agentTools, [], 'no agent can use it while it is in review');
  assert.equal((await call('aisha', 'GET', '/v1/mcp')).body.length, 0);
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/approve`, {})).status, 200);
});

test('MCP-009: block with a reason, deprecate, and restore', async () => {
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/block`, {})).body.error.code, 'REASON_REQUIRED');
  const b = await call('ben', 'POST', `/v1/mcp/${id}/block`, { reason: 'vulnerability found' });
  assert.equal(b.body.status, 'blocked'); assert.deepEqual(b.body.agentTools, []);
  assert.equal((await call('aisha', 'GET', '/v1/mcp')).body.length, 0);
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/restore`, {})).body.status, 'pending-review');
  assert.equal((await call('ben', 'POST', `/v1/mcp/${id}/submit`, {})).status, 409, 'already in review');
  assert.equal((await call('farid', 'POST', `/v1/mcp/${id}/approve`, {})).status, 200, 'a tenant administrator includes the MCP role');
  assert.equal((await call('farid', 'POST', `/v1/mcp/${id}/deprecate`, { reason: 'replaced' })).body.status, 'deprecated');
  assert.equal((await call('dara', 'POST', `/v1/mcp/${id}/submit`, {})).status, 409);
  assert.equal((await call('chen', 'POST', `/v1/mcp/${id}/block`, { reason: 'x' })).status, 404, 'not visible to chen');
  assert.equal((await call('aisha', 'POST', `/v1/mcp/${id}/block`, { reason: 'x' })).status, 404);
  assert.equal((await call('dara', 'POST', '/v1/mcp/nope/submit', {})).status, 404);
});
