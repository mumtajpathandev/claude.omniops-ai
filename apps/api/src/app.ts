import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  approve, auditEvent, authorize, initiate, onEvidenceChanged, protect, reject, unlock, withdraw, revoke,
  type Action, type AuditEvent, type Principal, type Result, type StaleRecord, type Transition,
} from '@omniops/domain';
import {
  applySchema, checkFrequency, impactPreview, parseFieldLines, slug, validateDefinition,
  type FieldDef, type TypeDefinition,
} from '@omniops/catalog';
import {
  FailureTracker, LeaseStore, RecordSink, WatermarkStore, runCollection,
  type Clock, type Connector, type RunMode,
} from '@omniops/collector';
import { deliver, mailerFor, notificationsFor, OutboxMailer, SENDABLE, validateMailConfig, type Mailer } from '@omniops/notify';
import type { Directory } from './auth.ts';
import { Store } from './store.ts';

export interface Deps {
  store: Store;
  directory: Directory;
  clock?: Clock;
  sleep?: (ms: number) => Promise<void>;
  /** Resolves a connector for a tenant's source. Production wires real connectors here. */
  connectorFor: (tenantId: string, source: string, scope: string) => Connector;
  /** Email delivery. Defaults to an in-memory outbox until a provider is chosen (NTF-009). */
  mailer?: Mailer;
}

class HttpError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

const MIN = 60_000;

export function createApp(deps: Deps): { server: Server; sink: RecordSink; watermarks: WatermarkStore; failures: FailureTracker; mailer: Mailer; idle: () => Promise<void> } {
  const { store, directory } = deps;
  const clock: Clock = deps.clock ?? { now: () => Date.now() };
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  const sink = new RecordSink();
  const watermarks = new WatermarkStore();
  const leases = new LeaseStore(clock);
  const failures = new FailureTracker(3);
  const nowDate = () => new Date(clock.now());

  const mailer = deps.mailer ?? new OutboxMailer();

  // A tenant with no administrators yet is seeded from the directory's flags (development) or from provisioning (production).
  for (const t of new Set([...directory.values()].map((d) => d.tenantId))) {
    if (store.listAdmins(t).length) continue;
    const mine = [...directory.values()].filter((d) => d.tenantId === t);
    const sup = mine.find((d) => d.superAdmin);
    if (sup) store.setSuperAdmin(t, sup.id);
    for (const a of mine.filter((d) => d.tenantAdmin && d.id !== sup?.id)) store.addAdmin(t, a.id);
  }
  /** The directory says who someone is; the store says whether they administer the tenant. */
  const resolve = (d: Principal): Principal => {
    const { tenantAdmin: _a, superAdmin: _s, ...rest } = d;
    const k = store.adminKind(d.tenantId, d.id);
    return { ...rest, ...(k ? { tenantAdmin: true } : {}), ...(k === 'super' ? { superAdmin: true } : {}) };
  };
  const inflight = new Set<Promise<unknown>>();
  /** Every audited event may notify people (NTF-005, NTF-006). Sending never blocks or fails the request. */
  const audit = (e: AuditEvent) => {
    store.addAudit(e);
    const members = [...directory.values()].filter((m) => m.tenantId === e.tenantId).map(resolve);
    for (const n of notificationsFor(e, { members, initiatorOf: (x) => store.getStale(x.tenantId, x.target)?.initiatorId })) {
      if (!store.addNotification(n)) continue;
      const job = deliver(n, mailerFor(store.getMailConfig(n.tenantId), mailer)).then((done) => store.updateNotification(done)).finally(() => inflight.delete(job));
      inflight.add(job);
    }
  };

  function need(p: Principal, action: Action, tenantId: string, extra: { initiatorId?: string } = {}): void {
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

    const pid = req.headers['x-principal'];
    const found = typeof pid === 'string' ? directory.get(pid) : undefined;
    if (!found) throw new HttpError(401, 'UNAUTHENTICATED', 'Unknown or missing principal.');
    const p = resolve(found);
    const seg = path.split('/').filter(Boolean); // ['v1', ...]
    if (seg[0] !== 'v1') throw new HttpError(404, 'NOT_FOUND', 'Not found.');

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
      if (seg[3] === 'runs' && method === 'POST') return { status: 201, json: await startRun(p, id, body) };
      if (seg[3] === 'runs' && method === 'GET') { need(p, 'view', p.tenantId); typeOr404(p, id); return { status: 200, json: store.listRuns(p.tenantId, id) }; }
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
      if (seg[2] === 'admins' && seg.length === 3 && method === 'GET') { need(p, 'tenant.config', p.tenantId); return { status: 200, json: store.listAdmins(p.tenantId) }; }
      if (seg[2] === 'admins' && seg.length === 3 && method === 'POST') {
        need(p, 'tenant.admins', p.tenantId);
        const userId = memberOr422(p, body.userId);
        store.addAdmin(p.tenantId, userId);
        audit(auditEvent(p.tenantId, p.id, 'tenant.admin-add', userId, 'Made tenant administrator', nowDate()));
        return { status: 201, json: store.listAdmins(p.tenantId) };
      }
      if (seg[2] === 'admins' && seg.length === 4 && method === 'DELETE') {
        need(p, 'tenant.admins', p.tenantId);
        const userId = decodeURIComponent(seg[3]!);
        const k = store.adminKind(p.tenantId, userId);
        if (k === 'super') throw new HttpError(409, 'SUPER_ADMIN_REQUIRED', 'A tenant always has one super administrator. Transfer the role first.');
        if (!k) throw new HttpError(404, 'NOT_FOUND', 'That person is not a tenant administrator.');
        store.removeAdmin(p.tenantId, userId);
        audit(auditEvent(p.tenantId, p.id, 'tenant.admin-remove', userId, 'Removed as tenant administrator', nowDate()));
        return { status: 200, json: store.listAdmins(p.tenantId) };
      }
      if (seg[2] === 'super-admin' && seg.length === 3 && method === 'PUT') {
        need(p, 'tenant.admins', p.tenantId);
        const userId = memberOr422(p, body.userId);
        if (userId === p.id) throw new HttpError(409, 'ALREADY_SUPER_ADMIN', 'You are already the super administrator.');
        store.setSuperAdmin(p.tenantId, userId);
        audit(auditEvent(p.tenantId, p.id, 'tenant.super-admin-transfer', userId, `From ${p.id} to ${userId}`, nowDate()));
        return { status: 200, json: store.listAdmins(p.tenantId) };
      }
    }

    if (seg[1] === 'notifications' && seg.length === 2 && method === 'GET') return { status: 200, json: store.listNotifications(p.tenantId, p.id) };

    if (seg[1] === 'audit' && method === 'GET') { need(p, 'audit.read', p.tenantId); return { status: 200, json: store.listAudit(p.tenantId) }; }
    throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  }

  /** The person must already belong to this tenant. */
  function memberOr422(p: Principal, userId: unknown): string {
    const m = typeof userId === 'string' ? directory.get(userId) : undefined;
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
      const eligibleL5Ids = [...directory.values()].filter((d) => d.tenantId === p.tenantId && d.role === 'L5').map((d) => d.id);
      return saveTransition(unwrap(initiate(cur, p, { reason, evidenceHash: currentEvidence(p.tenantId, assetId), eligibleL5Ids }, now)));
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
    const chunks: string[] = [];
    await new Promise<void>((resolve) => { req.on('data', (c: unknown) => chunks.push(String(c))); req.on('end', () => resolve()); });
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
  return { server, sink, watermarks, failures, mailer, idle: async () => { await Promise.all([...inflight]); } };
}
export { slug };
