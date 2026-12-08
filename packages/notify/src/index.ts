import { createHash } from 'node:crypto';
import { ROLE_RANK, hasRole, type AuditEvent, type Principal } from '@omniops/domain';

/** Notifications (MASTER-PRD NTF-004 to NTF-009). Email is the default channel. */

export type Topic = 'asset-change' | 'admin-change' | 'approval-decided' | 'approval-needed' | 'executive-digest';
/** held: waiting for quiet hours to end or for the digest. in-app: shown in the app only, by the person's choice. */
export type Status = 'queued' | 'sent' | 'failed' | 'held' | 'in-app';

export interface Notification {
  id: string; tenantId: string; to: string; email: string; topic: Topic;
  subject: string; body: string; createdAt: string; status: Status; error?: string;
}
export interface Message { to: string; subject: string; body: string }
/** A delivery channel. Production plugs in an email provider; development uses the outbox only. */
export interface Mailer { send(m: Message): Promise<void> }

/** Actions that change an asset's status or data, so every L3+ member hears about them (NTF-005). */
export const ASSET_CHANGE_ACTIONS = new Set(['stale.approve', 'stale.protect', 'stale.unlock', 'stale.revoke', 'asset.change', 'upload.apply', 'upload.undo']);
/** Actions that ask someone to approve something (NTF-006). */
export const APPROVAL_REQUEST_ACTIONS = new Set(['stale.initiate', 'upload.submit']);
/** Actions that decide an approval (NTF-006). */
export const APPROVAL_DECISION_ACTIONS = new Set(['stale.approve', 'stale.reject', 'upload.approve', 'upload.reject']);

/** Changes to tenant settings or administrators: every tenant administrator and the super administrator is told (NTF-010). */
export const ADMIN_ACTIONS = new Set(['tenant.notification-config', 'tenant.role-grant', 'tenant.role-revoke', 'tenant.super-admin-transfer',
  // Sign-in and directory settings, SCIM token rotation, people who left and failed directory syncs (IDN-012).
  'tenant.identity-config', 'tenant.scim-token', 'identity.leavers', 'identity.sync-failed']);

export interface Context {
  /** Everyone in the event's tenant. */
  members: Principal[];
  /** The person who started the request this event is about, when there is one. */
  initiatorOf: (e: AuditEvent) => string | undefined;
}

const humanAction = (a: string): string => a.replace(/[.-]/g, ' ');

/**
 * Who is told about an event, and why. A person who qualifies for several reasons gets one email, using the most urgent topic:
 * approval-needed, then approval-decided, then asset-change. Members of other tenants are never included (ARC-007).
 */
export function notificationsFor(e: AuditEvent, ctx: Context): Notification[] {
  const members = ctx.members.filter((m) => m.tenantId === e.tenantId && m.email);
  const byId = new Map(members.map((m) => [m.id, m]));
  const topicOf = new Map<string, Topic>();
  const add = (id: string | undefined, topic: Topic) => {
    if (!id || !byId.has(id)) return;
    const rank: Topic[] = ['asset-change', 'admin-change', 'approval-decided', 'approval-needed'];
    const cur = topicOf.get(id);
    if (!cur || rank.indexOf(topic) > rank.indexOf(cur)) topicOf.set(id, topic);
  };
  const initiator = ctx.initiatorOf(e);

  if (ASSET_CHANGE_ACTIONS.has(e.action)) for (const m of members) if (ROLE_RANK[m.role] >= 3) add(m.id, 'asset-change');
  if (ADMIN_ACTIONS.has(e.action)) for (const m of members) if (hasRole(m, 'tenant-admin')) add(m.id, 'admin-change');
  if (APPROVAL_REQUEST_ACTIONS.has(e.action)) {
    add(e.actor, 'approval-needed');
    for (const m of members) if (ROLE_RANK[m.role] === 5 && m.id !== e.actor) add(m.id, 'approval-needed');
  }
  if (APPROVAL_DECISION_ACTIONS.has(e.action)) { add(initiator, 'approval-decided'); add(e.actor, 'approval-decided'); }

  const subject = (t: Topic) => t === 'approval-needed' ? `Approval needed: ${humanAction(e.action)} for ${e.target}`
    : t === 'approval-decided' ? `Decision recorded: ${humanAction(e.action)} for ${e.target}`
    : t === 'admin-change' ? `Tenant settings changed: ${humanAction(e.action)}` : `Asset changed: ${e.target} (${humanAction(e.action)})`;
  return [...topicOf].map(([id, topic]) => {
    const m = byId.get(id)!;
    return {
      id: createHash('sha256').update(`${e.id}|${id}`).digest('hex').slice(0, 24), tenantId: e.tenantId, to: id, email: m.email!, topic,
      subject: subject(topic), createdAt: e.at, status: 'queued' as const,
      body: `${e.actor} did “${humanAction(e.action)}” on ${e.target} at ${e.at}.${e.detail ? `\nDetail: ${e.detail}` : ''}\n\nOpen OmniOps to see the record.`,
    };
  });
}

/** Sends one notification and reports the outcome. A failed send is recorded, never thrown (NTF-008). */
export async function deliver(n: Notification, mailer: Mailer): Promise<Notification> {
  try { await mailer.send({ to: n.email, subject: n.subject, body: n.body }); return { ...n, status: 'sent' }; }
  catch (e) { return { ...n, status: 'failed', error: e instanceof Error ? e.message : String(e) }; }
}

/** Development mailer: keeps messages in memory so they can be read back. */
export class OutboxMailer implements Mailer {
  sent: Message[] = [];
  async send(m: Message): Promise<void> { this.sent.push(m); }
}
export * from './config.ts';
export * from './prefs.ts';
export * from './executive-digest.ts';
