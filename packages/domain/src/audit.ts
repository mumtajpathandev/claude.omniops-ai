import { randomUUID } from 'node:crypto';
import type { AuditEvent } from './types.ts';

/** SEC-006: every governed change produces an audit event naming the actor. */
export function auditEvent(tenantId: string, actor: string, action: string, target: string, detail: string, now: Date): AuditEvent {
  return { id: `aud-${randomUUID()}`, tenantId, at: now.toISOString(), actor, action, target, detail };
}
