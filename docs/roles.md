# Roles per tenant

Result of reading the Master PRD (personas in 3.1, the Admin Control Center in UX-015, the authorization matrix in Appendix F, and every feature added since). Requirements: ROL-001 to ROL-013, DEC-20.

## The model

Every person in a tenant has **one level** and **any number of named roles**.

- **Level (L1 to L5)** says how senior someone is in stale governance. It is exactly one per person.
- **Named roles** each unlock one area. They never raise the level and never bypass separation of duties.

## Levels: 5

| Level | What it is for |
|---|---|
| L1 | View within scope |
| L2 | View, request evidence and pull requests |
| L3 | Start stale requests, protect assets, share views (own scope) |
| L4 | The same across business units, manage schedules, register MCPs, submit bulk uploads |
| L5 | Decide stale requests (never their own) and define data and asset types. One L5 per tenant is enough: another L5 **or a tenant administrator** decides an L5's request |

## Named roles built today: 8

| Role | How many per tenant | Opens | Includes |
|---|---|---|---|
| tenant-super-admin | exactly 1 | Gives and removes administrator roles, transfers itself | tenant-admin |
| tenant-admin | any (recommend at least 2) | Tenant settings: email delivery, notification rules; hands out the working roles; decides an L5's stale request | mcp-dashboard-admin, data-import-admin |
| mcp-dashboard-admin | any | Reviews, blocks and deprecates MCPs | |
| data-import-admin | any | Submits bulk uploads | |
| agent-admin | any | Pause, resume, rerun agents and collectors | |
| auditor | any | Read-only audit and decision history | |
| repo-reviewer | any | Approves pull requests (customer's repository rule) | |
| deploy-approver | any | Approves deployments (customer's CI/CD rule) | |

Agent operations, audit, and the repository and deployment rules are **not** included in tenant-admin on purpose, so an administrator cannot also approve their own code or read the audit trail by default.

## Roles the PRD needs that do not exist yet: 6 (proposed, DEC-20)

| Proposed role | Why the PRD implies it | Today it falls to |
|---|---|---|
| integration-admin | The "integration administrator" persona: connect sources, set scopes and credentials references, test connections (ROL-004, UX-014) | tenant-admin |
| catalog-admin | Define and change data types and asset types, frequency, schema changes (DAT-004 to DAT-023) | L5 by level |
| finops-admin | Budgets, allocation rules, cost-line sources, savings ledger imports (FIN, UX-008) | Nobody; not built |
| governance-admin | Protected-asset rules, retention, access reviews, report schedules (UX-009, UX-015, ROL-007) | tenant-admin |
| dashboard-publisher | Publish locked organisation widgets and baseline views (DSH-003) | Nobody; not built |
| break-glass | Time-limited elevated access, justified and audited; never bypasses a gate (ROL-006) | Nobody; not built |

## Totals

| | Count |
|---|---|
| Levels | 5 (one per person) |
| Named roles today | 8 |
| Named roles proposed | 6 |
| **Roles a tenant can grant once all are built** | **14 named, plus the level** |

Outside the tenant (not granted by tenant admins): platform support staff (time-boxed, tenant-approved, ARC-010) and service identities for agents and collectors (ROL-003).

## Healthy minimum for a tenant

- 1 tenant-super-admin and at least 2 tenant-admin, so losing one person does not lock the tenant.
- At least 1 L5, ideally 2. One is allowed, because a tenant administrator can decide that L5's request.
- 1 agent-admin and 1 auditor, held by people other than the administrators when the customer wants strict separation.

## Open questions

1. Are the six proposed roles wanted, or should some stay inside tenant-admin?
2. "mcp-dashboard-admin" is read as the administrator of the MCP repository. If it means the administrator of dashboards as well, dashboard-publisher merges into it.
3. Should a tenant be able to define its own custom roles from a menu of permissions? Not built; the fixed list is easier to audit.
