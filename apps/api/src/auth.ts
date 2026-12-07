import type { Principal } from '@omniops/domain';

/**
 * DEVELOPMENT ONLY. Looks a principal up from the `x-principal` header.
 * Production replaces this with SSO/OIDC and IdP group mapping (ROL-002); nothing else changes,
 * because handlers only ever see a Principal.
 */
export type Directory = Map<string, Principal>;

export function devDirectory(): Directory {
  const list: Principal[] = [
    { id: 'aisha', tenantId: 'acme', role: 'L1' },
    { id: 'ben', tenantId: 'acme', role: 'L2' },
    { id: 'chen', tenantId: 'acme', role: 'L3' },
    { id: 'dara', tenantId: 'acme', role: 'L4' },
    { id: 'elena', tenantId: 'acme', role: 'L5' },
    { id: 'farid', tenantId: 'acme', role: 'L5' },
    { id: 'gita', tenantId: 'acme', role: 'L2', agentAdmin: true },
    { id: 'omar', tenantId: 'acme', role: 'L1', auditor: true },
    { id: 'zoe', tenantId: 'globex', role: 'L5', agentAdmin: true },
  ];
  return new Map(list.map((p) => [p.id, { ...p, email: `${p.id}@${p.tenantId}.example` }]));
}
