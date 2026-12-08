import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import {
  approve, auditEvent, authorize, initiate, onEvidenceChanged, protect, reject, unlock, withdraw, revoke,
  directRolesOf, hasRole, ROLE_NAMES, ROLE_RANK, type Action, type AuditEvent, type Principal, type Result, type RoleName, type StaleRecord, type Transition,
} from '@omniops/domain';
import {
  applySchema, planBulk, parseCsv, readXlsx, rejectedCsv, templateCsv, writeXlsx, type BulkOptions, type BulkPlan,
  checkFrequency, impactPreview, parseFieldLines, slug, validateDefinition,
  type FieldDef, type TypeDefinition,
} from '@omniops/catalog';
import {
  FailureTracker, LeaseStore, RecordSink, WatermarkStore, runCollection,
  type Clock, type Connector, type RunMode,
} from '@omniops/collector';
import { clientConfig, fingerprintOf, transition as mcpMove, validateEntry as validateMcp, agentTools, blockedForAgents, type McpEntry } from '@omniops/mcp';
import { deliver, digestOf, disposition, mailerFor, validatePrefs, notificationsFor, OutboxMailer, SENDABLE, validateMailConfig, buildExecutiveDigest, executiveNotification, executiveRecipients, isoWeek, ASSET_CHANGE_ACTIONS, type Mailer } from '@omniops/notify';
import type { Directory } from './auth.ts';
import { Store, type UploadRecord } from './store.ts';
import type { IdentityFactory, IdentityModule } from './identity/module.ts';
import { refreshScorecard, scorecardView } from './scorecard.ts';

export interface Deps {
  store: Store;
  directory: Directory;
  clock?: Clock;
  sleep?: (ms: number) => Promise<void>;
  /** Resolves a connector for a tenant's source. Production wires real connectors here. */
  connectorFor: (tenantId: string, source: string, scope: string) => Connector;
  /** Email delivery. Defaults to an in-memory outbox until a provider is chosen (NTF-009). */
  mailer?: Mailer;
  /** Looks up a vault reference such as vault:mail/resend. Production reads the host's secret store; never the database. */
  secret?: (ref: string) => string | undefined;
  /**
   * The organisation's identity source (SSO claims, Microsoft Graph / Teams, SCIM, Google Workspace). Anyone it vouches for who is
   * not yet known gets the default **viewer** access: level L1, no named roles, read access only (ROL-014, ROL-015).
   */
  identify?: (id: string) => { tenantId: string; email?: string; level?: Principal['role'] } | undefined;
  /** Address of the app with no trailing slash, used for links in the weekly executive digest (DIG-001). Empty gives relative links. */
  appUrl?: string;
  /** Per-tenant single sign-on, SCIM and directory sync (DEC-22). Leave out to switch all of it off. */
  identity?: IdentityFactory;
  /** False refuses the development `x-principal` header, for a deployment that signs people in with single sign-on only. Default true. */
  devLogin?: boolean;
}

class HttpError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

const MIN = 60_000;
/** Largest request body in characters: a 10 MB file as base64 plus headroom (DAT-029). */
const MAX_BODY = 15_000_000;

export function createApp(deps: Deps): { server: Server; sink: RecordSink; watermarks: WatermarkStore; failures: FailureTracker; mailer: Mailer; identity: IdentityModule | undefined; idle: () => Promise<void> } {
  const { store, directory } = deps;
  const clock: Clock = deps.clock ?? { now: () => Date.now() };
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  const sink = new RecordSink();
  const watermarks = new WatermarkStore();
  const leases = new LeaseStore(clock);
  const failures = new FailureTracker(3);
  const nowDate = () => new Date(clock.now());

  const mailer = deps.mailer ?? new OutboxMailer();

  // A tenant with no role grants yet is seeded from the directory (development) or from provisioning (production).
  for (const t of new Set([...directory.values()].map((d) => d.tenantId))) {
    if (store.listGrants(t).length) continue;
    for (const d of [...directory.values()].filter((x) => x.tenantId === t)) for (const r of directRolesOf(d)) store.grant(t, d.id, r);
  }
  /** The directory says who someone is; the store says which roles they hold. */
  const resolve = (d: Principal): Principal => {
    const { agentAdmin: _a, auditor: _u, repoReviewer: _r, deployApprover: _d, roles: _o, ...rest } = d;
    return { ...rest, roles: store.rolesFor(d.tenantId, d.id) };
  };
  const inflight = new Set<Promise<unknown>>();
  /** Every audited event may notify people (NTF-005, NTF-006). Sending never blocks or fails the request. */
  const audit = (e: AuditEvent) => {
    store.addAudit(e);
    const members = [...directory.values()].filter((m) => m.tenantId === e.tenantId).map(resolve);
    for (const n of notificationsFor(e, { members, initiatorOf: (x) => store.getStale(x.tenantId, x.target)?.initiatorId ?? store.getUpload(x.tenantId, x.target)?.submittedBy })) {
      if (!store.addNotification(n)) continue;
      const held = disposition(n, store.getPrefs(n.tenantId, n.to), clock.now());
      if (held !== 'send') { store.updateNotification({ ...n, status: held === 'hold' ? 'held' : 'in-app' }); continue; }
      const job = deliver(n, mailerFor(store.getMailConfig(n.tenantId), mailer, deps.secret)).then((done) => store.updateNotification(done)).finally(() => inflight.delete(job));
      inflight.add(job);
    }
  };

  const idn = deps.identity?.({ store, directory, audit, now: nowDate, ...(deps.secret ? { secret: deps.secret } : {}) });

  function need(p: Principal, action: Action, tenantId: string, extra: { initiatorId?: string; role?: RoleName } = {}): void {
    const d = authorize(p, action, { tenantId, ...extra });
    if (!d.allowed) throw new HttpError(403, d.code, d.reason);
  }
  function unwrap<T>(r: Result<T>): T {
    if (r.ok) return r.value;
    const status = r.code === 'SELF_APPROVAL' || r.code === 'ROLE_TOO_LOW' || r.code === 'TENANT_MISMATCH' || r.code === 'NOT_INITIATOR' ? 403 : 409;
    throw new HttpError(status, r.code, r.reason);
  }
  function typeOr404(p: Principal, id: string): TypeDefinition {
    const t = store.getType(p.tenantId, id); // scoped lookup: another tenant's id is simply not found
    if (!t) throw new HttpError(404, 'NOT_FOUND', 'No such type.');
    return t;
  }
  function saveTransition(t: Transition): StaleRecord {
    store.putStale(t.record); audit(t.event); return t.record;
  }
  function staleOr404(p: Principal, assetId: string): StaleRecord {
    const s = store.getStale(p.tenantId, assetId);
    if (!s) throw new HttpError(404, 'NOT_FOUND', 'No stale record for this asset.');
    return s;
  }
  /** Evidence is whatever the platform last collected, never what the client says (DAT-022). */
  function currentEvidence(tenantId: string, assetId: string): string {
    for (const t of store.listTypes(tenantId)) {
      const r = sink.list(tenantId, t.id).find((x) => x.id === assetId);
      if (r) return r.hash;
    }
    throw new HttpError(404, 'NO_EVIDENCE', 'No collected evidence for this asset.');
  }

  async function route(req: IncomingMessage, body: any): Promise<{ status: number; json: unknown }> {
    const url = new URL(req.url!, 'http://x');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method!;
    if (method === 'GET' && path === '/v1/health') return { status: 200, json: { ok: true } };

    // Public identity routes: OIDC sign-in and inbound SCIM (their own bearer token). Everything else needs a person.
    if (idn) {
      const r = await idn.publicRoute({ method, path, query: url.searchParams, headers: req.headers, body });
      if (r) return r;
    }
    const pid = idn?.bearerPrincipal(req.headers['authorization']) ?? (deps.devLogin === false ? undefined : req.headers['x-principal']);
    let found = typeof pid === 'string' ? directory.get(pid) : undefined;
    if (!found && typeof pid === 'string') {
      const who = (deps.identify ?? idn?.identify)?.(pid);
      if (who) { found = { id: pid, tenantId: who.tenantId, role: who.level ?? 'L1', ...(who.email ? { email: who.email } : {}) }; directory.set(pid, found); }
    }
    if (!found) throw new HttpError(401, 'UNAUTHENTICATED', 'Unknown or missing principal.');
    const p = resolve(found);
    const seg = path.split('/').filter(Boolean); // ['v1', ...]
    if (seg[0] !== 'v1') throw new HttpError(404, 'NOT_FOUND', 'Not found.');
    if (idn) { const r = await idn.authedRoute(p, { method, path, query: url.searchParams, headers: req.headers, body }); if (r) return r; }

    // ---- catalog ----
    if (seg[1] === 'types') {
      if (seg.length === 2 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: store.listTypes(p.tenantId) }; }
      if (seg.length === 2 && method === 'POST') return { status: 201, json: createType(p, body) };
      const id = seg[2]!;
      if (seg.length === 3 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: typeOr404(p, id) }; }
      if (seg[3] === 'schema-preview' && method === 'POST') {
        need(p, 'data.define', p.tenantId);
        const cur = typeOr404(p, id);
        return { status: 200, json: impactPreview(cur, withFields(cur, body), body.dependents ?? []) };
      }
      if (seg[3] === 'schema' && method === 'PUT') return { status: 200, json: changeSchema(p, id, body) };
      if (seg[3] === 'schedule' && method === 'PATCH') return { status: 200, json: changeSchedule(p, id, body) };
      if (seg[3] === 'bulk-template' && method === 'GET') {
        need(p, 'import.submit', p.tenantId);
        const t = typeOr404(p, id); const rows = parseCsv(templateCsv(t));
        return { status: 200, json: { fileName: `${slug(t.name)}-template`, csv: templateCsv(t), xlsxBase64: toBase64(writeXlsx(rows)) } };
      }
      if (seg[3] === 'uploads' && seg.length === 4 && method === 'POST') return { status: 200, json: submitUpload(p, id, body) };
      if (seg[3] === 'upload-preview' && method === 'POST') return { status: 200, json: previewUpload(p, id, body) };
      if (seg[3] === 'runs' && method === 'POST') return { status: 201, json: await startRun(p, id, body) };
      if (seg[3] === 'runs' && method === 'GET') { need(p, 'view', p.tenantId); typeOr404(p, id); return { status: 200, json: store.listRuns(p.tenantId, id) }; }
    }

    // ---- bulk uploads (DAT-029 to DAT-037) ----
    if (seg[1] === 'uploads') {
      if (seg.length === 2 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: store.listUploads(p.tenantId).map((u) => (mayReadUploads(p) ? uploadView(u) : uploadSummary(u))) }; }
      const up = store.getUpload(p.tenantId, seg[2] ?? '');
      if (!up) throw new HttpError(404, 'NOT_FOUND', 'No such upload.');
      if (seg.length === 3 && method === 'GET') { need(p, 'view', p.tenantId); if (!mayReadUploads(p)) throw new HttpError(403, 'ROLE_TOO_LOW', 'Upload details are for submitters, approvers and auditors.'); return { status: 200, json: { ...uploadView(up), rejectedCsv: up.plan.counts.rejected ? rejectedCsv(up.plan, up.table) : '' } }; }
      if (seg.length === 4 && seg[3] === 'evidence' && method === 'GET') return { status: 200, json: evidenceFor(p, up) };
      if (seg.length === 4 && method === 'POST' && ['approve', 'reject', 'undo'].includes(seg[3]!)) return { status: 200, json: decideUpload(p, up, seg[3] as 'approve', body) };
    }

    // ---- stale governance ----
    if (seg[1] === 'stale') {
      if (seg.length === 2 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: store.listStale(p.tenantId) }; }
      if (method === 'POST' && seg[3]) return { status: 200, json: staleOp(p, decodeURIComponent(seg[2]!), seg[3], body) };
    }

    // ---- tenant administration (ROL-009 to 011, NTF-011) ----
    if (seg[1] === 'tenant') {
      if (seg[2] === 'notifications' && seg.length === 3 && method === 'GET') {
        need(p, 'tenant.config', p.tenantId);
        const c = store.getMailConfig(p.tenantId);
        return { status: 200, json: { config: c, canSend: c ? SENDABLE.has(c.provider) : true } };
      }
      if (seg[2] === 'notifications' && seg.length === 3 && method === 'PUT') {
        need(p, 'tenant.config', p.tenantId);
        const r = validateMailConfig(body);
        if (!r.ok) throw new HttpError(422, 'INVALID_MAIL_CONFIG', r.error);
        store.putMailConfig(p.tenantId, r.config);
        audit(auditEvent(p.tenantId, p.id, 'tenant.notification-config', 'notifications', `${r.config.provider} from ${r.config.fromAddress}`, nowDate()));
        return { status: 200, json: { config: r.config, canSend: SENDABLE.has(r.config.provider) } };
      }
      if (seg[2] === 'roles' && seg.length === 3 && method === 'GET') { need(p, 'tenant.config', p.tenantId); return { status: 200, json: store.listGrants(p.tenantId) }; }
      if (seg[2] === 'roles' && seg.length === 3 && method === 'POST') {
        const role = roleOr422(body.role);
        need(p, 'roles.grant', p.tenantId, { role });
        const userId = memberOr422(p, body.userId);
        if (role === 'tenant-super-admin') throw new HttpError(409, 'USE_TRANSFER', 'The super administrator role is moved, not added. Use the transfer.');
        store.grant(p.tenantId, userId, role);
        audit(auditEvent(p.tenantId, p.id, 'tenant.role-grant', userId, `Given ${role}`, nowDate()));
        return { status: 201, json: store.listGrants(p.tenantId) };
      }
      if (seg[2] === 'roles' && seg.length === 5 && method === 'DELETE') {
        const role = roleOr422(decodeURIComponent(seg[4]!));
        need(p, 'roles.grant', p.tenantId, { role });
        if (role === 'tenant-super-admin') throw new HttpError(409, 'SUPER_ADMIN_REQUIRED', 'A tenant always has one super administrator. Transfer the role first.');
        const userId = decodeURIComponent(seg[3]!);
        if (!store.revoke(p.tenantId, userId, role)) throw new HttpError(404, 'NOT_FOUND', 'That person does not hold that role.');
        audit(auditEvent(p.tenantId, p.id, 'tenant.role-revoke', userId, `Removed ${role}`, nowDate()));
        return { status: 200, json: store.listGrants(p.tenantId) };
      }
      if (seg[2] === 'super-admin' && seg.length === 3 && method === 'PUT') {
        need(p, 'tenant.admins', p.tenantId);
        const userId = memberOr422(p, body.userId);
        if (userId === p.id) throw new HttpError(409, 'ALREADY_SUPER_ADMIN', 'You are already the super administrator.');
        store.transferSuperAdmin(p.tenantId, userId);
        audit(auditEvent(p.tenantId, p.id, 'tenant.super-admin-transfer', userId, `From ${p.id} to ${userId}`, nowDate()));
        return { status: 200, json: store.listGrants(p.tenantId) };
      }
    }

    // ---- MCP repository (MCP-001 to MCP-010) ----
    if (seg[1] === 'mcp') {
      const admin = rolesSeeing(p);
      if (seg.length === 2 && method === 'GET') {
        need(p, 'view', p.tenantId);
        // Everyone sees what is approved; reviewers also see work in progress (MCP-003).
        const all = store.listMcp(p.tenantId);
        return { status: 200, json: (admin ? all : all.filter((m) => m.status === 'approved')).map(mcpView) };
      }
      if (seg.length === 2 && method === 'POST') {
        need(p, 'mcp.submit', p.tenantId);
        const r = validateMcp(body, store.listMcp(p.tenantId).map((m) => m.name));
        if (!r.ok) throw new HttpError(422, 'INVALID_MCP', r.error);
        const draft: McpEntry = { ...r.entry, id: `mcp-${randomUUID()}`, tenantId: p.tenantId, status: 'draft', submittedBy: p.id, fingerprint: fingerprintOf(r.entry) };
        const m = mcpMove(draft, 'submit', p.id);
        store.putMcp((m as { entry: McpEntry }).entry);
        audit(auditEvent(p.tenantId, p.id, 'mcp.submit', draft.id, `${draft.name} ${draft.version} (${draft.origin})`, nowDate()));
        return { status: 201, json: mcpView(store.getMcp(p.tenantId, draft.id)!) };
      }
      const cur = store.getMcp(p.tenantId, decodeURIComponent(seg[2] ?? ''));
      if (!cur || (!admin && cur.status !== 'approved')) throw new HttpError(404, 'NOT_FOUND', 'No such MCP.');
      if (seg.length === 3 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: mcpView(cur) }; }
      if (seg[3] === 'config' && method === 'GET') {
        need(p, 'view', p.tenantId);
        if (cur.status !== 'approved') throw new HttpError(409, 'NOT_APPROVED', 'Only an approved MCP has a setting to copy.');
        return { status: 200, json: clientConfig(cur) };
      }
      if (seg.length === 3 && method === 'PUT') {
        need(p, 'mcp.submit', p.tenantId);
        const others = store.listMcp(p.tenantId).filter((m) => m.id !== cur.id).map((m) => m.name);
        const r = validateMcp({ ...cur, ...body, name: cur.name, origin: cur.origin }, others);
        if (!r.ok) throw new HttpError(422, 'INVALID_MCP', r.error);
        const fp = fingerprintOf(r.entry);
        // A change to anything that was reviewed sends an approved MCP back to review (MCP-007).
        const edited: McpEntry = { ...cur, ...r.entry, fingerprint: fp };
        const next = cur.status === 'approved' && fp !== cur.fingerprint ? (mcpMove(edited, 'submit', p.id) as { entry: McpEntry }).entry : edited;
        store.putMcp(next);
        audit(auditEvent(p.tenantId, p.id, 'mcp.edit', cur.id, next.status === 'pending-review' && cur.status === 'approved' ? 'Changed; back in review' : 'Changed', nowDate()));
        return { status: 200, json: mcpView(next) };
      }
      if (seg.length === 4 && method === 'POST') {
        const op = seg[3]!;
        if (op === 'submit') need(p, 'mcp.submit', p.tenantId);
        else if (['approve', 'reject'].includes(op)) need(p, 'mcp.review', p.tenantId, { initiatorId: cur.submittedBy });
        else if (['block', 'deprecate', 'restore'].includes(op)) need(p, 'mcp.review', p.tenantId);
        else throw new HttpError(404, 'NOT_FOUND', 'Not found.');
        const m = mcpMove(cur, op as 'submit', p.id, String(body.reason ?? ''));
        if (!m.ok) throw new HttpError(m.code === 'REASON_REQUIRED' ? 422 : 409, m.code, m.reason);
        store.putMcp(m.entry);
        audit(auditEvent(p.tenantId, p.id, `mcp.${op}`, cur.id, `${cur.name}${body.reason ? ': ' + body.reason : ''}`, nowDate()));
        return { status: 200, json: mcpView(m.entry) };
      }
    }

    if (seg[1] === 'notifications' && seg[2] === 'preferences' && seg.length === 3) {
      if (method === 'GET') return { status: 200, json: store.getPrefs(p.tenantId, p.id) ?? {} };
      if (method === 'PUT') {
        const r = validatePrefs(body);
        if (!r.ok) throw new HttpError(422, 'INVALID_PREFERENCES', r.error);
        store.putPrefs(p.tenantId, p.id, r.prefs);
        return { status: 200, json: r.prefs };
      }
    }
    // Sends the caller's held notifications as one digest email. A schedule calls the same operation each morning (NTF-012).
    if (seg[1] === 'notifications' && seg[2] === 'digest' && seg.length === 3 && method === 'POST') {
      const held = store.listNotifications(p.tenantId, p.id).filter((n) => n.status === 'held');
      if (!held.length) return { status: 200, json: { sent: 0 } };
      const d = digestOf(held);
      const out = await deliver({ ...held[0]!, id: `digest-${randomUUID()}`, subject: d.subject, body: d.body }, mailerFor(store.getMailConfig(p.tenantId), mailer, deps.secret));
      for (const n of held) store.updateNotification({ ...n, status: out.status, ...(out.error ? { error: out.error } : {}) });
      return { status: 200, json: { sent: held.length, status: out.status } };
    }
    if (seg[1] === 'notifications' && seg.length === 2 && method === 'GET') return { status: 200, json: store.listNotifications(p.tenantId, p.id) };

    // ---- weekly executive digest (DIG-001 to DIG-008) ----
    if (seg[1] === 'digests' && seg[2] === 'executive' && seg.length === 4 && method === 'POST') {
      if (seg[3] === 'preview') { const d = executiveDigestFor(p); return { status: 200, json: d }; }
      if (seg[3] === 'send') { need(p, 'tenant.config', p.tenantId); return { status: 200, json: await sendExecutiveDigest(p, body.anyDay === true) }; }
    }

    // The scorecard is computed from the tenant's imported data and is readable by any signed-in member of that tenant (SMP-005).
    if (seg[1] === 'scorecard' && seg.length === 2 && method === 'GET') { need(p, 'view', p.tenantId); return { status: 200, json: scorecardView(store, p.tenantId, clock.now()) }; }
    if (seg[1] === 'audit' && method === 'GET') { need(p, 'audit.read', p.tenantId); return { status: 200, json: store.listAudit(p.tenantId) }; }
    throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  }

  // ---- executive digest helpers ----
  /** The digest as this person would get it: tenant-wide figures, but decisions and changes limited to what they may decide or see (DIG-003). */
  function executiveDigestFor(p: Principal) {
    const now = clock.now();
    const sc = store.getScorecard(p.tenantId);
    const decisions: { id: string; title: string; kind: 'stale' | 'upload' }[] = [];
    for (const s of store.listStale(p.tenantId)) {
      if (s.state === 'PENDING_L5_APPROVAL' && authorize(p, 'stale.approve', { tenantId: p.tenantId, ...(s.initiatorId ? { initiatorId: s.initiatorId } : {}), ...(s.initiatorRole ? { initiatorRole: s.initiatorRole } : {}) }).allowed) {
        decisions.push({ id: s.assetId, title: `Stale request for ${s.assetId}`, kind: 'stale' });
      }
    }
    for (const u of store.listUploads(p.tenantId)) {
      if (u.status === 'pending' && authorize(p, 'import.approve', { tenantId: p.tenantId, initiatorId: u.submittedBy }).allowed) decisions.push({ id: u.id, title: `Bulk upload ${u.fileName}`, kind: 'upload' });
    }
    // Asset changes are for L3 and above (NTF-005); the audit log itself stays with auditors (ROL-005).
    const since = new Date(now - 7 * 24 * MIN * 60).toISOString();
    const changes = ROLE_RANK[p.role] >= 3
      ? store.listAudit(p.tenantId).filter((e) => e.at >= since && ASSET_CHANGE_ACTIONS.has(e.action)).map((e) => ({ at: e.at, text: `${e.target}: ${e.action.replace(/[.-]/g, ' ')}` }))
      : [];
    return buildExecutiveDigest({
      asOf: new Date(now).toISOString(), spend: sc?.spend ?? null, saving: sc?.saving ?? null, tiers: sc?.tiers ?? [], overdue: sc?.overdue ?? [], decisions, changes,
    }, { baseUrl: deps.appUrl ?? '', weekKey: isoWeek(now), name: p.id });
  }
  /** Sends the digest to everyone who turned it on, once per person per ISO week. A failed email is recorded and retried by the next call, never thrown (NTF-008). */
  async function sendExecutiveDigest(p: Principal, anyDay: boolean) {
    const now = clock.now();
    const members = [...directory.values()].filter((m) => m.tenantId === p.tenantId).map(resolve);
    const { recipients, skipped } = executiveRecipients(members, p.tenantId, (id) => store.getPrefs(p.tenantId, id), now, anyDay);
    const out = { week: isoWeek(now), sent: 0, failed: 0, skipped: skipped as { userId: string; reason: string }[] };
    const mail = mailerFor(store.getMailConfig(p.tenantId), mailer, deps.secret);
    for (const m of recipients) {
      const n = executiveNotification(m, executiveDigestFor(m), new Date(now).toISOString());
      const prior = store.getNotification(p.tenantId, n.id);
      if (prior && prior.status !== 'failed') { out.skipped.push({ userId: m.id, reason: 'already-sent' }); continue; }
      if (!prior) store.addNotification(n);
      const done = await deliver(n, mail);
      store.updateNotification(done);
      if (done.status === 'sent') out.sent++; else out.failed++;
    }
    audit(auditEvent(p.tenantId, p.id, 'digest.executive-send', out.week, `${out.sent} sent, ${out.failed} failed, ${out.skipped.length} skipped`, nowDate()));
    return out;
  }

  // ---- bulk upload helpers ----
  const toBase64 = (b: Uint8Array): string => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
  const fromBase64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const uploadView = (u: UploadRecord) => { const { table: _t, fileBase64: _f, ...rest } = u; return rest; };
  /** Row values can include sensitive fields, so only submitters, approvers and auditors see them. Everyone else sees that uploads exist. */
  const mayReadUploads = (p: Principal): boolean => ['import.submit', 'import.approve', 'audit.read'].some((a) => authorize(p, a as Action, { tenantId: p.tenantId }).allowed);
  const uploadSummary = (u: UploadRecord) => { const { plan: _p, log: _l, ...rest } = uploadView(u); return { ...rest, counts: u.plan.counts }; };
  const planHashOf = (plan: BulkPlan) => createHash('sha256').update(JSON.stringify(plan.rows.map((r) => [r.key, r.action, r.changes]))).digest('hex');

  /** What exists now: collected assets plus manually registered ones, with the values people own. */
  function existingFor(tenantId: string, t: TypeDefinition) {
    const keys = new Set([...sink.list(tenantId, t.id).map((r) => r.id), ...store.listManaged(tenantId, t.id).map((m) => m.key)]);
    return [...keys].map((key) => ({ key, managed: store.getManaged(tenantId, t.id, key) ?? {} }));
  }
  function readTable(b: any): { table: string[][]; bytes: Uint8Array; fileName: string } {
    const fileName = String(b.fileName ?? 'upload');
    let bytes: Uint8Array;
    if (typeof b.contentBase64 === 'string') bytes = fromBase64(b.contentBase64);
    else if (typeof b.csv === 'string') bytes = new TextEncoder().encode(b.csv);
    else throw new HttpError(422, 'NO_FILE', 'Send the file as contentBase64 or csv.');
    try {
      const table = /\.xlsx$/i.test(fileName) ? readXlsx(bytes) : parseCsv(new TextDecoder('utf-8').decode(bytes));
      return { table, bytes, fileName };
    } catch (e) { throw new HttpError(422, 'UNREADABLE_FILE', e instanceof Error ? e.message : 'The file could not be read.'); }
  }
  const optionsOf = (p: Principal, b: any): BulkOptions => ({
    mode: b.mode === 'apply-valid' ? 'apply-valid' : 'stop-on-error', allowCreate: b.allowCreate !== false, canEditSensitive: p.role === 'L5',
  });

  function previewUpload(p: Principal, typeId: string, b: any) {
    need(p, 'import.submit', p.tenantId);
    const t = typeOr404(p, typeId); const { table } = readTable(b);
    const plan = planBulk(t, existingFor(p.tenantId, t), table, optionsOf(p, b));
    return { plan, rejectedCsv: plan.counts.rejected ? rejectedCsv(plan, table) : '' };
  }

  type LogLine = UploadRecord['log'][number];
  const line = (step: string, message: string, level: LogLine['level'] = 'info'): LogLine => ({ at: nowDate().toISOString(), level, step, message });
  const countsText = (pl: BulkPlan) => `${pl.counts.create} to create, ${pl.counts.update} to update, ${pl.counts.unchanged} unchanged, ${pl.counts.rejected} rejected`;

  /**
   * Every submission is a run with evidence: the file exactly as received, its hash, the preview, and a log of each step.
   * That includes submissions that were refused, so a bad file leaves a record too (DAT-035).
   */
  function submitUpload(p: Principal, typeId: string, b: any): unknown {
    need(p, 'import.submit', p.tenantId);
    const t = typeOr404(p, typeId); const { table, bytes, fileName } = readTable(b);
    const options = optionsOf(p, b);
    const plan = planBulk(t, existingFor(p.tenantId, t), table, options);
    const log: LogLine[] = [
      line('received', `${fileName}, ${bytes.length} bytes, ${Math.max(0, table.length - 1)} data rows, by ${p.id}.`),
      line('options', `${options.mode === 'apply-valid' ? 'Apply the valid rows' : 'Stop if any row is rejected'}; creating new assets ${options.allowCreate ? 'allowed' : 'turned off'}.`),
    ];
    const refuse = (code: string, message: string): never => {
      log.push(line('refused', message, 'error'));
      const rec: UploadRecord = {
        id: `up-${randomUUID()}`, tenantId: p.tenantId, typeId, typeName: t.name, fileName, fileHash: createHash('sha256').update(bytes).digest('hex'),
        submittedBy: p.id, submittedAt: nowDate().toISOString(), status: 'refused', options, table, plan, planHash: planHashOf(plan),
        fileBase64: toBase64(bytes), log, reason: message,
      };
      store.putUpload(rec);
      audit(auditEvent(p.tenantId, p.id, 'upload.refuse', rec.id, `${fileName}: ${message}`, nowDate()));
      throw new HttpError(422, code, message);
    };
    if (plan.headerErrors.length) return refuse('FILE_REFUSED', plan.headerErrors.join(' '));
    log.push(line('validated', countsText(plan), plan.counts.rejected ? 'warning' : 'info'));
    if (!plan.canApply) return refuse('ROWS_REJECTED', `${plan.counts.rejected} row(s) were rejected. Fix them, or choose to apply only the valid rows.`);
    if (plan.counts.create + plan.counts.update === 0) return refuse('NOTHING_TO_CHANGE', 'Every row already matches. Nothing to submit.');
    log.push(line('submitted', 'Waiting for an L5 or tenant administrator other than the submitter to review the preview.'));
    const up: UploadRecord = {
      id: `up-${randomUUID()}`, tenantId: p.tenantId, typeId, typeName: t.name, fileName, fileHash: createHash('sha256').update(bytes).digest('hex'),
      submittedBy: p.id, submittedAt: nowDate().toISOString(), status: 'pending', options, table, plan, planHash: planHashOf(plan),
      fileBase64: toBase64(bytes), log,
    };
    store.putUpload(up);
    audit(auditEvent(p.tenantId, p.id, 'upload.submit', up.id, `${fileName} for ${t.name}: ${plan.counts.create} to create, ${plan.counts.update} to update`, nowDate()));
    return uploadView(up);
  }

  /** The whole evidence for one run: file, hash, preview, reject file, log, and the audit events about it (DAT-035). */
  function evidenceFor(p: Principal, up: UploadRecord) {
    if (!mayReadUploads(p)) throw new HttpError(403, 'ROLE_TOO_LOW', 'Upload evidence is for submitters, approvers and auditors.');
    return {
      ...uploadView(up), fileBase64: up.fileBase64, rejectedCsv: up.plan.counts.rejected ? rejectedCsv(up.plan, up.table) : '',
      audit: store.listAudit(p.tenantId).filter((e) => e.target === up.id),
    };
  }

  function decideUpload(p: Principal, up: UploadRecord, op: 'approve' | 'reject' | 'undo', b: any): unknown {
    const t = store.getType(p.tenantId, up.typeId)!;
    const reason = String(b.reason ?? '').trim();
    const save = (next: UploadRecord, ...more: LogLine[]) => { const r = { ...next, log: [...next.log, ...more] }; store.putUpload(r); return r; };
    if (op === 'undo') {
      need(p, 'import.approve', p.tenantId);
      if (up.status !== 'approved') throw new HttpError(409, 'NOT_APPLIED', 'Only an applied upload can be undone.');
      const skipped: string[] = [];
      for (const a of up.applied ?? []) {
        const now = store.getManaged(p.tenantId, t.id, a.key) ?? {};
        if (JSON.stringify(sorted(now)) !== JSON.stringify(sorted(a.after))) { skipped.push(a.key); continue; }
        if (a.before === null) store.deleteManaged(p.tenantId, t.id, a.key); else store.putManaged(p.tenantId, t.id, a.key, a.before);
      }
      const restored = (up.applied?.length ?? 0) - skipped.length;
      const next = save({ ...up, status: 'undone', skipped, decidedBy: p.id, decidedAt: nowDate().toISOString(), ...(reason ? { reason } : {}) },
        line('undone', `${p.id} undid the upload: ${restored} restored, ${skipped.length} skipped because they changed again${skipped.length ? ` (${skipped.join(', ')})` : ''}.`, skipped.length ? 'warning' : 'info'));
      audit(auditEvent(p.tenantId, p.id, 'upload.undo', up.id, `${up.fileName}: restored ${restored}, skipped ${skipped.length}`, nowDate()));
      refreshScorecard(store, p.tenantId, clock.now());
      return uploadView(next);
    }
    need(p, 'import.approve', p.tenantId, { initiatorId: up.submittedBy });
    if (up.status !== 'pending') throw new HttpError(409, 'NOT_PENDING', 'This upload was already decided.');
    if (op === 'reject') {
      if (!reason) throw new HttpError(422, 'REASON_REQUIRED', 'Say why the upload is rejected.');
      const next = save({ ...up, status: 'rejected', decidedBy: p.id, decidedAt: nowDate().toISOString(), reason }, line('rejected', `${p.id} rejected the upload: ${reason}`, 'warning'));
      audit(auditEvent(p.tenantId, p.id, 'upload.reject', up.id, `${up.fileName}: ${reason}`, nowDate()));
      return uploadView(next);
    }
    // Approval is bound to the preview that was reviewed. If the assets changed since, the preview is rebuilt and approval asked again (DAT-022, DAT-034).
    const fresh = planBulk(t, existingFor(p.tenantId, t), up.table, up.options);
    if (planHashOf(fresh) !== up.planHash) {
      save({ ...up, plan: fresh, planHash: planHashOf(fresh) }, line('preview-rebuilt', `The assets changed after submission, so the preview was rebuilt (${countsText(fresh)}). ${p.id} must review it again.`, 'warning'));
      throw new HttpError(409, 'PREVIEW_CHANGED', 'The assets changed since this upload was submitted. The preview was rebuilt; review it and approve again.');
    }
    const idOf = new Map(t.fields.map((f) => [f.name, f.id]));
    const applied: NonNullable<UploadRecord['applied']> = [];
    for (const r of up.plan.rows) {
      if (r.action !== 'create' && r.action !== 'update') continue;
      const before = store.getManaged(p.tenantId, t.id, r.key);
      const after = { ...(before ?? {}) };
      for (const c of r.changes) { if (c.after === '') delete after[idOf.get(c.field)!]; else after[idOf.get(c.field)!] = c.after; }
      store.putManaged(p.tenantId, t.id, r.key, after);
      applied.push({ key: r.key, before: r.action === 'create' ? null : (before ?? {}), after });
    }
    const next = save({ ...up, status: 'approved', applied, decidedBy: p.id, decidedAt: nowDate().toISOString(), ...(reason ? { reason } : {}) },
      line('approved', `${p.id} approved the previewed upload${reason ? `: ${reason}` : ''}.`),
      line('applied', `${applied.length} asset(s) written; before and after values kept for undo.`));
    audit(auditEvent(p.tenantId, p.id, 'upload.approve', up.id, `${up.fileName}`, nowDate()));
    audit(auditEvent(p.tenantId, p.id, 'upload.apply', up.id, `${up.fileName}: ${applied.length} asset(s) changed`, nowDate()));
    refreshScorecard(store, p.tenantId, clock.now()); // the digest reads what the imported data says, not a figure someone typed (SMP-004)
    return uploadView(next);
  }
  const sorted = (o: Record<string, string>) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));

  /** Reviewers of the MCP repository see every entry, not only approved ones. */
  const rolesSeeing = (p: Principal): boolean => authorize(p, 'mcp.review', { tenantId: p.tenantId }).allowed;
  /** What the repository shows: the entry, what agents may use and what they never get. */
  const mcpView = (m: McpEntry) => ({ ...m, agentTools: agentTools(m).map((t) => t.name), blockedForAgents: blockedForAgents(m).map((t) => t.name) });

  function roleOr422(role: unknown): RoleName {
    if (!ROLE_NAMES.includes(role as RoleName)) throw new HttpError(422, 'UNKNOWN_ROLE', `role must be one of: ${ROLE_NAMES.join(', ')}.`);
    return role as RoleName;
  }
  /** The person must already belong to this tenant. */
  function memberOr422(p: Principal, userId: unknown): string {
    const m = typeof userId === 'string' ? directory.get(userId) ?? (deps.identify?.(userId) ? { id: userId, tenantId: deps.identify(userId)!.tenantId } : undefined) : undefined;
    if (!m || m.tenantId !== p.tenantId) throw new HttpError(422, 'NOT_A_MEMBER', 'That person is not a member of this tenant.');
    return m.id;
  }

  const withFields = (cur: TypeDefinition, body: any): TypeDefinition => {
    let fields: FieldDef[];
    if (typeof body.fieldLines === 'string') {
      const r = parseFieldLines(body.fieldLines);
      if (!r.ok) throw new HttpError(422, 'INVALID_FIELDS', r.error);
      // Keep ids of fields that already exist (matched by name), so renames and additions stay distinguishable.
      fields = r.fields.map((f) => cur.fields.find((o) => o.name.toLowerCase() === f.name.toLowerCase()) ?? f);
    } else if (Array.isArray(body.fields)) fields = body.fields as FieldDef[];
    else throw new HttpError(422, 'INVALID_FIELDS', 'Send fieldLines or fields.');
    return { ...cur, fields, ...(typeof body.scope === 'string' ? { scope: body.scope } : {}) };
  };

  function createType(p: Principal, b: any): TypeDefinition {
    need(p, 'data.define', p.tenantId);
    const parsed = parseFieldLines(String(b.fieldLines ?? ''));
    if (!parsed.ok) throw new HttpError(422, 'INVALID_FIELDS', parsed.error);
    const def: TypeDefinition = {
      id: `ty-${randomUUID()}`, tenantId: p.tenantId, kind: b.kind === 'data' ? 'data' : 'asset', family: String(b.family ?? 'custom'),
      name: String(b.name ?? '').trim(), version: { major: 1, minor: 0 }, fields: parsed.fields,
      identityKey: [parsed.fields[0]!.id], source: String(b.source ?? ''), scope: String(b.scope ?? ''),
      schedule: {
        frequency: String(b.frequency ?? 'Hourly'), mode: b.mode ?? 'balanced', expectedCount: Number(b.expectedCount ?? 1000),
        fullReconciliation: b.fullReconciliation ?? 'Weekly',
      },
      retry: { attempts: Number(b.attempts ?? 3), waitMinutes: Number(b.waitMinutes ?? 5) },
      retentionDays: Number(b.retentionDays ?? 90), audience: String(b.audience ?? 'Everyone, within their scope'),
      ...(b.describes !== undefined ? { describes: String(b.describes) } : {}),
      ...(b.kind !== 'data' ? { staleEligible: b.staleEligible !== false } : {}), owner: p.id,
    };
    const problems = validateDefinition(def, store.listTypes(p.tenantId));
    if (problems.length) throw new HttpError(422, 'INVALID_TYPE', problems.map((x) => x.message).join(' '));
    store.putType(def);
    audit(auditEvent(p.tenantId, p.id, 'type.define', def.id, `${def.name} (${def.kind}) from ${def.source}`, nowDate()));
    return def;
  }

  function changeSchema(p: Principal, id: string, b: any): unknown {
    need(p, 'data.define', p.tenantId);
    const cur = typeOr404(p, id);
    const next = withFields(cur, b);
    const preview = impactPreview(cur, next, b.dependents ?? []);
    if (preview.diff.class === 'breaking' && b.confirmBreaking !== true) {
      throw new HttpError(409, 'BREAKING_NEEDS_CONFIRMATION', `This is a breaking change (${preview.diff.changes.filter((c) => c.class === 'breaking').map((c) => c.detail).join(' ')}). Review the impact and confirm.`);
    }
    const problems = validateDefinition(next, store.listTypes(p.tenantId));
    if (problems.length) throw new HttpError(422, 'INVALID_TYPE', problems.map((x) => x.message).join(' '));
    const { definition, diff } = applySchema(cur, next);
    store.putType(definition);
    audit(auditEvent(p.tenantId, p.id, 'type.schema-change', id, `v${cur.version.major}.${cur.version.minor} to v${definition.version.major}.${definition.version.minor} (${diff.class}): ${diff.changes.map((c) => c.detail).join(' ')}`, nowDate()));
    return { definition, preview };
  }

  function changeSchedule(p: Principal, id: string, b: any): TypeDefinition {
    need(p, 'data.define', p.tenantId);
    const cur = typeOr404(p, id);
    const schedule = { ...cur.schedule, ...(b.frequency ? { frequency: String(b.frequency) } : {}), ...(b.mode ? { mode: b.mode } : {}), ...(b.expectedCount ? { expectedCount: Number(b.expectedCount) } : {}) };
    const chk = checkFrequency(cur.family, schedule.frequency, schedule.expectedCount);
    if (!chk.ok) throw new HttpError(422, 'UNSAFE_FREQUENCY', chk.message);
    const next = { ...cur, schedule };
    store.putType(next);
    audit(auditEvent(p.tenantId, p.id, 'type.schedule-change', id, `${cur.schedule.frequency} (${cur.schedule.mode}) to ${schedule.frequency} (${schedule.mode})`, nowDate()));
    return next;
  }

  async function startRun(p: Principal, id: string, b: any) {
    const t = typeOr404(p, id);
    const manual = b.mode === 'full' || b.mode === 'from' || b.trigger === 'manual';
    need(p, 'agent.control', p.tenantId);
    if (manual && !String(b.reason ?? '').trim()) throw new HttpError(422, 'REASON_REQUIRED', 'A manual rerun needs a reason (JOB-017).');
    const scope = String(b.scope ?? 'default');
    const run = await runCollection({
      tenantId: p.tenantId, typeId: id, scope, connector: deps.connectorFor(p.tenantId, t.source, scope), sink, watermarks, clock, sleep, leases,
      runId: `run-${randomUUID()}`, mode: (b.mode ?? 'auto') as RunMode, ...(b.fromMs ? { fromMs: Number(b.fromMs) } : {}),
      retry: { attempts: t.retry.attempts, waitMs: t.retry.waitMinutes * MIN }, trigger: manual ? 'manual' : 'schedule', actor: p.id,
      ...(b.reason ? { reason: String(b.reason) } : {}),
    });
    store.putRun(run);
    audit(auditEvent(p.tenantId, p.id, manual ? 'run.manual' : 'run.start', run.runId, `${run.mode} ${run.state}${b.reason ? ': ' + b.reason : ''}`, nowDate()));
    if (run.state !== 'SKIPPED') {
      const alert = failures.record(id, run.state === 'SUCCEEDED', clock.now());
      if (alert) audit(auditEvent(p.tenantId, 'system', 'run.persistent-failure', id, `${alert.consecutiveFailures} consecutive failed runs`, nowDate()));
    }
    // DAT-022: evidence that changed invalidates dependent stale requests.
    for (const assetId of run.changedIds) {
      const s = store.getStale(p.tenantId, assetId);
      if (!s) continue;
      const hash = sink.list(p.tenantId, id).find((r) => r.id === assetId)!.hash; // changedIds came from this sink
      const tr = onEvidenceChanged(s, hash, nowDate());
      if (tr) saveTransition(tr);
    }
    return run;
  }

  function staleOp(p: Principal, assetId: string, op: string, b: any): StaleRecord {
    const reason = String(b.reason ?? '');
    const now = nowDate();
    if (op === 'initiate') {
      const cur = store.getStale(p.tenantId, assetId) ?? { tenantId: p.tenantId, assetId, state: 'CANDIDATE' as const };
      const eligibleApproverIds = [...directory.values()].filter((d) => d.tenantId === p.tenantId).map(resolve).filter((d) => d.role === 'L5' || hasRole(d, 'tenant-admin')).map((d) => d.id);
      return saveTransition(unwrap(initiate(cur, p, { reason, evidenceHash: currentEvidence(p.tenantId, assetId), eligibleApproverIds }, now)));
    }
    const cur = staleOr404(p, assetId);
    switch (op) {
      case 'approve': return saveTransition(unwrap(approve(cur, p, currentEvidence(p.tenantId, assetId), now)));
      case 'reject': return saveTransition(unwrap(reject(cur, p, reason, now)));
      case 'withdraw': return saveTransition(unwrap(withdraw(cur, p, now)));
      case 'protect': return saveTransition(unwrap(protect(cur, p, reason, now)));
      case 'unlock': return saveTransition(unwrap(unlock(cur, p, reason, now)));
      case 'revoke': return saveTransition(unwrap(revoke(cur, p, reason, now)));
      default: throw new HttpError(404, 'NOT_FOUND', 'Unknown operation.');
    }
  }

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: string[] = []; let size = 0;
    await new Promise<void>((resolve) => { req.on('data', (c: unknown) => { const t = String(c); size += t.length; if (size <= MAX_BODY) chunks.push(t); }); req.on('end', () => resolve()); });
    if (size > MAX_BODY) { res.writeHead(413, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'TOO_LARGE', message: 'The request is larger than 15 MB. Split the file.' } })); return; }
    let status = 500; let json: unknown = { error: { code: 'INTERNAL', message: 'Something went wrong.' } };
    try {
      const raw = chunks.join('');
      const body = raw ? JSON.parse(raw) : {};
      ({ status, json } = await route(req, body));
    } catch (e) {
      if (e instanceof HttpError) { status = e.status; json = { error: { code: e.code, message: e.message } }; }
      else if (e instanceof SyntaxError) { status = 400; json = { error: { code: 'BAD_JSON', message: 'The request body is not valid JSON.' } }; }
      else { console.error(e); }
    }
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(json));
  });
  return { server, sink, watermarks, failures, mailer, identity: idn, idle: async () => { await Promise.all([...inflight]); } };
}
export { slug };
