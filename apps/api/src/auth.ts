import type { Principal } from '@omniops/domain';

/**
 * DEVELOPMENT ONLY. Looks a principal up from the `x-principal` header.
 * The flags tenantAdmin and superAdmin here only seed a tenant that has no administrators yet; after that the store decides.
 * Production replaces this with SSO/OIDC and IdP group mapping (ROL-002); nothing else changes,
 * because handlers only ever see a Principal.
 */
export type Directory = Map<string, Principal>;

export function devDirectory(): Directory {
  const list: Principal[] = [
    { id: 'aisha', tenantId: 'acme', role: 'L1' },
    { id: 'ben', tenantId: 'acme', role: 'L2' },
    { id: 'chen', tenantId: 'acme', role: 'L3' },
    { id: 'dara', tenantId: 'acme', role: 'L4', tenantAdmin: true },
    { id: 'elena', tenantId: 'acme', role: 'L5', superAdmin: true },
    { id: 'farid', tenantId: 'acme', role: 'L5', tenantAdmin: true },
    { id: 'gita', tenantId: 'acme', role: 'L2', agentAdmin: true },
    { id: 'omar', tenantId: 'acme', role: 'L1', auditor: true },
    { id: 'zoe', tenantId: 'globex', role: 'L5', agentAdmin: true, superAdmin: true },
  ];
  return new Map(list.map((p) => [p.id, { ...p, email: `${p.id}@${p.tenantId}.example` }]));
}
