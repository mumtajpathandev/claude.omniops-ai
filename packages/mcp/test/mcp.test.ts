import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEntry, fingerprintOf, agentTools, blockedForAgents, clientConfig, transition, type McpEntry } from '../src/index.ts';

const good = {
  name: 'cost-explorer', origin: 'org-built', description: 'Reads cost data', transport: 'http', url: 'https://mcp.acme.example/cost',
  version: '1.2.0', owner: 'finops', repoUrl: 'https://github.com/acme/cost-mcp', authRef: 'vault:mcp/cost',
  tools: [{ name: 'get_costs', access: 'read', description: 'Cost by service' }, { name: 'tag_asset', access: 'write' }], dataClasses: ['cost'],
};
const err = (o: Record<string, unknown>, names: string[] = []) => { const r = validateEntry(o, names); return r.ok ? '' : r.error; };
const entry = (over: Partial<McpEntry> = {}): McpEntry => {
  const r = validateEntry(good);
  assert.ok(r.ok);
  return { ...r.entry, id: 'mcp-1', tenantId: 'acme', status: 'draft', submittedBy: 'dara', fingerprint: fingerprintOf(r.entry), ...over } as McpEntry;
};

test('validation: every mistake gets a plain reason', () => {
  assert.equal(err(good), '');
  assert.match(err({ ...good, name: 'X' }), /name must be/);
  assert.match(err(good, ['cost-explorer']), /already registered/);
  assert.match(err({ ...good, origin: 'mine' }), /origin/);
  assert.match(err({ ...good, transport: 'ws' }), /transport/);
  assert.match(err({ ...good, description: '' }), /what this MCP is for/);
  assert.match(err({ ...good, owner: '' }), /owner/);
  assert.match(err({ ...good, version: '1.2' }), /version/);
  assert.match(err({ ...good, url: 'http://x' }), /https url/);
  assert.match(err({ ...good, transport: 'stdio' }), /command/);
  assert.match(err({ ...good, authRef: 'plain' }), /vault:/);
  assert.match(err({ ...good, repoUrl: undefined }), /repository/);
  assert.match(err({ ...good, tools: [] }), /List the tools/);
  assert.match(err({ ...good, tools: undefined }), /List the tools/);
  assert.match(err({ ...good, tools: [{ name: '', access: 'read' }] }), /needs a name/);
  assert.match(err({ ...good, tools: [null] }), /needs a name/);
  assert.match(err({ ...good, tools: [{ name: 'a', access: 'x' }] }), /read or write/);
  assert.match(err({ ...good, tools: [{ name: 'a', access: 'read' }, { name: 'a', access: 'read' }] }), /twice/);
});

test('secrets are refused; a vault reference is accepted; a local server keeps its command and arguments', () => {
  for (const k of ['password', 'apiKey', 'token', 'bearer', 'secret', 'credentials']) assert.match(err({ ...good, [k]: 'x' }), /looks like a secret/, k);
  const local = validateEntry({ ...good, origin: 'third-party', repoUrl: undefined, transport: 'stdio', url: undefined, command: 'npx', args: ['-y', 'pkg'], dataClasses: undefined, authRef: undefined, tools: [{ name: 'a', access: 'read' }] });
  assert.ok(local.ok);
  assert.deepEqual([local.entry.command, local.entry.args, local.entry.dataClasses, local.entry.authRef], ['npx', ['-y', 'pkg'], [], undefined]);
  const noArgs = validateEntry({ ...good, transport: 'stdio', command: 'tool' });
  assert.ok(noArgs.ok); assert.deepEqual(noArgs.entry.args, []);
  assert.equal(noArgs.ok && noArgs.entry.tools[1]!.description, '');
});

test('MCP-004: agents get only the read tools of an approved MCP; write tools are listed but never given to agents', () => {
  const e = entry();
  assert.deepEqual(agentTools(e), [], 'not approved yet');
  const approved = { ...e, status: 'approved' as const };
  assert.deepEqual(agentTools(approved).map((t) => t.name), ['get_costs']);
  assert.deepEqual(blockedForAgents(approved).map((t) => t.name), ['tag_asset']);
});

test('MCP-008: the client setting carries a vault placeholder, never a credential', () => {
  const remote = clientConfig(entry());
  assert.deepEqual(remote, { mcpServers: { 'cost-explorer': { type: 'http', url: 'https://mcp.acme.example/cost', headers: { Authorization: 'Bearer ${vault:mcp/cost}' } } } });
  const anon = clientConfig(entry({ authRef: undefined }));
  assert.deepEqual((anon.mcpServers as any)['cost-explorer'], { type: 'http', url: 'https://mcp.acme.example/cost' });
  const local = clientConfig(entry({ transport: 'stdio', command: 'npx', args: ['-y', 'p'] }));
  assert.deepEqual((local.mcpServers as any)['cost-explorer'], { command: 'npx', args: ['-y', 'p'], env: { MCP_CREDENTIAL: '${vault:mcp/cost}' } });
  const bare = clientConfig(entry({ transport: 'stdio', command: 'x', args: undefined, authRef: undefined }));
  assert.deepEqual((bare.mcpServers as any)['cost-explorer'], { command: 'x', args: [] });
});

test('MCP-007: the fingerprint changes when a reviewed property changes, and not when a description does', () => {
  const e = entry();
  assert.equal(fingerprintOf(e), entry({ description: 'something else' }).fingerprint);
  assert.notEqual(fingerprintOf(e), fingerprintOf({ ...e, version: '1.3.0' }));
  assert.notEqual(fingerprintOf(e), fingerprintOf({ ...e, tools: [...e.tools, { name: 'x', access: 'write', description: '' }] }));
  assert.equal(fingerprintOf(e), fingerprintOf({ ...e, tools: [...e.tools].reverse() }), 'order does not matter');
});

test('lifecycle: submit, approve, reject, block, deprecate, restore, and the wrong moves', () => {
  const d = entry();
  const s = transition(d, 'submit', 'dara'); assert.ok(s.ok); assert.equal(s.entry.status, 'pending-review');
  assert.equal(transition(s.entry, 'submit', 'dara').ok, false, 'cannot submit twice');
  const a = transition(s.entry, 'approve', 'farid', 'looks fine'); assert.ok(a.ok); assert.equal(a.entry.status, 'approved'); assert.equal(a.entry.decidedBy, 'farid');
  assert.equal(transition(a.entry, 'approve', 'farid').ok, false);
  assert.equal(transition(d, 'approve', 'farid').ok, false);
  assert.ok(transition(a.entry, 'submit', 'dara').ok, 'an approved MCP that changed goes back to review');
  const r0 = transition(s.entry, 'reject', 'farid', ''); assert.ok(!r0.ok && r0.code === 'REASON_REQUIRED');
  const r = transition(s.entry, 'reject', 'farid', 'no owner'); assert.ok(r.ok); assert.equal(r.entry.status, 'rejected');
  assert.equal(transition(d, 'reject', 'farid', 'x').ok, false);
  assert.ok(transition(r.entry, 'submit', 'dara').ok, 'a rejected MCP can be fixed and resubmitted');
  const b0 = transition(a.entry, 'block', 'farid', ' '); assert.ok(!b0.ok && b0.code === 'REASON_REQUIRED');
  const b = transition(a.entry, 'block', 'farid', 'vulnerable'); assert.ok(b.ok); assert.equal(b.entry.status, 'blocked');
  assert.equal(transition(b.entry, 'block', 'farid', 'again').ok, false);
  assert.deepEqual(agentTools(b.entry), [], 'blocked means no tools');
  const dep = transition(a.entry, 'deprecate', 'farid', 'replaced'); assert.ok(dep.ok); assert.equal(dep.entry.status, 'deprecated');
  assert.equal(transition(d, 'deprecate', 'farid').ok, false);
  const back = transition(b.entry, 'restore', 'farid'); assert.ok(back.ok); assert.equal(back.entry.status, 'pending-review');
  assert.equal(transition(d, 'restore', 'farid').ok, false);
});
