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

## Roles considered and not added (decided 7 Dec 2026, DEC-20)

No further roles now. Each page that needs its own administrator gets one named role, a "master user" for that page:

| Page | Master role |
|---|---|
| MCP repository | mcp-dashboard-admin |
| Bulk upload | data-import-admin |

Left out for now: integration-admin, catalog-admin, finops-admin, governance-admin, dashboard-publisher, break-glass. Their work stays with tenant-admin and L5. A new role is added only when a page needs a different person to run it.

## Default access

Everyone in the organisation's directory is a **viewer** by default: level L1, no named roles, read access (ROL-014). People are read from the organisation's own identity platform: single sign-on claims, SCIM, Microsoft Entra ID or Teams through Microsoft Graph, Google Workspace or Okta (ROL-015). A person who leaves the directory loses access at the next sync.

## Totals

| | Count |
|---|---|
| Levels | 5 (one per person) |
| Named roles | 8 |

## Healthy minimum for a tenant

- 1 tenant-super-admin and at least 2 tenant-admin, so losing one person does not lock the tenant.
- At least 1 L5, ideally 2. One is allowed, because a tenant administrator can decide that L5's request.
- 1 agent-admin and 1 auditor, held by people other than the administrators when the customer wants strict separation.

## Open question

May a tenant define its own roles from a menu of permissions? Not built; the fixed list is easier to audit.

## Added in release 1.1 (8 Dec 2026)
- Hand out cost work or a compliance gap (`program.delegate`): L4 and above, or a tenant administrator.
- Confirm a verified saving (`program.confirm`): an L5 who is not the initiative's owner.
- Edit or merge a team record (`team.edit`): L4 and above, or a tenant administrator.
- Confirm or correct a team (`team.confirm`): the team's own lead, or L4 and above, or a tenant administrator.
- Accept, defer or reject a cost recommendation: L3 and above. Create an initiative from it: L4 and above, or a tenant administrator.
- Preview your own executive digest: anyone. Send the weekly executive digest: tenant administrator.
- Planned for release 1.2: manual overrides and correcting at the source (PRD section 6D).

## Platform roles (OmniOps staff, DEC-39, PLT-002)

Separate from the levels and named roles above, and never granted by a tenant. They apply only in the Operator console, which has its own sign-in ("Platform sign-in").

| Platform role | How many | What it does |
|---|---|---|
| platform-super-admin | Exactly one | Everything an administrator does, plus moving a tenant to a dedicated database and starting offboarding; second person always needed to confirm a deletion |
| platform-admin | Any number (two or more recommended) | Creates tenants, changes plans and quotas, suspends and resumes, builds quotes, qualifies and converts requests, confirms offboarding as the second person |
| platform-support | Any number | Reads platform-level facts, works support tickets, asks for time-boxed support access |

Operators see platform-level facts only. Tenant data opens only through a support grant that the tenant's own super administrator approves (Support access screen in the tenant app), lasts at most 4 hours and is audited.
