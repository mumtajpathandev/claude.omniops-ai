/** MCP repository (MASTER-PRD MCP-001 to MCP-010): the MCP servers an organisation allows, including the ones it built itself. */

export type Origin = 'org-built' | 'third-party';
export type Transport = 'http' | 'stdio';
export type McpStatus = 'draft' | 'pending-review' | 'approved' | 'rejected' | 'deprecated' | 'blocked';
export type Access = 'read' | 'write';

export interface McpTool { name: string; access: Access; description: string }
export interface McpEntry {
  id: string; tenantId: string; name: string; origin: Origin; description: string;
  transport: Transport;
  /** https address of a remote server. */
  url?: string;
  /** Program and arguments of a local server. */
  command?: string; args?: string[];
  version: string; owner: string; repoUrl?: string;
  tools: McpTool[];
  /** Kinds of data the server can reach, for example "inventory" or "cost". */
  dataClasses: string[];
  /** Vault reference for the credential. Never the credential itself (SEC-005). */
  authRef?: string;
  status: McpStatus;
  submittedBy: string; decidedBy?: string; reason?: string;
  /** Changes whenever something that was reviewed changes. */
  fingerprint: string;
}

const SECRET = /pass|secret|token|api.?key|credential|bearer/i;
const SLUG = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;

/** What a review looks at. A change to any of these sends an approved entry back to review (MCP-007). */
export function fingerprintOf(e: Pick<McpEntry, 'transport' | 'url' | 'command' | 'args' | 'tools' | 'dataClasses' | 'version' | 'authRef'>): string {
  return JSON.stringify([e.transport, e.url ?? '', e.command ?? '', e.args ?? [], [...e.tools].map((t) => `${t.name}:${t.access}`).sort(), [...e.dataClasses].sort(), e.version, e.authRef ?? '']);
}

export type Checked = { ok: true; entry: Omit<McpEntry, 'id' | 'tenantId' | 'status' | 'submittedBy' | 'fingerprint'> } | { ok: false; error: string };

/** Turns untrusted input into an entry or says what is wrong. */
export function validateEntry(input: Record<string, unknown>, existingNames: string[] = []): Checked {
  for (const k of Object.keys(input)) {
    if (SECRET.test(k) && k !== 'authRef') return { ok: false, error: `“${k}” looks like a secret. Keep credentials in the vault and send only authRef.` };
  }
  const str = (k: string) => (input[k] === undefined ? '' : String(input[k]).trim());
  const name = str('name');
  if (!SLUG.test(name)) return { ok: false, error: 'name must be 3 to 40 lowercase letters, digits or dashes, starting with a letter, for example “cost-explorer”.' };
  if (existingNames.includes(name)) return { ok: false, error: `An MCP named “${name}” is already registered.` };
  const origin = str('origin');
  if (origin !== 'org-built' && origin !== 'third-party') return { ok: false, error: 'origin must be org-built or third-party.' };
  const transport = str('transport');
  if (transport !== 'http' && transport !== 'stdio') return { ok: false, error: 'transport must be http or stdio.' };
  if (!str('description')) return { ok: false, error: 'Say what this MCP is for.' };
  if (!str('owner')) return { ok: false, error: 'Every MCP needs an owner.' };
  if (!/^\d+\.\d+\.\d+$/.test(str('version'))) return { ok: false, error: 'version must look like 1.2.0.' };
  if (transport === 'http' && !/^https:\/\/[^\s/]+\S*$/.test(str('url'))) return { ok: false, error: 'A remote MCP needs an https url.' };
  if (transport === 'stdio' && !str('command')) return { ok: false, error: 'A local MCP needs the command that starts it.' };
  if (input['authRef'] !== undefined && !/^vault:\S+$/.test(str('authRef'))) return { ok: false, error: 'authRef must look like vault:path/name.' };
  if (origin === 'org-built' && !/^https:\/\/\S+$/.test(str('repoUrl'))) return { ok: false, error: 'An MCP built by your organisation needs the https address of its repository.' };
  const toolsIn = Array.isArray(input['tools']) ? (input['tools'] as Record<string, unknown>[]) : [];
  if (!toolsIn.length) return { ok: false, error: 'List the tools this MCP offers, each marked read or write.' };
  const tools: McpTool[] = [];
  for (const t of toolsIn) {
    const tn = String(t?.['name'] ?? '').trim();
    const access = t?.['access'];
    if (!tn) return { ok: false, error: 'Every tool needs a name.' };
    if (access !== 'read' && access !== 'write') return { ok: false, error: `Tool “${tn}” must be marked read or write.` };
    if (tools.some((x) => x.name === tn)) return { ok: false, error: `Tool “${tn}” is listed twice.` };
    tools.push({ name: tn, access, description: String(t?.['description'] ?? '').trim() });
  }
  const dataClasses = Array.isArray(input['dataClasses']) ? (input['dataClasses'] as unknown[]).map((d) => String(d).trim()).filter(Boolean) : [];
  const entry = {
    name, origin: origin as Origin, description: str('description'), transport: transport as Transport,
    ...(transport === 'http' ? { url: str('url') } : { command: str('command'), args: Array.isArray(input['args']) ? (input['args'] as unknown[]).map(String) : [] }),
    version: str('version'), owner: str('owner'), ...(str('repoUrl') ? { repoUrl: str('repoUrl') } : {}),
    tools, dataClasses, ...(str('authRef') ? { authRef: str('authRef') } : {}),
  };
  return { ok: true, entry };
}

/**
 * Which tools an agent may use from an entry (MCP-004). Only approved entries count, and tools that can change things are never
 * given to agents (PRN-005, SAF-005): they are listed so people can see them, but marked not usable by agents.
 */
export function agentTools(e: McpEntry): McpTool[] {
  return e.status === 'approved' ? e.tools.filter((t) => t.access === 'read') : [];
}
export const blockedForAgents = (e: McpEntry): McpTool[] => e.tools.filter((t) => t.access === 'write');

/** The setting a person pastes into an MCP client. It carries a vault placeholder, never a credential (MCP-008). */
export function clientConfig(e: McpEntry): Record<string, unknown> {
  const server = e.transport === 'http'
    ? { type: 'http', url: e.url, ...(e.authRef ? { headers: { Authorization: `Bearer \${${e.authRef}}` } } : {}) }
    : { command: e.command, args: e.args ?? [], ...(e.authRef ? { env: { MCP_CREDENTIAL: `\${${e.authRef}}` } } : {}) };
  return { mcpServers: { [e.name]: server } };
}

export type Move = { ok: true; entry: McpEntry } | { ok: false; code: string; reason: string };
const bad = (code: string, reason: string): Move => ({ ok: false, code, reason });

/** Moves an entry through its lifecycle (MCP-005 to MCP-007). Who may do each move is decided by the caller's authorization check. */
export function transition(e: McpEntry, to: 'submit' | 'approve' | 'reject' | 'block' | 'deprecate' | 'restore', by: string, reason = ''): Move {
  const s = e.status;
  switch (to) {
    case 'submit':
      return s === 'draft' || s === 'rejected' || s === 'approved' ? { ok: true, entry: { ...e, status: 'pending-review', submittedBy: by, reason: '' } } : bad('BAD_STATE', `An MCP that is ${s} cannot be submitted.`);
    case 'approve':
      return s === 'pending-review' ? { ok: true, entry: { ...e, status: 'approved', decidedBy: by, reason } } : bad('BAD_STATE', `Nothing to approve: the MCP is ${s}.`);
    case 'reject':
      if (s !== 'pending-review') return bad('BAD_STATE', `Nothing to reject: the MCP is ${s}.`);
      return reason.trim() ? { ok: true, entry: { ...e, status: 'rejected', decidedBy: by, reason } } : bad('REASON_REQUIRED', 'Say why it was rejected.');
    case 'block':
      if (s === 'blocked') return bad('BAD_STATE', 'The MCP is already blocked.');
      return reason.trim() ? { ok: true, entry: { ...e, status: 'blocked', decidedBy: by, reason } } : bad('REASON_REQUIRED', 'Say why it is blocked.');
    case 'deprecate':
      return s === 'approved' ? { ok: true, entry: { ...e, status: 'deprecated', decidedBy: by, reason } } : bad('BAD_STATE', `Only an approved MCP can be deprecated; this one is ${s}.`);
    case 'restore':
      return s === 'blocked' || s === 'deprecated' ? { ok: true, entry: { ...e, status: 'pending-review', submittedBy: by, reason: '' } } : bad('BAD_STATE', `Nothing to restore: the MCP is ${s}.`);
  }
}
