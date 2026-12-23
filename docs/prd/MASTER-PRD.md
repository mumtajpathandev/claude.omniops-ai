# OmniOps AI — Master PRD

| | |
|---|---|
| **Document** | OmniOps AI Master Product Requirements Document (living master) |
| **Version** | 5.0-draft.15 |
| **Status** | Draft for review — not yet approved |
| **Date** | 23 December 2026 |
| **Owners** | TBD (product, architecture, governance) |
| **Supersedes** | PRD v3.0 and PRD v4.0 (both retained unchanged in `docs/prd/archive/`) |
| **Self-contained** | This document holds every requirement, decision, rule, table and status in full. No supporting document is needed to understand or build the product; supporting documents (architecture, design notes, reviews, ADRs, the prototype, the code) only illustrate it, and each must cite the requirement IDs below. If a supporting document and this one disagree, this one wins. |

## How to read and maintain this document

- **This is the single requirement source.** v3.0 and v4.0 are historical snapshots. Nothing in them applies unless it appears here (conflicts found and how they were resolved are in Appendix L).
- **Normative words.** MUST / MUST NOT are mandatory. SHOULD is expected unless a documented reason exists. MAY is optional.
- **Requirement IDs** are stable (`GOV-004`). IDs are never reused or renumbered. A removed requirement is marked `Withdrawn` with a reason, not deleted.
- **Source column.** `v3` / `v4` = carried forward from that PRD (section number follows). `v3+v4` = both agree. **`NEW`** = introduced by the consolidation review; it is a proposal and needs sign-off before it is treated as baseline.
- **Decisions.** Anything unresolved points to a `DEC-nn` entry in section 19. A requirement that depends on a decision states the proposed default.
- **Change control.** See section 20. Release snapshots are git tags (`prd-v5.0`), which gives the immutability v3.0 and v4.0 required without freezing the working file.

---

## 1. Product vision, outcomes and scope

OmniOps AI is an enterprise intelligence and governance control plane for AIOps, FinOps, asset lifecycle governance and proactive engineering intelligence. It keeps an evidence-backed view of the technology estate current, detects material change, investigates within bounded scopes, prepares recommendations and delivers actionable updates to the right people, while keeping consequential changes under human authority.

**Product outcome.** Customers should not need to open the dashboard to learn that something important changed.

**Differentiators.** Usability first (a consumer-grade analytical experience with zero-code configuration); SaaS and fully self-hosted BYOC from one codebase; evidence provenance and confidence; customizable dashboards; proactive engineering review; transparent agent operations; strict human authority.

**Scope boundary (v3 §1).** OmniOps is an intelligence, governance and workflow control plane. It is not an unrestricted production automation agent.

### 1.1 In scope

Discovery and inventory; evidence and confidence; relationships and topology; health and incident investigation; FinOps intelligence; stale-asset governance; AI engineering review with human-gated code-only PRs; approvals; agent operations visibility; reporting and notifications; integration management; SaaS and BYOC deployment.

### 1.2 Out of scope (NEW)

| ID | Out of scope |
|---|---|
| SCP-001 | Autonomous infrastructure change, resizing, deletion, quarantine or live policy activation by any agent. Correcting descriptive data at its source (owner, team, tags) after a person's confirmation is not infrastructure change and is governed by SRC-009 to SRC-015 |
| SCP-002 | Executing merge, deployment or rollback (customer CI/CD and repository policy own execution) |
| SCP-003 | Executing decommissioning (pending DEC-06; in no case available to AI execution) |
| SCP-004 | Replacing customer IdP, CI/CD, ticketing or observability systems |
| SCP-005 | Any compliance certification claim before it is independently obtained |

### 1.3 Success measures (NEW — targets set under DEC-10)

Definitions are fixed now so targets can be set later. No numeric target is claimed in this document.

| ID | Measure | Definition |
|---|---|---|
| MET-001 | Discovery completeness | Share of in-scope assets discovered versus an agreed reference baseline per tenant |
| MET-002 | Ownership coverage | Share of assets with an assigned owner |
| MET-003 | Evidence freshness | Share of assets whose evidence is inside the configured freshness window |
| MET-004 | Change-to-visibility latency | Time from a source change to its appearance in OmniOps |
| MET-005 | Governance cycle time | Median time from stale initiation to decision |
| MET-006 | Unsupported-claim rate | Share of findings failing evidence-reference validation |
| MET-007 | Agent reliability | Run success, partial and failure rates per agent |
| MET-008 | Gate integrity | Count of consequential transitions without a valid approval (invariant: zero) |
| MET-009 | Time to first insight | Time from connecting a first source to a usable inventory view |
| MET-010 | Task success and effort | Usability benchmark task completion and time on the top ten user tasks (section 12.4) |

---

## 2. Principles and non-negotiable guardrails

| ID | Requirement | Src |
|---|---|---|
| PRN-001 | **Evidence before conclusions.** Every material finding MUST carry source provenance, observed and ingested timestamps, freshness, coverage window, confidence, limitations and an evidence summary. | v3+v4 §2 |
| PRN-002 | **Unknown is not negative.** Missing telemetry or incomplete coverage MUST be shown as unknown, never as proof of inactivity or safety. | v3+v4 |
| PRN-003 | **Bounded agents.** Every agent has declared purpose, version, tools, tenant and data scope, trigger, budget, timeout, retry policy, output schema and stop conditions. | v4 §2 |
| PRN-004 | **Separate collection from reasoning.** Connectors collect facts; agents interpret approved facts. Agent conclusions never replace source evidence. | v4 §2 |
| PRN-005 | **Human authority.** Agents MUST NOT delete assets, change live infrastructure, change resource scale, apply live policy, merge code, deploy or execute rollback. | v3+v4 |
| PRN-006 | **Separate code gates.** PR creation, repository review and merge, deployment approval, CI/CD deployment and post-deployment observation are separate events. A later gate MUST NOT be inferred from an earlier approval. | v3 §6, v4 §2 |
| PRN-007 | **Stale is governance-only.** Stale classification MUST NOT stop, modify, quarantine, scale, delete or decommission an asset. | v3+v4 |
| PRN-008 | **Exact approvals.** An approval binds to the exact action, target, parameters, payload hash, evidence snapshot and expiry. A material change invalidates it. | v3+v4 |
| PRN-009 | **Deterministic authorization.** AI output MUST NOT authorize a state transition. A deterministic policy service validates actor, target, action, payload hash, evidence snapshot, role and scope, expiry and separation of duties. Enforcement is server-side; UI visibility is not authorization. | v3+v4 |
| PRN-010 | **Tenant isolation** applies to identity, credentials, inventory, graph traversal, analytics, agent context, vector retrieval, files, schedules, notifications, queues, caches and audit. | v3+v4 |
| PRN-011 | **No fabricated proof.** No invented customers, testimonials, certifications, benchmarks, savings, uptime or production outcomes. | v3+v4 |
| PRN-012 | **Prototype data is visibly labelled SAMPLE** on every screen at every viewport size. | v3+v4; size clause NEW |
| PRN-013 | **Potential and realized savings are distinct** measures with distinct records. | v3+v4 |
| PRN-014 | **No autonomy claim without proof.** A capability is called autonomous only if its allowed actions, credentials, approvals, expiry, audit, idempotency and recovery behavior are documented and tested. | v3 §17 |
| PRN-015 | **Asset state and governance classification are separate concepts.** A stale label is not a lifecycle state. | v3 App. A |

### 2.1 Terms used in this document

| Term | Meaning |
|---|---|
| Service tier (criticality tier) | A grade from Tier 0 to Tier 3 for how much the business depends on a system. **Tier 0**: if it is down, the business stops. **Tier 1**: major customer or revenue impact. **Tier 2**: an important internal or supporting service. **Tier 3**: low impact. Each tier has its own standard (TIR-002). |
| Standard (internal standard) | The checklist a system must meet for its tier. Meeting it is what this document calls tier compliance. |
| External framework | A published set of controls checked by auditors, for example SOC 2, ISO 27001, PCI DSS, HIPAA or the CIS benchmarks. Planned for a later release (FUT-013). |
| SLO | Service level objective: a target for how well a system should work, for example 99.95% available over 30 days. |
| Error budget | How much failure the SLO still allows. A system that has used all of it has "burned" its budget. |
| RTO | Recovery time objective: how fast a system must be working again after a failure. |
| RPO | Recovery point objective: how much recent data a system may lose. |
| Runbook | Written steps for operating and recovering a system, kept current and reviewed on a schedule. |
| Production-readiness checklist | The list of proof a system needs before and while it runs in production: owner, monitoring, on-call, runbook, recovery and restore tests, patching, security review. The tier standard is this checklist with limits per tier. |
| Disaster recovery (DR) test | A rehearsal that the system can be brought back within its RTO and RPO. |
| Restore test | A rehearsal that a backup can actually be restored. |
| Initiative | A piece of work that reduces cost, handed to an owner with a target, a due date and a status (PRG-001). |
| Realized (verified) saving | A reduction confirmed in the billing data after the work is done (FIN-003). |
| MTTR | Mean time to recover from an incident. |
| DORA measures | Deployment frequency, lead time, change failure rate and recovery time: the standard measures of delivery health. |

---

## 3. Personas and access model

### 3.1 Personas

Executive sponsor; platform engineering; SRE/operations; engineering manager; FinOps analyst; security/governance; service and asset owner; integration administrator; agent operations administrator; approver; auditor; **tenant super administrator** (one per tenant); **tenant administrator**; **MCP administrator**; **data import administrator** (roles in section 3.3).

### 3.2 Roles (stale-governance tiers)

| Role | May do | May NOT do | Src |
|---|---|---|---|
| **L1** | Read-only operational visibility within scope; inspect records and evidence | Mark stale, protect, approve | v3 §3 |
| **L2** | L1 plus broader triage visibility. *Distinct permissions beyond visibility to be defined — DEC-02* | Mark stale, protect, approve | v3 §3 |
| **L3** | Initiate stale classification; mark Not Stale / Protect | Approve stale classification | v3 §3 |
| **L4** | Initiate stale classification; mark Not Stale / Protect. *Difference from L3 to be defined or tiers merged — DEC-02* | Approve stale classification | v3 §3 |
| **L5** | Initiate; mark Not Stale / Protect; **approve** stale classification. An L5 initiator needs a different L5 approver | Approve own request | v3 §3 |

| ID | Requirement | Src |
|---|---|---|
| ROL-001 | General platform permissions MUST be RBAC plus scoped attributes: tenant, business unit, environment, account, subscription, project, repository, resource type. | v3+v4 |
| ROL-002 | Enterprise IdP groups map to OmniOps roles; no hard-coded job-title assumptions. | v3 §3 |
| ROL-003 | Every agent run executes under a service identity with a narrow, auditable tool grant. Agent permissions are NOT inherited from a user who views a run. Human actions are attributed to the human. | v4 §3 |
| ROL-004 | Only authorized administrators enable agent definitions, configure credentials, widen scopes, change schedules or publish tenant-wide defaults. Users subscribe to reports within their access scope. | v4 §3 |
| ROL-005 | **Auditor** is a read-only role over audit events, decision histories and evidence within scope, with export. It has no mutation rights. | NEW (persona was undefined) |
| ROL-006 | Break-glass access MUST be time-limited, justified and audited. It MUST NOT bypass separation of duties, approval binding or any gate in PRN-005 and PRN-006. | v3 §13; bypass limit NEW |
| ROL-007 | Access reviews are periodic and reportable. | v3 §13 |
| ROL-008 | L1/L2 mutation attempts on stale governance MUST be denied server-side. | v3 §15 |
| ROL-009 | **Tenant administration roles.** Every tenant has **one tenant super administrator** and **any number of tenant administrators**. These are administration roles, separate from levels L1 to L5 and from the agent-operations and auditor permissions: a person of any level can hold one. Tenant administrators change tenant settings (email delivery, integrations, schedules, retry policy, notification rules). The super administrator can do everything a tenant administrator can, and in addition adds and removes tenant administrators and transfers the super administrator role. | NEW |
| ROL-010 | **Exactly one super administrator, always.** The role cannot be removed, only transferred to another member of the same tenant, and the previous holder becomes an ordinary tenant administrator in the same step, so a tenant never has none or two. A new tenant is provisioned with its super administrator. Neither role bypasses separation of duties: an administrator cannot approve their own stale request (GOV-003) or any gate in PRN-005 and PRN-006. | NEW |
| ROL-011 | Adding, removing and transferring administrators, and every change to tenant settings, are audited and emailed to all tenant administrators and the super administrator (NTF-010). A person must already be a member of the tenant to be made an administrator. Access to settings is decided server-side. | NEW |
| ROL-012 | **One level, many roles.** Every person has exactly one level (L1 to L5) and may hold any number of **named roles**. The named roles are: tenant-super-admin, tenant-admin, mcp-dashboard-admin, data-import-admin, agent-admin, auditor, repo-reviewer, deploy-approver. A role opens only its own functions and never raises the level. Administrator roles (tenant-admin, tenant-super-admin) are given and removed by the super administrator; every other role by a tenant administrator. Each grant is audited and emailed to the administrators (NTF-010). | NEW |
| ROL-013 | **Roles that include roles.** tenant-super-admin includes tenant-admin; tenant-admin includes mcp-dashboard-admin and data-import-admin. They do not include agent-admin, auditor, repo-reviewer or deploy-approver: agent operations, audit, and the repository and deployment rules stay separate on purpose. | NEW |
| ROL-014 | **Everyone is a viewer by default.** Every person the organisation's identity source vouches for gets read access to the product the first time they appear: level L1, no named roles, within their scope (ROL-001). No one has to be added by hand to read. Anyone who is not vouched for by the identity source has no access. Nothing in the viewer default lets a person change anything; every other right needs a higher level or a named role. | NEW (user-directed) |
| ROL-015 | **People come from the organisation's directory.** Users are the organisation's own internal people, read from its identity platform: single sign-on (OIDC or SAML) claims, SCIM, Microsoft Entra ID through the Microsoft Graph and Teams directory, Google Workspace, or Okta. OmniOps keeps only what it needs (identifier, name, email, tenant, groups), never a password. A person who leaves the directory loses access at the next sync, and their roles are removed and audited. Groups can feed levels and roles (ROL-002); grants made by tenant administrators stay until removed. | NEW (user-directed) |

### 3.3 Named roles and how many a tenant needs (NEW)

Every person has **one level** (L1 to L5, section 3.2) and **any number of named roles** (ROL-012). A named role opens one area of the product. It never raises the level and never bypasses separation of duties (GOV-003) or the gates in PRN-005 and PRN-006.

**Named roles that exist (8)**

| Role | Holders per tenant | What it opens | Includes |
|---|---|---|---|
| tenant-super-admin | Exactly 1 | Gives and removes administrator roles; hands the super administrator role to another member | tenant-admin |
| tenant-admin | Any number (recommend at least 2, so losing one person does not lock the tenant) | Tenant settings (email delivery, notification rules, integrations until a dedicated role exists); gives and removes the working roles; decides a stale request started by an L5 (GOV-004) | mcp-dashboard-admin, data-import-admin |
| mcp-dashboard-admin | Any number | Reviews, blocks, deprecates and restores MCP servers (MCP-006, MCP-009); sees all MCP entries | |
| data-import-admin | Any number | Submits bulk uploads (DAT-034) | |
| agent-admin | Any number | Pauses, resumes and reruns agents and collectors (Appendix F) | |
| auditor | Any number | Read-only access to audit and decision history (ROL-005) | |
| repo-reviewer | Any number | Approves pull requests under the customer's repository rule (DEC-03) | |
| deploy-approver | Any number | Approves deployments under the customer's CI/CD environment rule (DEC-03) | |

Agent operations, audit, repository review and deployment approval are **deliberately not included** in tenant-admin, so an administrator cannot also approve their own code, change the audit view or run agents by default.

**Roles that were considered and not added (DEC-20, decided 7 Dec 2026).** The product owner decided that no further roles are needed now. Each page that needs its own administrator gets one named role, so a "master user" exists per page: **mcp-dashboard-admin** is the master user of the MCP repository, and **data-import-admin** is the master user of bulk upload. Integration, catalogue, FinOps and governance settings stay with tenant-admin and L5 as they are today. Considered and left out: integration-admin, catalog-admin, finops-admin, governance-admin, dashboard-publisher, break-glass. A new role is added only when a page needs a different person to run it, and then it follows the same pattern.

**Default access.** Everyone in the directory is a viewer (ROL-014): L1, no named roles.

**Counts.** Levels: 5, one per person. Named roles: 8. Outside the tenant and not granted by tenant administrators: three platform roles for OmniOps staff, one platform super administrator and any number of platform administrators and platform support (PLT-002, DEC-39; time-boxed, tenant-approved access to tenant data, ARC-010), and service identities for agents and collectors (ROL-003).

**Healthy minimum for a tenant.** One tenant-super-admin; at least two tenant-admin; at least one L5, ideally two (one is allowed, GOV-004); one agent-admin and one auditor, held by people other than the administrators when the customer wants strict separation.

**Open point.** Whether a tenant may define its own roles from a menu of permissions: not built, because a fixed list is easier to audit.

---

## 4. Inventory and evidence

| ID | Requirement | Src |
|---|---|---|
| INV-001 | Unified, normalized inventory across cloud accounts, Kubernetes, databases, queues, repositories, observability systems, SaaS and supported infrastructure sources. | v3+v4 |
| INV-002 | Each asset has stable identity, type, owner, environment, criticality, region, tags, cost, dependencies and evidence. | v3 §4 |
| INV-003 | Initial discovery is a full scan. Later runs are incremental with source checkpoints. | v4 §5 |
| INV-004 | Periodic full reconciliation detects missed events, deleted or renamed resources and connector drift. Reconciliation semantics are explicit per connector; **absence from one incomplete scan MUST NOT imply deletion.** | v4 §5 |
| INV-005 | Incremental updates MUST NOT create duplicate records. | v4 §14 |
| INV-006 | Protected assets remain visible in inventory and audit history. | v3 §4 |
| INV-007 | **Inventory by asset type.** The inventory has an "All assets" view and a separate tab per asset type (at least: Git repositories, Kubernetes, compute, databases, object storage, jobs, Kafka, network, caches). Each tab shows the columns that matter for that type (for example, Kafka: brokers, partitions, consumer lag; databases: engine, version, storage, role, replicas; Git repositories: language, last commit, open pull requests, branch protection). Each tab shows a count. New asset types are added by configuration, not by redesign. | NEW (user-directed) |
| INV-008 | Asset types are data, not code: the built-in types (repositories, Kubernetes, databases, Kafka, caches, storage, network, jobs, compute) are defined with the same mechanism as user-defined types (DAT-012), so adding a type needs no release. | NEW |
| EVD-001 | Evidence observation stores: source, source object ID, connector version, collection run, observed and ingested times, validity and freshness, coverage window, confidence, raw reference or payload hash, normalized interpretation, transformation version, limitations. | v3 §4 + LLD |
| EVD-002 | The model MUST support contradictory evidence and explain why it changes confidence. | v3 §4 |
| EVD-003 | Confidence MUST account for coverage and freshness. | v3 App. A |
| EVD-004 | Evidence is immutable; corrections create new observations. Redaction and deletion for retention or privacy obligations use a defined tombstone or crypto-erase mechanism that preserves audit integrity (DEC-13). | v4 §9 + LLD; mechanism NEW |
| EVD-005 | Inferred relationships show confidence and provenance and are never silently treated as authoritative. | v4 §4 |
| EVD-006 | Every connector and key data domain displays: last successful collection, expected next run, observed source timestamp, coverage, and any lag or error. The UI MUST show observed freshness, never imply schedule equals freshness. | v4 §5, §14 |
| EVD-007 | Partial source failure MUST be shown as partial or unknown coverage, never as complete. | v4 §5 |
| EVD-008 | Coverage state (`COMPLETE`, `PARTIAL`, `UNKNOWN`) is recorded separately from governance classification. | NEW |

---

## 5. Stale governance

### 5.1 Rules

| ID | Requirement | Src |
|---|---|---|
| GOV-001 | L3, L4 and L5 may initiate a stale classification with a reason and evidence; the system creates a pending request. | v3 §4 |
| GOV-002 | A distinct L5 approves or rejects. On approval the asset receives the Stale label and becomes an approved stale candidate. The underlying resource is untouched. | v3 §4 |
| GOV-003 | Self-approval is always rejected by the API and workflow engine, not merely hidden. An L5 initiator requires a different L5 approver. | v3 §4 |
| GOV-004 | **A single L5 is allowed.** A tenant may have only one L5. An L5 can start a request, but never decide their own: it is decided by **another L5 or by a tenant administrator** (tenant-admin or tenant-super-admin, at any level). A tenant administrator can decide only requests started by an L5; requests started by L3 or L4 are decided by an L5. If nobody else qualifies, the request is blocked with an explanation and an administrator alert. There is no bypass, including break-glass. | **NEW** (changed 7 Dec on the product owner's instruction) |
| GOV-005 | **Not Stale / Protect:** L3+ may mark an asset Not Stale / Protect with mandatory justification. This removes it from stale candidates and potential-savings calculations, records actor, time and reason, and applies a suppression lock that excludes the asset from automated stale scans. | v3+v4 |
| GOV-006 | **Unlock:** a protected asset re-enters assessment only after an explicit unlock by an authorized user with justification. Proposed authority: L5 (DEC-01). | v3+v4; authority NEW |
| GOV-007 | Reassessment creates a new evidence snapshot and a new decision. Prior decisions remain immutable. | v3 §4 |
| GOV-008 | **Rejection:** the decision is recorded and the asset returns to `CANDIDATE`. Re-initiation requires a new evidence snapshot. | NEW |
| GOV-009 | **Expiry:** a request that expires moves to `EXPIRED`, the asset returns to its prior state, and the initiator is notified. | NEW |
| GOV-010 | **Revocation:** an L5 may revoke an `APPROVED_STALE` classification with justification; potential savings are removed and a new decision is recorded. | NEW |
| GOV-011 | Initiating or approving stale classification for an asset with `PARTIAL` or `UNKNOWN` coverage requires an explicit acknowledgement of the gap, shown to the approver. | NEW |
| GOV-012 | Governance reporting shows protections by actor, protection age, and potential savings excluded by protection, so protection cannot be used silently. | NEW |
| GOV-013 | No observed traffic, missing logs or incomplete coverage can alone establish that an asset is safe to decommission. Account for batch, scheduled, seasonal, DR, standby and infrequent workloads. | v3 §4 |
| GOV-014 | The Stale Evidence Assessment Agent only recommends candidates. It cannot classify an asset stale, protect, or bypass L5 approval. | v4 §4 |
| GOV-015 | Governance views never present a stage that implies assets are being deleted. | v3 §7 |

### 5.2 State model (NEW — reconciles v3.0, v4.0 and LLD)

| State | Meaning | Entered by | Leaves by |
|---|---|---|---|
| `UNASSESSED` | No assessment yet | Default | Agent recommendation → `CANDIDATE` |
| `CANDIDATE` | Recommended or returned for assessment | Agent recommendation; rejection; expiry; unlock | Initiate → `PENDING_L5_APPROVAL`; Protect → `PROTECTED_NOT_STALE` |
| `PENDING_L5_APPROVAL` | Awaiting independent L5 | L3/L4/L5 initiation | Approve → `APPROVED_STALE`; reject or expiry → `CANDIDATE`; withdraw → `CANDIDATE` |
| `APPROVED_STALE` | Governance label applied; savings estimate eligible | L5 approval | Revoke → `CANDIDATE`; Protect → `PROTECTED_NOT_STALE` |
| `PROTECTED_NOT_STALE` | Suppressed from scans and savings | L3+ protect | Authorized unlock → `CANDIDATE` |

Coverage (`COMPLETE` / `PARTIAL` / `UNKNOWN`) is a separate attribute and never a state in this table. No transition calls an infrastructure API.

---

## 6. Financial intelligence

| ID | Requirement | Src |
|---|---|---|
| FIN-001 | **Total asset cost:** observed or allocated cost for a scope and period, with source, currency, allocation method and coverage. | v3 §5 |
| FIN-002 | **Potential savings** are estimates associated only with L5-approved stale classifications. An estimate states rate source, period, currency, assumptions and confidence. It is not cash saved. | v3+v4; fields from LLD, promoted |
| FIN-003 | **Realized savings** require verified decommissioning through a separately governed workflow and a billing-confirmed reduction over an agreed measurement window. | v3+v4 |
| FIN-004 | **Protected asset cost** is visible for transparency and excluded from potential savings. | v3 §5 |
| FIN-005 | Potential and realized savings are separate records (`SavingsOpportunity`, `RealizedSavingsLedgerEntry`). A stale label alone never creates realized savings; no agent may write the realized ledger. | v3 §11, §15 |
| FIN-006 | Decommissioning is separate from stale classification. If in product scope it is a distinct workflow with eligibility, impact analysis, approvals, execution controls, rollback strategy and billing verification (DEC-06). | v3 §5 |
| FIN-007 | Normalize spend to a consistent cost model (FOCUS-compatible where available), preserving source fields and allocation lineage, and distinguishing actual, amortized, blended, list and estimated cost. | v3 §5 |
| FIN-008 | The FinOps Intelligence Agent distinguishes observed spend, allocated cost, estimates, potential savings and verified realized savings. It detects anomalies, allocation gaps and trends and prepares forecasts. | v4 §4 |
| FIN-009 | Until DEC-06 is decided, any realized-savings figure shown anywhere MUST name its verification source or be labelled SAMPLE. | NEW |

---

## 6A. Service tiers, standards and the cost-reduction program (NEW, user-directed)

**Why.** The portal is a one-stop view for executives and senior management of infrastructure cost, operations and risk, and a way to act on it: hand work out, track it, and see how teams are helping reduce cost and keep systems within standard. Two tracks make up the first release: the cost-reduction program and tier compliance with runbooks. Everything else executives asked for is recorded as future work in section 6B.

### 6A.1 Service tiers and compliance

| ID | Requirement | Src |
|---|---|---|
| TIR-001 | **Every system has a tier from 0 to 3.** The tier is taken from the asset's Criticality (Critical is Tier 0, High is Tier 1, Medium is Tier 2, Low is Tier 3, DEC-26) and every number can be shown by tier. A tier is changed only by an L4 or above, with a reason, and the change is audited. A system with no criticality is shown as untiered and counts against ownership coverage. | NEW |
| TIR-002 | **Each tier has a standard.** A system meets its standard only when every criterion for its tier passes. The default standard: **Tier 0**: owner, monitoring, on-call, runbook reviewed within 90 days, availability target met, disaster recovery tested within 180 days and recovery time met, backup restore tested within 90 days, no critical fixes overdue, security review within 365 days. **Tier 1**: owner, monitoring, on-call, runbook within 180 days, availability target met, disaster recovery within 365 days, restore test within 180 days, no critical fixes overdue. **Tier 2**: owner, monitoring, runbook within 365 days, restore test within 365 days. **Tier 3**: owner, monitoring. | NEW |
| TIR-003 | **Unknown is not a pass** (PRN-002). A criterion with no evidence is shown as unknown and the system does not meet the standard. A disaster recovery test that was recent but missed its recovery time fails. | NEW |
| TIR-004 | **Scorecard per system.** For each system: its tier, owner, team, every criterion for the tier with pass, fail or unknown and the evidence behind it (date, measured value, limit), and who is fixing each gap. | NEW |
| TIR-005 | **Roll-up by tier.** For each tier: number of systems, how many meet the standard, the percentage, how many fail and how many are only unproven, and how many systems fail each criterion. Selecting a tier or a criterion lists the systems. Executives see Tier 0 first. | NEW |
| TIR-006 | **Hand a gap to someone.** A person at L4 or above, or a tenant administrator, can give any failing or unknown criterion to an owner with a due date. It appears in Progress and Follow-ups, the owner is emailed, and the system's scorecard shows who is fixing it and by when. | NEW |
| TIR-007 | **Runbooks.** Each system links to its runbook (an address), names its owner and shows when it was last reviewed. OmniOps keeps the link and the review date, not the runbook itself, in the first release. Runbook coverage by tier shows how many systems have a runbook and how many are within the review limit. | NEW |
| TIR-008 | **Standards are configurable.** A tenant administrator can change a tier's limits (the days, and which criteria apply). The change shows how many systems would pass or fail before it is saved, is audited, and does not rewrite history: past scorecards keep the standard they were measured against. | NEW |
| TIR-009 | **Trend.** Compliance percentage per tier is kept each month so progress is visible month on month. | NEW |
| TIR-010 | The criterion model (an id, a limit, evidence, a result) is the same one external frameworks will use later, so that mapping a framework to criteria needs no redesign (FUT-013). | NEW |

### 6A.2 Cost-reduction program

| ID | Requirement | Src |
|---|---|---|
| PRG-001 | **An initiative** records: title, kind (stale assets, rightsizing, commitments, other), team, the systems or assets it concerns, target monthly saving, owner, due date, status, and once verified, the measured monthly saving and the billing source. | NEW |
| PRG-002 | **Hand it out.** An L4 or above, or a tenant administrator, gives an initiative an owner and a due date. The owner is emailed. An initiative without an owner stays proposed. | NEW |
| PRG-003 | **Track it.** Status moves proposed, assigned, in progress, delivered, verified. It can be cancelled with a reason, or sent back from delivered to in progress. Each move is recorded with who and when. Overdue means past its due date and not verified. | NEW |
| PRG-004 | **Verify against billing.** A saving counts as realized only when an L5 other than the owner confirms it, naming the billing report and entering the measured monthly saving (FIN-003, PRN-013). An owner can never confirm their own saving. | NEW |
| PRG-005 | **Roll-up.** Target (what is promised, cancelled work excluded) and verified (what billing confirmed) are shown side by side, with initiatives in flight, proposed and overdue, by team. They are never added to potential savings (PRN-013). | NEW |
| PRG-006 | **Where initiatives come from.** From approved stale assets (GOV), from recommendations and cost anomalies, or entered by hand. A source and the asset or system it concerns are kept. | NEW |
| PRG-007 | **Email.** Assignment, becoming overdue, delivery and verification email the owner and the person who handed it out (NTF-006 applies: one email per person per event). | NEW |
| PRG-008 | **Teams.** A team view shows target, verified saving, initiatives open and overdue, and on-time share, so leaders can see who is helping and who is stuck. It states facts and never ranks people. | NEW |

### 6A.3 Executive scorecard

| ID | Requirement | Src |
|---|---|---|
| EXE-001 | **One page for executives.** It opens on the answer: spend against budget, verified saving against the program target, Tier 0 and Tier 1 compliance, the biggest gaps, initiatives overdue, and runbook coverage. Every figure shows its freshness and opens its detail. | NEW |
| EXE-002 | **Act from the page.** From the scorecard a person can open an initiative or a gap and hand it out, within their permissions. Nothing on it is read-only decoration. | NEW |
| EXE-003 | **Export.** The scorecard exports as a file for a monthly review. A formatted board pack is future work (FUT-011). | NEW |

## 6B. Planned for future releases (not in release 1)

Recorded on 8 Dec 2026 from the product owner's review of what executives need. Each becomes requirements with IDs when it is scheduled. Release 1 contains section 6A only.

| ID | Future item | What it adds |
|---|---|---|
| FUT-001 | **Reliability** | Incidents by tier, time to recover, SLO breaches, and which Tier 0 systems burned their error budget |
| FUT-002 | **Disaster recovery readiness** | When each Tier 0 and Tier 1 system last passed a recovery test and whether it met RTO and RPO, as its own view (release 1 shows only the pass or fail criterion) |
| FUT-003 | **Security and patch posture** | Open critical vulnerabilities by tier and how many are past their fix deadline |
| FUT-004 | **End of life and tech debt** | Systems on unsupported versions, with dates |
| FUT-005 | **Unit economics** | Cost per customer, per transaction or per team, with trend against budget and forecast |
| FUT-006 | **Commitment coverage** | Built in release 1.1 as CMT-001 to CMT-014: how much steady spend reserved, savings-plan and committed-use pricing covers, how well the commitments you hold are used, what to consider buying, and what ends soon. Advisory only: OmniOps never buys, changes or cancels a commitment (SCP-001). |
| FUT-007 | **Ownership and tagging** | How much spend has no owner |
| FUT-008 | **AI and model spend** | Tracking of model and AI service cost |
| FUT-009 | **Vendor and contract renewals** | Built in the prototype as LIC-001 to LIC-024 (section 6I): a licence register with expiry flags, cancel-by dates and a renewal link, suggestions as cost recommendations of kind licence, the Renew or replace decision advisor for licences, cloud providers, AI and other tools, a paid proof-of-concept and a build-with-OmniOps request, and a shared requests list for the operator console. Advisory only (SCP-001) |
| FUT-010 | **Change health** | Deployment frequency, lead time, failure rate and recovery time (the DORA measures) |
| FUT-011 | **Risk register and board pack** | The top risks with owners, and a board-ready monthly pack exportable in one click. The board pack export is built in release 1.1 (BRD-001 to BRD-006); the risk register is release 1.2 |
| FUT-012 | **Trends and team views over time** | Month-on-month trends and team leaderboards of who is helping and who is stuck (release 1 has the current team view, PRG-008) |
| FUT-013 | **External frameworks** | Map controls of a named framework (SOC 2, ISO 27001, PCI DSS, HIPAA, CIS benchmarks) to criteria, show failing controls by system and owner (TIR-010). Which framework comes first is open (DEC-28). First framework: SOC 2, then ISO 27001 (DEC-28) |
| FUT-014 | **Service health by tier** | Availability against each system's target, by tier, answering whether the business-critical systems are healthy now. Release 1.2 |
| FUT-015 | **Decisions needed** | One list across the portal of everything waiting on a senior person (approvals, expiring commitments, overdue initiatives). Release 1.2 |
| FUT-016 | **What changed since I last looked** | On opening, show only what moved: new risks, newly overdue work, verified savings. Builds on the weekly digest |
| FUT-017 | **Ask in plain language** | Questions answered from the portal's own data with sources shown. Only after the data is real, so it never answers confidently from sample data |
| FUT-018 | **Corrections at source** | Overrides, the Conflicts screen and write-back of descriptive data (SRC-001 to SRC-015). Release 1.2 |

## 6C. Release 1.1: built in the prototype on sample data

Release 1.1 adds the items below on top of release 1. Each is built as a prototype screen on SAMPLE data and, where the rule can be tested alone, as tested code in `packages/`. Reading real sources is still open work, as Appendix N says. IDs in each group are stable.

### 6C.1 Commitment coverage and cost recommendations

#### Requirements

| ID | Requirement | Src |
|---|---|---|
| CMT-001 | **Coverage.** For each cost family (compute, database, cache, storage and others the tenant defines) the screen shows coverage: committed spend divided by eligible steady spend. Coverage can pass 100% when a family is over-committed, and is shown as "no steady spend" rather than a number when the family has none. | FUT-006, FIN-001 |
| CMT-002 | **Steady spend uses the minimum, not the average.** Eligible steady spend is the lowest daily eligible spend in the window (default 90 days), scaled to a month. Invalid or negative samples are ignored. The average is shown beside it as evidence only. | NEW |
| CMT-003 | **Utilization.** For existing commitments, utilization is used value divided by committed value, per family and overall. A commitment below 80% is flagged. Committed but unused spend is shown as a monthly amount. | NEW |
| CMT-004 | **Uncovered steady spend** is steady spend minus committed spend, never below zero, per family and in total. It is the most any recommendation may cover. | NEW |
| CMT-005 | **A commitment recommendation** names what would change (family, kind: reservation, savings plan or committed use; term 12 or 36 months; payment option no, partial or all upfront; on-demand value to commit), why, and an estimated monthly saving. It is sized down to the uncovered steady spend and says when it was. It states the quoted discount and that the discount is not checked against a contract. | FIN-002 |
| CMT-006 | **The estimate is labelled an estimate** (FIN-002, PRN-013). It shows its assumptions, a confidence (high needs 90 or more days of history and a floor at least 80% of the average; medium needs 30 days and 50%; otherwise low), break-even months, and the risk if usage falls. It is never added to potential savings from stale assets, to verified savings, or to the cost program target. Only an L5 confirming a billing reduction on a cost-program initiative makes a saving realized (PRG-004, FIN-003). | PRN-013 |
| CMT-007 | **Break-even and risk.** Break-even months is when cumulative cash paid on the commitment falls below what on-demand would have cost for the same usage: zero with no upfront payment, longer with more paid upfront. Risk if usage falls assumes a stated fall (default 20%) and shows the commitment left unused, the net monthly result after the fall, the total locked in over the term, and the utilization needed to pay off. Level: high when the net result turns negative, medium when any commitment would go unused, otherwise low. | NEW |
| CMT-008 | **Cost recommendation record (generic).** A cost recommendation is its own record, separate from engineering recommendations (ENG-002). Fields: id, kind (commitment, rightsizing, idle resource, storage tiering), title, scope, evidence (list), assumptions (list), confidence, estimate (a monthly amount marked as an estimate), owner, status, expiry, deferral date, linked initiative, and its decision log. Kinds other than commitment reuse the same record, queue, statuses and log without a new design. | FIN-002, FIN-008 |
| CMT-009 | **Statuses and who may decide.** proposed, accepted, deferred, rejected, handed out. Accepting needs L3 or above. Deferring needs a later date and returns the item to proposed on that date. Rejecting needs a reason. Handing out needs an accepted recommendation and the right to hand out cost work (PRG-002: L4 or above, or a tenant administrator). Rejected and handed-out items are closed. | PRG-002 |
| CMT-010 | **Create a cost-program initiative.** After accepting, a person who may hand out work can create an initiative of kind commitments (kind follows the recommendation kind) in status proposed, with no owner, a target equal to the estimate, and a note that the target is an estimate. The recommendation becomes handed out and links to the initiative. The initiative is then handed out, tracked and verified under PRG-002 to PRG-004. | PRG-001 |
| CMT-011 | **Expiry.** A cost recommendation expires (default 30 days) because usage moves. An expired recommendation cannot be decided and shows as expired until a fresh analysis replaces it. | ENG-002 (by analogy) |
| CMT-012 | **Decision log.** Every proposal and decision on a cost recommendation is logged with date, who, action and note, shown in the drawer and in a queue-wide log on the screen, and written to the audit log (AUD-*). | NEW |
| CMT-013 | **Expiring commitments.** Commitments ending within 90 days are listed soonest first, with days left, utilization and plain advice (check the size first when utilization is under 80%). Commitments past their end date stay listed as ended. Renewal, resizing and cancelling are done by a person in the cloud console. | NEW |
| CMT-014 | **Advisory only.** The screen, the drawer, every dialog and the initiative text say OmniOps never buys, changes or cancels a commitment and never changes any resource (SCP-001). No agent can accept, defer, reject or hand out. Missing usage history is shown as no recommendation, never as a guess. | SCP-001 |

Permissions (add to the Appendix F matrix): "Accept, defer or reject a cost recommendation": N N Y Y Y (L3 or above, CMT-009). "Create an initiative from a cost recommendation": N N N Y Y, or a tenant administrator (CMT-010, PRG-002).

### 6C.2 Ownership and tagging; trends and team views

#### Ownership and tagging

| ID | Requirement | Src |
|---|---|---|
| OWN-001 | **Answer first.** The heading says what share of assets have an owner and how much monthly spend has none, computed from the register on screen. An empty register says ownership cannot be measured, never 0%. | USE-001, MET-002 |
| OWN-002 | **What counts as an owner.** A named person or team. Blank, Unassigned, Unknown, None, n/a and a dash do not count. | MET-002 |
| OWN-003 | **Required tags** are owner, team, environment, cost centre and tier. An asset is complete only with all five. | NEW |
| OWN-004 | **Four tiles**: ownership coverage (assets with an owner); required-tag coverage (assets with all five tags, and the tag most often missing); unowned spend a month (amount, share of asset spend, number of assets); orphaned Tier 0 and Tier 1 (count and first names). Each tile shows a visual and its counts. | USE-012 |
| OWN-005 | **Systems are counted separately from assets** in spend, because a system's cost already includes its assets. Unowned systems appear in the unowned-spend note and in the orphaned count. | NEW |
| OWN-006 | **Fix list.** A data table (USE-010) of assets and systems that lack an owner or a required tag, unowned first, then by tier, then by cost. Filters by tier (including untiered), team (including no team) and missing tag. Export CSV matches the filtered rows and states SAMPLE. | USE-010 |
| OWN-007 | **Assign owner** needs L4 or above, or a tenant administrator (`program.delegate`). Others see the button disabled with the reason. The form asks for the owner, and for team and cost centre only when those tags are missing. | ROL-012 |
| OWN-008 | **Assigning updates the record and is audited.** The asset's owner changes, or for a tiered system `facts.ownerAssigned` becomes true, so the Tier compliance checklist shows the Owner criterion as passed at once. An audit entry names the person, the item and the owner. The person named is notified. | TIR-002, DOC-009 |
| OWN-009 | **Drawer shows the missing tags.** Each of the five tags is listed as present or missing with a word, never colour alone. A Tier 0 or Tier 1 item with no owner says it fails its tier standard. | USE-003 |
| OWN-010 | **Bulk fix hint.** The page links to Bulk uploads for fixing many owners at once, and says a second person approves and the change can be undone. | DAT-029 |
| OWN-011 | **Orphaned means Tier 0 or Tier 1 with no owner**; such items fail the owner criterion of TIR-002. | TIR-002 |
| OWN-012 | **Pure calculations** (has owner, coverage percentage, missing tags, tag coverage, unowned spend, orphaned critical) live in the domain package and are tested including empty input. A percentage with nothing to measure is null, never zero. | PRN-002 |

#### Trends and team views

| ID | Requirement | Src |
|---|---|---|
| TRD-001 | **Answer first.** The heading states, for the chosen range, how Tier 0 compliance, ownership coverage and verified saving moved. | USE-001 |
| TRD-002 | **Range.** 3, 6 or 12 months in a pressed-state button group. Every chart, table and export follows it. | USG-009 |
| TRD-003 | **Six measures, month on month**: total spend against budget, verified saving a month, Tier 0 compliance %, Tier 1 compliance %, ownership coverage %, runbooks in date % (Tier 0 and 1). The latest month is computed from the same functions as the other screens and equals them. | TIR-009 |
| TRD-004 | **Small multiples, one axis each.** One chart per measure (spend and budget share one chart because both are dollars). No dual axis. Direct label of the latest value at the line end; a legend where two lines share a chart. | CHT-001 |
| TRD-005 | **Hover and keyboard.** Each chart shows its values on hover and by arrow keys when focused. | CHT-003 |
| TRD-006 | **Table and CSV.** Each chart has View as table. A table of all measures by month sits below, with Export CSV. The CSV starts with a SAMPLE line and matches the range. | CHT-001 |
| TRD-007 | **Tiles compare this month with last month.** Each states the change in words: up or down, by how much (a percentage for money, points for percentages), and better, worse or within normal movement. An arrow is never alone. Movements inside the tolerance count as unchanged. | CHT-003 |
| TRD-008 | **Team view.** One row per team with spend, verified saving, share of systems meeting standard and overdue initiatives, this month against last month, each with an arrow and words. Teams are alphabetical. No individual is named or ranked and the page says it is not a leaderboard. | PRG-008 |
| TRD-009 | **SAMPLE labelling.** History is seeded, deterministic and invented; the page and every export say so. | PRN-007 |
| TRD-010 | **Pure calculations** (month delta, better or worse by measure, series direction, direction in words) live in the domain package and are tested. A percentage change from a zero base is null. | NEW |

### 6C.3 People and Teams

OmniOps is the **source of truth for the organisation's infrastructure, people, teams and service health as the executives see them**. It does not replace the systems that own each fact. It reads them, reconciles them, keeps the provenance of every value, shows where sources disagree, and lets a person with the right to do so approve one merged record.

#### Sources of truth

| Field | System of record | Notes |
|---|---|---|
| Person, email, status (active, on leave, left) | Identity provider (Entra ID, Okta, Google Workspace) | Joiners and leavers come from here (ROL-015) |
| Title, manager, city | Identity provider; the HR system where one is connected (optional) | HR is optional. Without it, a missing title, manager or city is Unknown |
| Team membership | Directory groups, Microsoft Teams, GitHub or GitLab teams | Directory groups win when sources disagree (TEAM-012) |
| Team lead, parent team | Directory group manager, service catalog | Service catalog wins for parent team |
| System ownership | Service catalog, CMDB, CODEOWNERS | Feeds owner labels on Tier compliance and Ownership |
| On-call | PagerDuty | A system with no rota is a gap only when the rota is known to be absent (TEAM-008) |
| Cost allocation and cost centre | Cloud tags and the service catalog | Service catalog wins for cost centre |
| Level and named roles | OmniOps itself, granted and audited (ROL-012) | Everyone in the directory is a viewer by default (ROL-014) |
| The reconciled view | **OmniOps** | Holds one record per team and person with a source and an observed time on every field |

#### People

| ID | Requirement | Src |
|---|---|---|
| PPL-001 | **Answer first.** The People directory heading says how many people are in the directory and how many who have left are still on a team. | USE-001 |
| PPL-002 | **Work facts only.** OmniOps holds a person's name, email, title, manager, team, city (not an address) and status. It holds no date of birth, home address, phone number, pay, performance, health, leave reason or any other personal data, and the data model has no field for them. | PRN-001, ROL-015 |
| PPL-003 | **Directory table** uses the standard data table (USE-010, USE-011): search, per-column filter, sort, pagination and a CSV of the filtered rows that states SAMPLE in its name. | USE-010 |
| PPL-004 | **Person drawer** shows status, title, email, city, manager, manager chain, team or teams, level, named roles, owned systems, on-call, and open cost initiatives owned. | USE-003 |
| PPL-005 | **Source beside every fact.** Each fact in the drawer names its source and when it last synced. A source that is behind schedule says so. | USE-004, PRN-001 |
| PPL-006 | **Unknown is not blank.** A missing title, manager, city or on-call record is shown as Unknown, sorts last, and is never shown as zero, blank or negative. | PRN-002, USE-011 |
| PPL-007 | **Manager chain** is read from manager links up to the top, stops on a cycle, and shows Unknown where the manager is not known. | NEW |
| PPL-008 | **Level and roles are read, not edited here.** The drawer reads the level and named roles that Admin holds and links to the Admin "People and roles" tab. People who have no grant show level L1 and "viewer by default". | ROL-012, ROL-014 |
| PPL-009 | **People come from the directory.** The directory lists only people the identity provider vouches for. A person who leaves is shown with status Left and loses access at the next sync (ROL-015). | ROL-014, ROL-015 |
| PPL-010 | **Leavers are visible.** A person with status Left who is still on a team, still named owner of a system, or still on an on-call rota is called out at the top of the drawer. | NEW |
| PPL-011 | **No ranking.** Nothing on these screens scores, ranks or compares individuals. Counts are about data quality. | PRG-008 |
| PPL-012 | **Sources of truth table** on the People directory states, for each fact, the system of record and its last sync, with a CSV. | NEW |
| PPL-013 | **SAMPLE labelling.** Names, emails and teams are invented; every screen and CSV says so. | PRN-007 |
| PPL-014 | **Keyboard and narrow screens.** Rows open the drawer by keyboard; tables become cards at 390 px with no horizontal scroll. | USE-011 |

#### Teams

| ID | Requirement | Src |
|---|---|---|
| TEAM-001 | **Team record.** id, name, lead (or none), members, cost centre, parent team (or none), and for each field a source and an observed time. A field with no source says so. | PRN-001 |
| TEAM-002 | **Organisation structure.** A table with parents before indented children, showing lead, member count, cost centre, systems owned, monthly cost of those systems, Tier 0 and Tier 1 systems meeting the standard (with a meter and the count), open data problems, and Open. Cost and tier figures use the same functions as Tier compliance. | TIR-002, USE-012 |
| TEAM-003 | **Team drawer** shows the open problems for the team, lead, parent, cost centre, members, systems, on-call, initiatives, the monthly confirmation state, and the sources comparison. | USE-003 |
| TEAM-004 | **Sources compared.** A table of lead, members, cost centre and parent team as the OmniOps record, the directory group, GitHub and the service catalog say them, with the sync time of each source. Differences are marked in words (Differs or Agree), not by colour alone. A source that lacks the team says so; a field a source does not provide is Unknown and never counts as a disagreement. A CSV of the table is available. | PRN-002 |
| TEAM-005 | **Findings.** `teamHealth` returns typed findings: no lead, one member, member has left, member not in directory, looks like a duplicate, person on three or more teams, no on-call cover, owns no systems, missing in a source, sources disagree. Order is by type then by subject. Each finding names the teams it affects. | NEW |
| TEAM-006 | **Leavers and unknown people.** A member (or lead) with status Left is reported as a leaver. A member id the directory does not know is reported separately; it is not assumed to have left. | PRN-002 |
| TEAM-007 | **Duplicates and over-counting.** Two teams are duplicate-looking when the shared members are at least 80% of their combined members (shared over union). A team inside a much larger team is therefore not flagged. A person on three or more teams is flagged once. | NEW |
| TEAM-008 | **On-call.** A team is flagged only when it owns systems, none has on-call cover, and at least one is known to lack it. A team whose systems all have unknown on-call is not flagged. | PRN-002 |
| TEAM-009 | **Sources.** A team present in one source and absent from another is flagged. A source that returned no teams is unknown, not a source that lacks every team. A disagreement is raised for lead, members (as a set, order ignored) or cost centre, only between sources that provide the field. | PRN-002 |
| TEAM-010 | **Answer first.** The Team data health heading reads "N problems across M teams", counting open problems and the distinct teams they affect; with none it says no problems were found. | USE-001 |
| TEAM-011 | **Propose merged record.** `proposeTeam` returns a proposed record and every difference, and applies nothing. The dialog lists what each source says, the proposed value, why, and whether it changes the record. Approving applies it, records the source on each changed field and writes an audit entry. If nothing would change, approving says so. | USE-002 |
| TEAM-012 | **Merge rule.** Per field, the preferred source wins (directory group for lead and members, service catalog for name, cost centre and parent team); an unlisted source ranks last; a tie goes to the newer observation. A source may clear a field (null). The preference order is data, not code. | DEC-TEAMS A manual override (SRC-002) always beats the preferred source and the sync. |
| TEAM-013 | **Confirmation due.** `confirmationDue(team, lastConfirmedAt, today, days = 30)` returns due on day 30 and overdue after it, with days since and days overdue. A team never confirmed, or with an unreadable date, is due and overdue with no day count. | NEW |
| TEAM-014 | **Confirm your team.** Once a month the team lead sees the teams that are due and can Confirm (lead, member count, cost centre and systems shown) or Correct (lead, cost centre, and a required note on what was wrong, including members to add or remove, which is changed in the directory group). Each is logged in the team's confirmation history with who and when, and audited. A correction applies the lead and cost centre and records "Team lead correction" as the source. | NEW |
| TEAM-015 | **Permissions.** Editing a team record needs L4 or above, or a tenant administrator (`team.edit`, same rule as handing out work, PRG-002). Confirming or correcting a team needs that team's lead, or L4 or above, or a tenant administrator (`team.confirm`). A disabled button says why. Every change is audited with the person, the team and the change. | ROL-012, GOV-003 |
| TEAM-016 | **Fixes.** Each problem type has one fix: assign lead (choose an active member), remove from team (leaver or unknown person; warns if they are the lead), merge teams (members combined, children moved, the other record removed; blocked while both own systems), add on-call link (https link; treats the team as covered until the service catalog next syncs), confirm as intended (one member, many teams, no systems; needs a reason and leaves the open count), propose merged record (missing in a source, sources disagree). | NEW |

### 6C.4 Weekly executive digest and board pack

#### Weekly executive digest

| ID | Requirement | Src |
|---|---|---|
| DIG-001 | **A weekly executive digest.** A new notification topic, **executive-digest**, sends one plain-text email a week that says how the organisation is doing, built from the same facts as the executive scorecard (EXE-001). Any signed-in person, at any level, can preview the digest they would receive (read-only; nothing is sent or stored). | NEW (user-directed) |
| DIG-002 | **Content.** Six items, each with one line of facts and a link to the record: spend against budget; verified saving against the program target (estimates are never counted, PRN-013); Tier 0 and Tier 1 compliance; overdue initiatives; what is waiting for this person to decide; what changed this week. A figure that has not been reported says so ("No spend figure has been reported yet") and is never filled in or shown as a pass (PRN-002). The subject is "OmniOps weekly executive digest, <ISO week>". Figures show the date they are as of (EXE-001). | NEW |
| DIG-003 | **Personal choice, off by default.** Each person has a preference **executiveDigest** with on or off and a weekday (Monday to Sunday, default Monday), stored with their other notification preferences. Everyone starts with it off. It is validated, and an invalid value is refused with a reason. **Recipient scope:** the figures are the tenant's, but "waiting for your decision" lists only what that person may decide (separation of duties: never their own request, GOV-003, DAT-034), and "what changed" lists asset changes only for L3 and above (NTF-005), never the audit log itself (ROL-005). | NEW |
| DIG-004 | **Who is mailed and who can send.** The recipients are the people in the tenant who turned the digest on, who have an email address, and whose chosen weekday it is (in their own time zone when they set one). **Only a tenant administrator can send** (a schedule runs the same operation; an administrator can also send now to everyone subscribed, whatever their weekday). Everyone else gets 403. **Quiet hours, the daily digest and in-app only do not apply** to this email (NTF-012 covers asset-change email only). | NEW |
| DIG-005 | **Once per person per ISO week.** The notification for a person and an ISO week (for example 2026-W50; weeks start on Monday and belong to the year of their Thursday) has a fixed identity, so a repeated send, or two administrators sending, never mails the same person twice that week. A digest that failed to send is retried by the next send, and only that one. | NEW |
| DIG-006 | **Never blocks, always recorded.** A failing provider never fails the send action. Each digest has a status (queued, sent, failed) and the error, shown to administrators and retried (NTF-008). The send is audited with the week and the counts of sent, failed and skipped, and says why each person was skipped (no email, not their day, already sent). | NEW |
| DIG-007 | **Tenant isolation.** Facts, recipients and decisions come only from the caller's tenant. A tenant administrator can send only to their own tenant, and no digest ever contains another tenant's figures or records (ARC-007). | NEW |
| DIG-008 | **Prototype.** Notification preferences show the weekly digest switch and its weekday, and a **Preview this week's digest** dialog builds the digest in the browser from the same facts, with each item linking to its page. See UX-039. | NEW |

#### Board pack

| ID | Requirement | Src |
|---|---|---|
| BRD-001 | **Export board pack.** The Executive scorecard has an **Export board pack** action next to Export CSV. It replaces the "formatted board pack is future work" note in EXE-003 for the print-ready HTML pack; a designed PDF with tenant branding stays future work (FUT-011). | NEW (user-directed) |
| BRD-002 | **One page.** The pack is one A4 landscape page. It opens on the answer sentence of the scorecard, then six tiles (spend against budget, verified saving, Tier 0, Tier 1, initiatives overdue, runbooks in date), compliance by tier, the cost program by team, the top Tier 0 and Tier 1 gaps, and the decisions needed (what is pending, who it waits on, when). If there are more decisions than fit, it says how many more are in OmniOps. | NEW |
| BRD-003 | **Opens and downloads.** The action opens the pack in a new window, ready to print or save as PDF (a Print button, hidden when printing), and also downloads it as a single .html file named omniops-board-pack-<date>.html. If the browser blocks the new window, the file is still downloaded and the message says so. | NEW |
| BRD-004 | **Labelled.** The pack shows the date and the time the figures are as of, "Prepared from OmniOps AI", and, while the data is sample data, a **SAMPLE DATA** label and a line saying all figures are invented. | NEW |
| BRD-005 | **Self-contained.** The file makes no external request: no fonts, scripts, images or styles are loaded from anywhere, and no data leaves the browser. It uses the system font and works offline. | NEW |
| BRD-006 | **Same facts.** Every figure comes from the same calculation as the scorecard, so the pack and the page never disagree. It states that a saving counts only when confirmed against billing by someone other than the owner, and that targets and verified savings are never added (PRN-013, FIN-003). | NEW |

### 6C.5 Help pack

#### Glossary

| ID | Requirement | Src |
|---|---|---|
| GLS-001 | **A Glossary screen** (Support group, between About and Help) opens on a sentence giving the term count and tells the person how to search. | ABT-007 |
| GLS-002 | **At least 40 terms**, each with a plain definition of one or two sentences and a topic. Required terms include SLI, SLO, SLA, error budget, RTO, RPO, runbook, tier 0 to tier 3, production readiness, potential and realized savings, evidence, evidence snapshot, watermark, MCP, BYOC, RLS, DORA, commitment coverage, levels L1 to L5, named role, separation of duties. | ABT-007 |
| GLS-003 | **Live search and topic filter.** Typing filters on every word across term, definition and topic while focus and cursor stay in the box. Topic buttons are a pressed-state group. A Clear action resets both. | HLP-002 |
| GLS-004 | **Count announced.** "N of M terms shown" is a polite live region. An empty result says what to do next and offers Open Help (USE-005). | HLP-002 |
| GLS-005 | **Where it appears.** Every term has a button to the screen where it is used. | NEW |
| GLS-006 | **Honest and plain.** Definitions state that a saving is realized only after billing confirms it, that Unknown is never zero, and that OmniOps never stops or deletes an asset. Terms come from this document (section 2.1) and Appendix F and H. | PRN-011 |

### 6C.6 Status of the future-release items

- **FUT-007 Ownership and tagging**: scheduled in release 1.1 and specified by OWN-001 to OWN-012. Prototype built (SAMPLE data). Still open: reading real tags from sources, tag-policy enforcement, spend attribution by owner.
- **FUT-012 Trends and team views over time**: scheduled in release 1.1 and specified by TRD-001 to TRD-010. Prototype built (SAMPLE history). Still open: real monthly snapshots. The "team leaderboards" wording is withdrawn: release 1.1 shows team facts only and never ranks people (TRD-008). TIR-009 (monthly compliance trend) is delivered by TRD-003.
- Release 1.1 adds People and Teams. Built as a prototype on SAMPLE data. Still open: reading the real identity provider, directory groups, Microsoft Teams, GitHub or GitLab, service catalog and PagerDuty; correcting a source from OmniOps is planned for release 1.2 and only for descriptive data (SRC-009 to SRC-015); until then a manual override (SRC-002) is how a correction is kept.

---

## 6D. Source of truth, manual overrides and corrections at source (release 1.2, planned)

OmniOps aims to be the view of record that executives rely on for infrastructure, people, teams and service health. That only works if every fact says where it came from, a person's correction is never silently lost, and a correction can be sent back to where the fact lives. Release 1.1 shows sources and keeps corrections inside OmniOps in some screens; this section is the rule for all of them and is built in release 1.2.

| ID | Requirement | Src |
|---|---|---|
| SRC-001 | **Provenance on every fact.** Every fact about an asset, person, team, owner or tag shows beside it where it came from, when it was last confirmed and whether another source disagrees. A fact with no known source is shown as Unknown (PRN-002). | NEW (user-directed) |
| SRC-002 | **Manual overrides take preference over sync.** A correction made by a person in OmniOps is stored as a **manual override** in its own layer. Each field keeps the synced value, the override (if any) and the value shown. The shown value is the override. A sync never replaces, clears or hides an override. The override is tagged Manual override with who set it, when and the reason, in every view and export. | NEW (user-directed) |
| SRC-003 | **What can be overridden.** Descriptive fields: owner, team, cost centre, environment, criticality, tags, runbook link, manager, team membership. Observed facts (billed cost, usage, health, timestamps, run results) are never overridden, because the screen would then be wrong on purpose. | NEW |
| SRC-004 | **The source is still read.** While an override exists the field also shows "source says: value" whenever the source value differs. The difference is listed on the Conflicts screen (SRC-009). | NEW |
| SRC-005 | **Overrides retire themselves.** When the source later holds the same value as the override, the override closes as "confirmed at source" and the field shows the source as its origin. | NEW |
| SRC-006 | **Overrides are reviewed.** Each override has a review date (default 90 days, tenant-tunable). One past its review date appears in the data health views until someone confirms, changes or removes it. | NEW |
| SRC-007 | **Who may override.** The people who may correct that kind of data today: the owner or the team's lead, L4 or above, or a tenant administrator. Every override is audited and can be reverted in one step; reverting shows the synced value again. | NEW |
| SRC-008 | **Overrides view.** A screen lists every field currently overridden by source, team and age, with a count per source, so a source with many overrides is seen as a data problem to fix at the root. | NEW |
| SRC-009 | **Conflicts screen.** Lists every field where an override and its source disagree. Each row shows the field, the override, the source value, who set it and when, and asks what should happen. | NEW (user-directed) |
| SRC-010 | **The options depend on what OmniOps can do for that source and field.** Write access granted: *Correct at source* (the default), Keep override, Accept source value. No write access but a ticket or pull request is possible (for example a service catalog or CODEOWNERS): *Open a ticket or pull request to correct it*, Keep override, Accept source value. Read only: Keep override and Accept source value, with the reason and who administers that source. | NEW (user-directed) |
| SRC-011 | **It asks; it never decides.** Even where write access exists, correcting at source is a visible choice that shows the exact change (source, field, before and after). Nothing is pushed silently, and no agent can choose it (PRN-005). | NEW |
| SRC-012 | **Write access is a separate grant.** A source is connected read-only by default. Writing needs its own narrower grant (for example edit tags, never edit resources), shown on the connection, approved by a tenant administrator, and switchable per source and per field. The default is off. | NEW |
| SRC-013 | **Write flow and honesty.** A correction sent to a source has the statuses queued, sent, confirmed at source, failed. It is confirmed only when the next read matches. If the source changed while the correction waited, both values are shown and the person chooses. A rejected write leaves the override in place and says why. | NEW |
| SRC-014 | **People data.** A change to a person's directory record (manager, team, group) is sent as a request to the directory owner unless the tenant's policy allows a direct write. | NEW |
| SRC-015 | **Bulk, evidence, scope.** Several conflicts from one source can be handled together after a preview, with evidence kept as for bulk upload (DAT-038). Correction at source applies to descriptive data only: it never resizes, deletes, stops, reconfigures or changes policy on a resource (SCP-001, PRN-005, SAF-005). | NEW |

Acceptance: see ACC-053. In short, a manual override survives every sync and is shown tagged with who, when and why; a source that later matches closes the override as confirmed at source; an override past its review date appears in the data health views; observed facts cannot be overridden; the Conflicts screen offers Correct at source only where a write grant exists, shows the exact change first, records queued, sent, confirmed or failed, and never writes without a person's choice; an infrastructure change is never offered. Scenarios (Appendix G): Sync over override (sync brings a different owner, the override still shows), Source catches up (override retires), Read-only source (only Keep and Accept offered with a reason), Source changed while waiting (both values shown), Rejected write (override stays, reason shown).

### 6D.1 Release 1.2 plan (proposed)

Overrides, the Conflicts screen and correction at source (SRC-001 to SRC-015, FUT-018); service health by tier (FUT-014); the reliability scorecard (FUT-001); the risk register (FUT-011); and a single list of decisions needed from a senior person (FUT-015). Release 1.1 is what section 6C describes. The PostgreSQL step is done in code: the partitioned schema, storage interface, registry and router exist (section 14.2), the API handlers use the storage interface through the router, and `DATABASE_URL` selects PostgreSQL (the first step of release 1.2). What remains is proving it with the real `pg` driver in CI and on a hosted PostgreSQL service, and creating production tenants through registry entries.

---

## 6E. Sample tenant: a dummy customer built through the real bulk upload flow (SMP-001 to SMP-008)

The product can be exercised without a customer. One script builds a clearly labelled dummy tenant, "Acme Demo", and loads it only through the paths a real tenant would use. No sample data is ever committed to the repository.

| ID | Requirement | Source |
|---|---|---|
| SMP-001 | **One dummy tenant, labelled everywhere.** The script creates a tenant named "SAMPLE - Acme Demo (DEMO DATA, not a real customer)". Its tenant ID starts with `sample-`. Every type name starts with "SAMPLE Acme Demo", every person ID starts with `demo-`, every person's address ends in `@acme-demo.example`, every name or title in a record starts with "[SAMPLE]", and every record has a managed field "Data label" holding "SAMPLE / DEMO DATA". Nothing in it can be mistaken for a real customer. | NEW (user-directed) |
| SMP-002 | **People, levels and roles.** The tenant has people at every level L1 to L5 who hold only work facts, exactly one tenant super administrator (ROL-010), two tenant administrators at different levels (ROL-009), an auditor (ROL-005), an L5 who submits uploads and a different L5 who approves them. Roles are granted through the same grants as any tenant (ROL-012). The people are stored with the tenant, so the development API signs them in and no other tenant is affected. | ROL-005, ROL-009 to ROL-012 |
| SMP-003 | **Everything arrives through the real flow.** Five asset types are defined by an L5 as user-defined types (DAT-012), with the managed fields marked (DAT-030): teams, people, systems (id, name, criticality that sets the tier, team, owner, monitoring, on-call, runbook age, availability target and actual, disaster recovery test age and whether it met its recovery time, restore test age, overdue critical fixes, security review age: the facts of TIR-001 to TIR-010), monthly cost per system with its budget (sensitive fields, DAT-033) and cost-reduction initiatives (title, kind, team, owner, due date, target, verified saving, status). One discovered field ("Cloud account") exists so that the refusal case is real. Each file goes upload, preview, submit by the L5 submitter, approve by the different L5, applied (DAT-034), with the evidence stored (DAT-038). Rows are written by no other path. | DAT-012, DAT-029 to DAT-038 |
| SMP-004 | **Realistic variety.** The systems number 48 across Tiers 0 to 3 (6, 12, 16 and 14), and in each of Tiers 0, 1 and 2 some meet their standard, some fail it and some are unproven because evidence is missing (PRN-002); Tier 3 has some meeting and some failing. There is a month-over-month cost for every system and a budget close to the spend. There are 14 initiatives in every status, with verified savings only on verified ones and some past due (PRG-003, PRN-013). A later file updates six systems so that before and after values are on record. | TIR-005, PRG-004 |
| SMP-005 | **Evidence of every outcome.** The load includes (a) one file refused as a whole because it names a discovered column, and (b) one file with four deliberately bad rows (an unreadable date, a choice that does not exist, a number written in words, a repeated identity) that is refused in *stop if any row is rejected* mode with its rejected-rows file, submitted again in *apply the valid rows* mode so the four rows are skipped and reported, and then corrected so the four rows are created and the other ten are unchanged. Refused runs are stored as runs in the state refused (DAT-038). | DAT-030, DAT-032, DAT-033, DAT-038 |
| SMP-006 | **The scorecard is computed on the server from what was imported.** After every applied upload, and after every undo, the server recomputes the executive scorecard figures (spend against budget for the latest month with cost lines, verified saving against target, Tier 0 and Tier 1 compliance, overdue initiatives) from the tenant's imported values and stores them for the executive digest. It uses the same domain functions as the screens (tier roll-up and its standard, cost-program roll-up) and holds no second copy of those rules. A blank value is "not measured", never zero or a pass (PRN-002). A tenant that has imported none of the three kinds of data keeps whatever figures it had. Types are recognised by their family (`systems`, `costs`, `initiatives`) and columns by name. | EXE-001, DIG-002, TIR-005, PRG-004 |
| SMP-007 | **Reading the scorecard.** `GET /v1/scorecard` returns the stored figures and the detail behind them (all four tiers with meeting, failing and unproven counts, and the program roll-up by team) to any signed-in member, at any level, for that member's own tenant only. A tenant with no imported data gets empty figures. The weekly executive digest (DIG-001 to DIG-007) therefore reports real numbers for the sample tenant, with decisions and changes still limited to what each person may see (DIG-003). | DIG-003, DIG-007, ARC-007 |
| SMP-008 | **Clean repository, one command each way.** `pnpm sample true` (the default) builds the tenant and writes its CSV files and a summary of the runs to the git-ignored folder `.sample/`; running it again replaces the tenant, so it is repeatable. `pnpm sample false` removes every row of the sample tenant (types, uploads and their evidence, values, grants, audit, notifications, settings) and the `.sample/` folder, and touches no other tenant. Sample data is generated by the script and is never committed. | NEW (user-directed) |

#### Data placement by kind of data

| Kind of data | Store | How tenants are kept apart | Authority? | Retention and deletion |
|---|---|---|---|---|
| Tenants registry, identity mappings, roles, catalog definitions, schedules, billing and entitlements, connector registry | Platform PostgreSQL (control plane) | Platform tables; tenant ID is a column, access only through the control-plane service | Yes (platform) | Kept while the tenant exists; deletion record kept |
| Platform audit | Platform PostgreSQL, append-only | Tenant ID on every entry | Yes | SEC-004 |
| Assets, incidents and records (built-in and user-defined types) | Tenant PostgreSQL | Row-level security on `tenant_id` | Yes | Catalog retention per type |
| Governance and approvals | Tenant PostgreSQL | Row-level security | Yes | SEC-004; never shortened by ordinary users |
| Savings ledgers | Tenant PostgreSQL | Row-level security | Yes | SEC-004; restored first (NFR-009) |
| Tenant audit trail | Tenant PostgreSQL, append-only | Row-level security; no update or delete for the application role | Yes | SEC-004 |
| Run history, watermarks, stale records | Tenant PostgreSQL | Row-level security | Yes | Catalog retention |
| Uploads: run record, log, plan, decision | Tenant PostgreSQL | Row-level security | Yes | Until audit retention ends (DAT-038) |
| Upload file as received, evidence bundles, evidence files, raw payloads | Object storage | Tenant-prefixed keys and the tenant's encryption key | File is evidence; hash kept in PostgreSQL | Crypto-erase (DEC-13) |
| Notifications, preferences, saved views, teams and people | Tenant PostgreSQL | Row-level security | Yes | Per policy; a person's preferences go with the person |
| Logs, metrics, costs, trends | Columnar store (ClickHouse is the candidate, ARC-004) | Tenant-prefixed partitions | No (rebuilt or replayed, NFR-009) | Catalog retention; erased with the tenant key |
| Relationships between assets, teams and services | Graph store (Neo4j is the candidate, ARC-004) | Tenant ID on every node and edge | No | Rebuilt from relational facts |
| Caches and queues | Redis | Tenant-prefixed keys | Never (ARC-005, ARC-024) | Expires; rebuilt |
| Type definitions (metadata over all of the above) | Catalog, in the control plane (ARC-008) | Tenant ID on user-defined types | Yes | Per DAT-009 |

#### Status today (to appear in the Architecture and Limits tabs and Appendix N)

| Piece | Today | Planned |
|---|---|---|
| Development API store | SQLite, ten tables each keyed on `tenant_id`; every query filters by tenant. Kept for local runs and fast tests, selected when `DATABASE_URL` is not set (`OMNIOPS_DB`), same behaviour as before the cutover | Retired for production when PostgreSQL is live |
| PostgreSQL schema | `db/migrations/0001` to `0004`: all tables hash-partitioned by tenant with forced row-level security, asset attribute layers, control-plane tables and lifecycle procedures (DBR-001 to DBR-022). Applied to PostgreSQL 16 and checked for isolation, pruning, own-partition and offboarding. The API's request handlers, identity, SCIM, sync, scorecard and sample-data code use the asynchronous storage interface obtained once per request from the router, and setting `DATABASE_URL` serves every request from PostgreSQL. Run against a real server only by hand through a stand-in driver and by CI; the real `pg` driver is exercised by CI only (DBR-021) | Production tenants through registry entries; scale test (ARC-028) |
| Collected records | In memory | Columnar and object storage |
| Graph, columnar, object store, Redis | Not wired in | Per ARC-004 once validated |
| Per-tenant keys, crypto-erase, dedicated tiers, quotas, restore order, tenant export and delete | Specified | Phase 2 onward |

## 6F. Identity and directory per tenant (IDN-001 to IDN-014)

Decision DEC-35 (product owner): **single sign-on and directory sync are configured per tenant.** Each organisation brings its own identity provider and its own directory. Nothing is shared between tenants, no real identity-provider account is needed to build or test it (the code takes an injectable HTTP client and clock), and every secret stays in the vault (SEC-005).

| ID | Requirement | Source |
|---|---|---|
| IDN-001 | **Per-tenant identity settings.** A tenant administrator (`tenant.identity`, any level) reads and replaces the tenant's sign-in settings: provider kind (`oidc`, `saml-metadata-later` or `none`), issuer, client id, a vault reference to the client secret, the allowed email domains, and the group table (IDN-003). The server refuses any field that looks like a secret (a key name containing pass, secret, token, api key, credential or private unless it ends in `Ref`, or a value that looks like a key, a PEM block or a token) and accepts only vault references of the form `vault:path/name`. Issuer, organisation and metadata addresses must be public https addresses: no IP numbers, no `localhost`, no internal names, so the server cannot be pointed at the inside of the network. A domain can belong to one tenant only (409 otherwise). SAML is stored and shown as **cannot sign in yet**. | ROL-009, ROL-015, SEC-001, SEC-005, DEC-35 |
| IDN-002 | **Per-tenant directory source.** Source kind `scim`, `microsoft-graph`, `google-workspace`, `okta` or `none`, each with its own vault references (Entra: tenant id, client id, client secret reference; Google: customer id, administrator email, service-account key reference; Okta: organisation address, API token reference) and a sync interval of 15 to 1440 minutes. Validated like IDN-001. | ROL-015, SEC-005, DEC-22 |
| IDN-003 | **Groups to access, viewer by default.** The group table maps a directory group name to a level (L1 to L5), a named role or both. A person gets the highest level any of their groups gives and every role any of their groups gives; with no match they are a viewer (L1, no roles). The default is fixed and shown. The super administrator role can never be given by a group (ROL-010). A row that gives `tenant-admin` can be added or removed only by the super administrator, because administrator roles are handed out by them (ROL-012); other changes to the table need only a tenant administrator. | ROL-002, ROL-010, ROL-012, ROL-014, ROL-015 |
| IDN-004 | **Test connection.** `POST /v1/tenant/identity/test` (saved settings, or settings in the body without saving) reports plain reasons, one per check: the discovery document is reachable and names the configured issuer; the signing keys are published and at least one is RS256 or ES256; PKCE S256 is offered; the client secret reference resolves in the vault (never shown); for a pull source, the credential works and one page of people can be read; for SCIM, a token exists. It never changes anything. | SEC-005, UX-015 |
| IDN-005 | **OIDC sign-in per tenant.** Authorization code flow with PKCE (S256), state and nonce. The tenant is chosen by email domain or by tenant id. State, nonce and verifier are random, stored server-side, valid for 10 minutes and used once. The client secret is read from the vault and sent only to the token endpoint. On success the person is created on first sight as a viewer (ROL-014), the group table is applied (IDN-003, IDN-010), and the API answers with a signed session token (HMAC-SHA256, 8 hours) that every request presents as a bearer token and that is checked against the directory on each request. The development header login stays behind its guard: the API refuses to start unless `OMNIOPS_DEV_LOGIN=true` or `OMNIOPS_SESSION_SECRET` is set, and with the development login off the header is ignored. | ROL-014, ROL-015, SEC-001 |
| IDN-006 | **ID token verification.** With `node:crypto` against the issuer's published key set (JWKS): RS256 and ES256 only (never `none` or a shared-secret algorithm); signature; issuer equals the configured issuer; audience contains the client id (and `azp` when there are several); expiry (60 seconds of clock leeway); not-before and issued-at not in the future; nonce equals the one for this attempt; a subject; an email that is present and not marked unverified; an email domain the tenant allows. Every refusal names its reason in plain words. A replayed or unknown state, and one older than 10 minutes, is refused. | SEC-001 |
| IDN-007 | **Inbound SCIM 2.0 per tenant.** `/scim/v2/Users` and `/scim/v2/Groups`: create, replace, patch (including the `Replace`/`add`/`remove` shapes Entra ID and Okta send and the string `"False"`), delete, list with `filter=userName eq "x"` (and `emails.value`, `externalId`, `id`; `displayName` for groups) with `startIndex` and `count`, and `ServiceProviderConfig` and `ResourceTypes`. Authenticated with a per-tenant bearer token whose **hash** (SHA-256) is the only thing stored. The token is created or rotated by a tenant administrator, shown once, and the old one stops working at once. SCIM answers 403 unless the tenant chose SCIM as its directory source. Group membership feeds the group table. Only work facts are kept; other attributes are accepted and ignored (PPL-002). A person outside the tenant's allowed domains is refused. | ROL-015, SEC-001, PPL-002 |
| IDN-008 | **Leavers lose access at once.** `active: false`, delete (which deactivates and never erases), or being absent from or switched off in a pull sync: the person leaves the directory immediately (a session that has not expired is refused on its next request), every named role is removed, sign-in is refused, and the audit trail keeps the person. One email per batch goes to every tenant administrator and the super administrator naming who left and which roles were removed. If the leaver is the super administrator, access is removed but the role stays recorded so a tenant never has none or two (ROL-010); the audit and the email say platform support must hand it over (ARC-010). A person who returns is a viewer again, plus whatever the groups give. | ROL-010, ROL-015, SEC-006, NTF-010, PPL-009 |
| IDN-009 | **Pull sync.** For Microsoft Entra ID (Graph), Google Workspace and Okta, pure mapper functions turn the provider's user JSON into one directory person: name, email, title, manager, department, groups, active. Guests and external accounts are not the organisation's own people and are left out. `runDirectorySync(tenant)` reads everything, applies adds, changes and leavers idempotently (a second run on the same data changes nothing and writes no audit), and records a run: start and finish, counts (read, added, changed, unchanged, left, guests), errors, who left, and the **watermark**, the start of the last good run (JOB-011 language). A failed or held run never advances the watermark. A failed read changes nothing and never counts as everyone leaving. An empty answer is held; a run that would remove more than 25% of the people the source brought in is held until an administrator confirms. A source that is due by its interval runs by itself; two runs for one tenant never overlap; the last 30 runs are kept. | ROL-015, JOB-011, PPL-009 |
| IDN-010 | **A group never lowers a hand-given role.** The roles a group gave are remembered. When the group no longer applies only those are taken back, and a role a tenant administrator gave by hand after that is kept. A level follows the groups. Changing the group table re-checks everyone at once. | ROL-015 |
| IDN-011 | **Tenant isolation.** A person's id carries the tenant (`tenant:email`), so two tenants can have a person with the same name. The SCIM token, the group table, the login state and the people list are per tenant; a SCIM token never reads, changes or adds to another tenant's people or groups; an administrator of one tenant never reads another's settings or people; a leaver in one tenant sends no email to another. | ARC-007 |
| IDN-012 | **Audit and email.** Audited (SEC-006): settings change, token rotation, sign-in, first sight, access change, each leaver, a batch of leavers, a failed sync. Emailed to every tenant administrator and the super administrator with the actor, what changed and when (NTF-010): settings change, SCIM token rotation, a batch of leavers, a failed sync. The text never carries a credential or a vault reference. | SEC-006, NTF-010 |
| IDN-013 | **Admin tab.** Admin Control Center tab **Identity and directory**: the settings form (vault references only; a secret typed there is refused), Test connection with plain results, sync status, last run, people who left, the SCIM token shown once, and the group table. Tenant administrator only: others see disabled actions that say why. Every provider, person and run in the prototype is labelled SAMPLE. | UX-015, ROL-009 |
| IDN-014 | **What is kept.** For each person: identifier, name, email, title, manager, department, groups, tenant, status and when they last signed in. Never a password, never a token's value (only the SCIM token's hash), never a secret. | ROL-015, PPL-002, SEC-005 |

## 6G. Operator console for OmniOps staff (PLT-001 to PLT-030, DEC-39)

Built in the prototype on sample data (six console screens plus tenant detail). Nothing here is connected to a real tenant, database or key service.

**Two audiences (DEC-39).** OmniOps has two audiences with two sign-ins. (a) **OmniOps operators** (platform super administrator, platform administrators, platform support) use the **Operator console**. (b) Everyone else uses the **tenant app**. The two never share screens, navigation, roles or a sign-in realm.

| ID | Requirement | Source |
|---|---|---|
| PLT-001 | **Two audiences.** The product has an Operator console for OmniOps operators and a tenant app for everyone else. A person is in exactly one audience for a given sign-in. The console is not a mode of the tenant app: it has its own navigation, top-bar badge ("Operator console"), address and sign-in. | NEW; DEC-39 |
| PLT-002 | **Platform roles.** Three platform roles exist, separate from the eight tenant named roles (section 3.3) and from levels L1 to L5: **platform-super-admin** (exactly one), **platform-admin** (any number, at least two recommended) and **platform-support** (any number, read-mostly, can request access to a tenant). Counts: 3 platform roles, 1 super administrator. | NEW |
| PLT-003 | **Platform roles are never granted by a tenant.** A tenant administrator or tenant super administrator cannot give, see or remove a platform role, and a tenant role never confers one. Platform roles are held in the platform database (ARC-013) and set only through the platform's own process. | NEW; ROL-009, ARC-013 |
| PLT-004 | **Exactly one platform super administrator.** The role is transferred, never added, and the previous holder becomes a platform administrator in the same step, so there is never none or two (same rule as ROL-010, at platform level). The super administrator cannot approve their own offboarding request (PLT-018). | NEW; ROL-010 |
| PLT-005 | **What operators can see.** Platform-level facts only: tenant name, id, plan and entitlements, region, status, isolation tier and registry entry (database target, partition or bucket, region, encryption key *reference*, last backup, last restore test), counts of assets and people, quota use, health, whether OIDC and SCIM are configured (yes or no), the tenant super administrator's name and email, and the platform audit. | NEW; ARC-013 |
| PLT-006 | **What operators cannot see.** Assets, evidence, uploads, run records, people lists, teams, approvals, ledgers, the tenant's audit trail, secrets, tokens, key material and any tenant screen. Cross-tenant queries are impossible through the application API. A tenant screen reached by an operator shows "not available in the Operator console". | NEW; ARC-010 |
| PLT-007 | **Tenant users cannot reach the console.** Every `platform.*` action returns a plain reason to a tenant user, the console routes show "This page is not available to your role", and no tenant screen, menu, search result or link names or opens the console. The console address and tenant address are separate in the product; the prototype's demo user menu is the only bridge and is labelled demo only. | NEW |
| PLT-008 | **Separate sign-in realm.** Operators sign in through **Platform sign-in**, a realm with its own identity provider settings, sessions, cookies and address. A tenant's single sign-on (IDN-001) cannot open it. The user menu in the console names the realm ("Platform sign-in"). Sign-in and sign-out are written to the platform audit. | NEW; IDN-001 |
| PLT-009 | **No impersonation.** An operator never signs in as, or acts as, a tenant user. The "Open tenant app" entry opens a platform-level view of the product (release, plans, tenant counts) and an explanation; it never shows tenant data. | NEW; ARC-010 |
| PLT-010 | **Tenants list.** A table of tenants with name, id, plan, region, database tier (pooled, dedicated, own cloud), status (active, trial, suspended; deleted after offboarding), created, assets count, people count and health. The heading states the answer (for example, "8 tenants: 5 active, 2 on trial, 1 suspended. 4 are over 80% of a quota."). Search, a filter on every column, status filter and CSV export are provided. | NEW |
| PLT-011 | **Tenant detail.** Plan and entitlements; quotas with usage against each (records, storage, source calls per hour, concurrent runs, model spend) shown as meters and flagged from 80%; database tier and registry entry (PLT-005); identity setup status (yes or no); tenant super administrator (name and email only); recent platform audit events for the tenant; and the actions of PLT-013 to PLT-019. | NEW; ARC-009, ARC-023 |
| PLT-012 | **Disabled actions explain themselves.** Every action the person's platform role or the tenant's state does not allow is shown disabled, with the reason in a message on press and printed beside the action. The reason names the role needed and the person's own role. The same rule is enforced again when the action runs. | NEW; PRN-009 |
| PLT-013 | **Create tenant.** A platform administrator or above creates a tenant with name, short name (slug, unique, 3 to 30 characters), region, plan, database tier and the email of the first tenant super administrator. Dedicated and own-cloud tiers need the Enterprise plan. The result is a provisioning checklist (PLT-014). | NEW; ROL-010 |
| PLT-014 | **Provisioning steps.** In order: (1) registry entry, (2) database partition (pooled: row-level-security policy and analytics partition; dedicated: database created; own cloud: collector registered), (3) encryption keys (only a reference is stored), (4) super administrator invited (stays "waiting" until accepted; can be resent), (5) defaults seeded (viewer-by-default, the eight named roles, four service tiers, notification rules, empty catalogue). Each step shows done, running, waiting or queued. A failed step stops the run and says which step. | NEW; ARC-016, ARC-019 |
| PLT-015 | **Change plan or quotas.** Platform administrator or above, with a required reason. A new plan changes default limits at once; one limit may be set by hand. A limit cannot go below current use, and a plan cannot be chosen if current use is above its limits unless that limit is set by hand. A tenant on a dedicated or own-cloud tier must stay Enterprise. Tenant administrators are notified. Audited. | NEW; ARC-009, DEC-15 |
| PLT-016 | **Suspend and resume.** Platform administrator or above, with a required reason and an acknowledgement. The dialog says what suspension **does** (refuses every sign-in with a plain message; pauses scheduled collection, agent runs and notifications; approvals waiting in the tenant keep their expiry time) and **does not do** (delete or change data, remove people, roles or keys, stop backups). Resume restarts collection from the last good watermark with no gap and no duplicate (JOB-025). Both are audited. | NEW |
| PLT-017 | **Move to a dedicated database.** Platform super administrator only; the tenant must be pooled, Enterprise and active or on trial. Plan: (1) copy the tenant partition, (2) verify counts and checksums and that approvals, ledgers and the audit hash are unchanged, (3) switch the registry entry (writes pause briefly), (4) keep the old copy until the super administrator confirms; only then is it removed. The move can be cancelled before the switch. Each step is audited. Same exported-and-imported move as ARC-018. | NEW; ARC-018, ARC-027 |
| PLT-018 | **Offboarding: export and delete.** Platform super administrator starts it; a **different platform administrator** confirms it (two-person rule); the person who started it cannot confirm. A reason is required. **Export** prepares every record, file and audit entry and sends a time-limited link to the tenant super administrator; operators never download the data. **Delete** needs the tenant to be suspended first and the tenant id typed to confirm. | NEW; ARC-022 |
| PLT-019 | **Crypto-erase wording (DEC-13).** The delete dialog states that the tenant's encryption key is destroyed, everything stored becomes unreadable in every store at once, backups are removed on the retention schedule (SEC-004), a deletion record and the audit hash stay in the platform audit so integrity can still be shown, and it cannot be undone. | NEW; DEC-13, ARC-020 |
| PLT-020 | **Platform health.** Service health (API, scheduler, collectors, model gateway, event bus, sign-in, notification delivery, control-plane database); queue lag per queue against its target; connector run failures by tenant (counts and most common reason, never records); a noisy-neighbour table of tenants at or above 80% of any quota with what happens next; database status per tier (load, replication lag, last backup, last restore test). The heading states how many services need attention and how many tenants are over 80%. | NEW; ARC-009, ARC-021 |
| PLT-021 | **Support access request.** Any platform role may request time-boxed access to one tenant, with a required reason, a scope chosen from a short list (run status and error messages only; tenant settings and connector configuration with secrets hidden; named records the tenant super administrator points to) and a duration of 30 minutes, 1, 2 or 4 hours. The request is pending. | NEW; ARC-010 |
| PLT-022 | **Support access approval.** Only the **tenant's own super administrator** approves or declines, in the tenant app. No operator, including the platform super administrator, can approve: the console has no Approve control, and `platform.support.approve` always returns a reason. The pending row names who must approve. The tenant super administrator decides on the tenant app screen **Support access** (UX-065), which shows the same requests the console lists. An unanswered request closes after 24 hours. | NEW; ARC-010 |
| PLT-023 | **Grant limits and expiry.** A grant lasts at most 4 hours, closes by itself at the end with a "Support access expired" audit entry, cannot be renewed without a new approval, and may be ended early by the tenant, by its holder, or by a platform administrator. The console shows the time left. What a grant opens is a separate, scoped support session, never the console (PLT-006). | NEW |
| PLT-024 | **Platform audit.** Append-only list of operator actions: time, who, platform role, action, tenant, note, correlation id. Tenant decisions on support access and system events appear too. Entries cannot be edited or deleted in the console. Filter by kind, search every column, CSV export. | NEW; SEC-006 |
| PLT-025 | **Every operator action is audited**: sign-in and sign-out, create, plan or quota change, suspend, resume, move steps, offboarding request, confirmation and cancellation, support request, withdrawal, decision, end and expiry, invitations resent, exports. Console exports and actions write to the platform audit and never to a tenant's audit trail. | NEW; SEC-006 |
| PLT-026 | **Operators and roles screen.** Shows the three roles with how many people hold each, who the operators are, what operators can and cannot see (PLT-005, PLT-006), the separate sign-in realm and a matrix of platform actions by platform role built from the same rules the buttons use. | NEW |
| PLT-027 | **Console search.** The command palette in the console finds console pages, tenant names and console actions only; it never returns assets, people or stale records. | NEW |
| PLT-028 | **Quotas are platform entitlements.** Limits are held with the plan in the platform database (ARC-023); usage counts shown to operators are metering facts, not tenant records. | NEW; ARC-023 |
| PLT-029 | **Plain language and labelling.** Answer-first headings, SAMPLE labelling on every console screen, the "Operator console" badge and an orange edge on the top bar so the two audiences cannot be confused, light and dark themes, keyboard operation, no horizontal page scroll at 390 px. | NEW; UX principles |
| PLT-030 | **Separation of duties at platform level.** No operator can approve their own request (support access, offboarding), and no single operator can both start and confirm an offboarding or open a tenant's data alone. | NEW; GOV-003 |

## 6H. Commercial: plans, hosting choice, signups, subscriptions, onboarding, support and content (COM-001 to COM-040, DEC-41, DEC-42)

Six screens in the Operator console group "Commercial", built in the prototype on invented sample data. Nothing here takes a payment, connects to a billing provider, a help desk or a website, or holds a real customer, price or quote. Every price, plan limit, customer name, invoice and ticket in the prototype is a placeholder for the product owner to set. Depends on PLT-001 to PLT-030, ARC-006, ARC-007, ARC-009, ARC-010, ARC-012, ARC-013, ARC-018, ARC-020, ARC-022, ARC-023 and PRN-011.

### 6H.0 Shared responsibility (DEC-42)

Who looks after what, per hosting choice. This is shown to the customer before they choose, in the quote and in the operator's price calculator.

| Task | Pooled | Dedicated database | Customer-hosted (BYOC) |
|---|---|---|---|
| Control plane: sign-in, tenant settings, roles, schedules, plan and quotas, platform audit | OmniOps | OmniOps | OmniOps |
| Data plane: the database and storage holding assets, evidence, approvals and audit | OmniOps | OmniOps (a database of the tenant's own) | Customer |
| Backups and restore tests of the tenant's data | OmniOps | OmniOps, per database | Customer |
| Watching the health of the tenant's data | OmniOps | OmniOps | Customer. OmniOps does not monitor it. |
| Encryption keys for stored data | OmniOps, one key per tenant | OmniOps, one key per tenant | Customer (customer-managed keys, SEC-002) |
| Licence and version heartbeat | Not needed | Not needed | OmniOps receives it: licence status and version only |
| Security advisories and upgrade packages | OmniOps applies them | OmniOps applies them | OmniOps publishes; the customer applies within the supported version window (ARC-012) |
| Collector health (heartbeat, version, queue depth) | Not applicable | Not applicable | OmniOps sees it only with the customer's consent; consent can be withdrawn |
| Access to the tenant's data for support | Time-boxed, tenant-approved, audited (ARC-010) | Same | OmniOps cannot reach it; the customer shares only what it chooses |
| At the end: export and erase | OmniOps exports; crypto-erase, two people confirm | Same | The customer keeps or deletes its own data; OmniOps removes the licence and control-plane records, two people confirm |

### 6H.1 Plans, hosting choice and pricing

| ID | Requirement | Source |
|---|---|---|
| COM-001 | **Plan catalogue.** The platform holds a catalogue of subscription plans (prototype sample: Starter, Business, Enterprise, aligned with the plans in the Operator console). Each plan states its entitlements: assets, agent runs per month, model spend per month (aligned with the quota of ARC-023), connectors, SSO and SCIM, support level, first-reply targets and the hosting choices it offers. Entitlements are data in the platform database (ARC-013), not code. | NEW; ARC-023 |
| COM-002 | **Sales model per plan.** Each plan is **self-serve** (starts on the site, no sales call), **self-serve then sales-assisted** (above a seat count or for any hosting change), or **sales-led** (always through a quote and contract). | NEW |
| COM-003 | **Hosting choice and price.** A price is built from the plan, the hosting choice, assets and seats. The hosting choice adds a fee or a reduction by its own rule (DEC-41). A combination a plan does not offer shows no price and says which choices it does offer. | NEW; DEC-41 |
| COM-004 | **Who looks after the data is next to every price.** The calculator, the hosting table and every quote show the shared-responsibility column for the chosen hosting choice (section B). A quote for Customer-hosted states in plain words that OmniOps does not monitor the customer's data. | NEW; DEC-42 |
| COM-005 | **Discount rule.** A discount up to the threshold (prototype: 10%) needs no approval. Above the threshold, up to a cap (prototype: 30%), it needs approval from a **second platform administrator**, never the person who asked. Above the cap it is refused. Approval is rechecked when pressed and is audited with both names. The threshold and cap are product-owner settings. | NEW; ROL-style separation of duties |
| COM-006 | **Quote builder.** A platform administrator builds a quote (prospect, plan, hosting choice, assets, seats, term, discount). A quote that needs approval waits, and cannot be downloaded until approved. The download is a web page and a CSV, both labelled **SAMPLE QUOTE, not an offer** while prices are placeholders, and both include the shared-responsibility rows for the chosen hosting choice. | NEW |
| COM-007 | **Tax, currency and contract terms are not set.** Quotes and invoices state that tax, currency and payment terms are not set. No quote is a contract (see open questions). | NEW |

### 6H.2 Signups and requests

| ID | Requirement | Source |
|---|---|---|
| COM-008 | **One queue.** Trial signups, demo requests, plan or hosting change requests from existing tenants, tenant requests (for example from a partner) and, when present, service requests and build requests from tenants' Licence screens (shared list `D.serviceRequests` in the prototype, read defensively) appear in one queue with who, request type, interest, source, owner, age and state. | NEW |
| COM-009 | **States and actions.** Leads: new, qualified, trial, converted, declined. Qualify records the owner, plan and hosting choice. Start trial runs 14 days on the Pooled choice with no customer data. Convert to tenant opens the console's Create tenant dialog filled from the request, and the request turns Converted when the tenant exists; it also starts an onboarding checklist. Decline needs a reason and the reason stays visible. A tenant request cannot be converted before it is qualified. | NEW; PLT-013 |
| COM-010 | **Change requests.** A plan or hosting change from an existing tenant is qualified, then applied to the subscription. A hosting change is scheduled with the customer through the tenant move (PLT-017, ARC-018) and the customer must have read the shared-responsibility table. Quotas are changed on Tenant detail (PLT-015), not here. | NEW |
| COM-011 | **Service and build requests.** A *service request* (renewal, paid in-house proof of concept, plan change) is qualified, declined, or converted to a quote. A *build request* (OmniOps-built in-house solution) is a sales lead: qualify, prepare proposal, won, lost. Status is updated in place on the shared item. Services are counted on their own line and are **never** subscription revenue and never part of MRR. Indicative ranges are shown as given and are never summed. | NEW |
| COM-012 | **Funnel from real numbers.** The funnel (signups, demos and tenant requests; qualified or further; trial or further; converted) is computed from the queue's own records, never typed in. Change requests and service requests are not leads and are left out. Declined and not-yet-looked-at counts are shown. | NEW |

### 6H.3 Subscriptions and billing

| ID | Requirement | Source |
|---|---|---|
| COM-013 | **Subscriptions.** One per tenant: plan, hosting choice, seats, assets billed, term, renewal date, discount, status (active, trial, ending, cancelled). Subscriptions follow the tenants list: a tenant without a subscription gets one (trial or active) from its plan and database tier. | NEW; PLT-010 |
| COM-014 | **Computed tiles.** MRR is the sum of the monthly price of active and ending subscriptions (trials count zero); ARR is MRR times 12; renewals in the next 90 days with their monthly value; subscriptions over their entitlement; overdue invoices. All computed from the records. | NEW |
| COM-015 | **Usage against entitlement.** Assets in use against assets billed, agent runs and model spend against the plan's included amounts, with an over flag. **For Customer-hosted tenants usage is not measured by OmniOps** and is shown as not measured, by design (DEC-42); billing uses declared seats and assets. | NEW; DEC-42 |
| COM-016 | **Invoices are placeholders.** Invoice id, tenant, month, amount from the price, issued, due, status paid, due or overdue. The screen states that the billing provider connection is **planned and not built**. There is **no payment processing and no card or bank field anywhere** in the product's operator screens. | NEW; PRN-011 |
| COM-017 | **Commercial facts only.** The subscription detail never shows a tenant's assets, evidence, approvals or people (ARC-010, PLT-006). | NEW |

### 6H.4 Onboarding and offboarding

| ID | Requirement | Source |
|---|---|---|
| COM-018 | **Checklists from templates.** One checklist per customer per kind. Onboarding: contract signed, tenant created, hosting choice made, SSO and SCIM set up (status only), first source connected, first approval flow tried, administrators trained, go-live. Offboarding: notice, export offered, retention period agreed, final export delivered, access removed, data erased or handed over, confirmation sent, closed. | NEW |
| COM-019 | **Owner, due date, status and progress.** Every step has an owner (an operator or the customer), a due date, a status (to do, in progress, done, blocked), a note and a progress meter. Late steps say how many days late. | NEW |
| COM-020 | **Status only.** Operators record that SSO or a source is set up. They never see the tenant's identity settings, sources or data (ARC-010). | NEW; PLT-006 |
| COM-021 | **Erase needs two people.** The erase step (crypto-erase for Pooled and Dedicated, ARC-020; removal of licence and control-plane records for Customer-hosted, whose data stays with the customer) is complete only when two **different** platform administrators confirm it. It cannot be started before the final export is delivered and access is removed. The audit and the platform deletion record keep the hash (ARC-022). The tenant deletion itself uses the two-person offboarding on Tenant detail (PLT-018); the checklist records the commitments around it. | NEW; ARC-022, PLT-018 |
| COM-022 | **Closing.** A checklist cannot be closed while any other step is not done. A second open checklist of the same kind for the same customer is refused. | NEW |

### 6H.5 Support

| ID | Requirement | Source |
|---|---|---|
| COM-023 | **Ticket queue.** Tickets have tenant, subject, priority (urgent, high, normal, low), status (new, working, waiting on customer, resolved), owner and a first-reply clock. | NEW |
| COM-024 | **Plan-based first-reply clock.** The target depends on the customer's plan and the priority (prototype sample: Starter 8, 24, 48, 72 hours; Business 4, 8, 24, 48; Enterprise 1, 4, 8, 24). The clock reads on track, due soon (last quarter of the time) or breached by a duration, and ends when a first reply is recorded (met or late). Targets are response targets, **not an uptime or availability figure**. A ticket cannot be resolved without a first reply. | NEW |
| COM-025 | **Data access goes through Support access.** When a ticket needs the customer's data, Request support access opens the console's Support access request filled from the ticket (PLT-021). Nothing opens until the tenant's super administrator approves (ARC-010). For a Customer-hosted tenant the button is disabled with the reason: OmniOps cannot reach that data. | NEW; ARC-010 |
| COM-026 | **No invented satisfaction.** No score is shown until a survey is connected, and the screen says so. | NEW; PRN-011 |

### 6H.6 Marketing content and PRN-011 claim rules

| ID | Requirement | Source |
|---|---|---|
| COM-027 | **Content blocks are drafts until approved.** The public site's words are managed as blocks (positioning, feature list, pricing page copy, FAQ, security page, case-study slots). A block moves draft, in review, published. The author is a platform administrator; publishing needs a **different** platform administrator. Saving a published block returns it to draft. The public site itself is not built here. | NEW |
| COM-028 | **Versions and preview.** Every save is a version with who and when; a version can be restored into the draft; the published version is marked. The editor shows a preview labelled "Preview only, not the public site". | NEW |
| COM-029 | **Case-study slots are empty.** Each slot is a placeholder reading "needs a real customer and their written approval". Nothing is written into a slot until a real customer has approved the text in writing and the approval is recorded. | NEW; PRN-011 |
| COM-030 | **Placeholder markers block review and publishing.** A block containing `[[ ]]`, `{{ }}`, TODO, TBD, FIXME, lorem ipsum, XXX, "placeholder" or "needs a real customer" cannot be sent for review or published. The button is disabled and says why. | NEW |
| COM-031 | **Claim checker.** The editor flags and blocks text that reads as proof OmniOps cannot show: certified, certification, compliant; a percentage that reads as uptime, availability or a benchmark (for example 99.9%); uptime; "trusted by", "customers include", "used by"; quotes from people; "x faster"; superlatives; "guaranteed"; savings figures; and any named standard (SOC 2, ISO 27001, HIPAA, PCI DSS, FedRAMP, GDPR) in a sentence that does not also say it is planned or not achieved. The checker finds words, not truth, so a human still confirms the text. | NEW; PRN-011 |
| COM-032 | **SOC 2 is planned, not achieved.** No block may say OmniOps is certified, compliant or attested. The only permitted statement is that a report is planned and has not been done, until an independent auditor has issued one. | NEW; PRN-011 |
| COM-033 | **Publishing confirmation.** The approver ticks that every statement is true of the running product today and that the block contains no invented customer, quote, logo, certification, benchmark or uptime figure. Text is rechecked at the moment of publishing. | NEW |

### 6H.7 Access, audit and presentation

| ID | Requirement | Source |
|---|---|---|
| COM-034 | **Platform roles only.** The six Commercial screens are in the Operator console and open only to platform roles. A tenant user sees "This page is not available to your role" and no commercial data; tenant search never lists the pages. Operators never see tenant data (PLT-006). | NEW; PLT-007 |
| COM-035 | **Who can do what.** Platform support: view everything commercial, work support tickets. Platform administrator and platform super administrator: build quotes, qualify, convert and decline, edit checklists, confirm erase, edit and approve content, approve a discount as the second person. See Appendix F rows. | NEW |
| COM-036 | **Audit.** Every commercial action (quote saved, discount approved or refused, request qualified, converted or declined, checklist step changed, erase confirmed, ticket updated, content saved, sent for review or published) is written to platform audit with the actor, never to a tenant's audit trail (SEC-006). | NEW; SEC-006 |
| COM-037 | **Disabled actions say why.** Every unavailable action is disabled and its reason is shown on press (the role needed, the second person needed, the step to finish first). | NEW; PLT-012 |
| COM-038 | **Sample labelling.** Every screen says SAMPLE and states what is invented. Quotes and invoices carry the label. | NEW; PRN-011 |
| COM-039 | **CSV export.** Each table can be exported as CSV, as filtered, with formula-injection protection. | NEW |
| COM-040 | **Honest limits.** No payment processing, no billing provider, no tax engine, no help desk, no public website, no e-signature. These are planned or open (section F). | NEW |

### 6H.8 Open questions (not decided; listed honestly)

1. **Billing provider.** Which provider, and how subscriptions, usage and invoices sync, is open. Until decided, invoices are placeholders and nothing takes payment.
2. **Tax and currency.** Sales tax or VAT handling, currencies, rounding and price books per region are open.
3. **Contracts.** Standard terms, data processing terms, the exact wording of the shared-responsibility table in a contract, liability, e-signature and where signed contracts are kept are open. The prototype records only that a contract is signed.
4. **Real prices and limits.** All numbers, the discount threshold and cap, the trial length and the per-plan hosting choices are placeholders for the product owner.
5. **BYOC pricing basis.** Whether a Customer-hosted tenant is billed on declared seats and assets, on licence heartbeat counts, or by attestation, given that OmniOps does not monitor customer data (DEC-42), is open.
6. **BYOC offboarding and tenant deletion.** How the checklist's erase step and the tenant deletion on Tenant detail (PLT-018) are tied together is open; today both exist and an operator records both.
7. **Support SLA.** Business hours versus wall-clock, time zones, breach consequences and credits are open. First-reply targets are not an uptime commitment.
8. **Help desk.** Where tickets really come from, and how satisfaction is measured, is open. No score is shown until it is decided.
9. **Consent to share collector health.** How a BYOC customer gives and withdraws consent (ARC-012) and what the operator sees when consent is withdrawn is open.
10. **Public site.** The site, its hosting and the review of its real content are out of scope here.

## 6I. Licences and Renew or replace (LIC-001 to LIC-024, DEC-43, builds FUT-009)

Built in the prototype on sample data (two tenant screens in the Governance group). Interface with the operator console: the shared list of requests (LIC-021) is read by the Signups and requests queue (COM-008, COM-011).

**What it is.** Two tenant screens in the Governance group. **Licences** is a register of what the organisation pays for, with expiry flags, a link to the renewal page, and suggestions. **Renew or replace** is a general decision advisor that compares options side by side over 1 and 3 years. Both are advisory only (SCP-001): OmniOps never renews, cancels, buys, builds or moves anything by itself. Every figure is a sample record, a typed-in figure, or an illustrative default from a visible rate card (PRN-011).

| ID | Requirement | Source |
|---|---|---|
| LIC-001 | **Licence inventory.** Each licence holds: name, category, vendor type (third-party product, open-core with paid support, or OmniOps), kind (subscription, perpetual with yearly support, or usage based), cost a year, term in months, renewal date, auto-renews flag, notice period in days, units bought and used, peak use and days of history, owner, status (active or not renewing), renewal link, history. The register table shows these columns, is searchable, sortable and filterable, and exports as CSV (UX-059). Entries in the prototype are generic and name no real supplier. | NEW, FUT-009 |
| LIC-002 | **Answer first.** The page opens with "N licences expire in the next 90 days, X a year renews", counting active licences whose renewal date is today to 90 days away. With none it says "No licences expire in the next 90 days". Tiles show due within 30, 60 and 90 days (cumulative), overdue (expired plus past cancel-by), the yearly value renewing in 90 days, and the cost of unused seats. | NEW |
| LIC-003 | **Expiry flags and thresholds.** In order of priority: **Expired** (renewal date passed and no one acted); **Past cancel-by date** (auto-renews and the cancel-by date has passed); **Due within 30 days**; **Due within 60 days**; **Due within 90 days**; otherwise "Not due in 90 days". A licence marked not renewing shows "Ends in N days" and raises no warning. Every flag has an icon and words, never colour alone. | NEW |
| LIC-004 | **Notice period and cancel-by.** Cancel-by date = renewal date minus notice period in days, computed, shown in the table and the drawer. | NEW |
| LIC-005 | **Renewal redirect.** "Open renewal page" is a plain link to the stored renewal address with `target="_blank"` and `rel="noopener noreferrer"`. It is offered only when the address starts with `https://`. Otherwise the button is disabled and says why (none stored, or not https). Opening it is written to the licence history. OmniOps sends nothing to the address. Setting the address needs the owner, L4 or above, or a tenant administrator, and refuses anything that is not https. | NEW, SCP-001 |
| LIC-006 | **Usage against entitlement.** The drawer shows units used of bought, peak, the change over 90 days, and the yearly cost of unused units. The unused-seats tile is the sum over active licences of cost a year times (bought minus used) divided by bought. | NEW |
| LIC-007 | **Drawer actions and permissions.** Open renewal page; **Assign owner** (the `program.delegate` rule: L4 or above, or a tenant administrator); **Mark renewed** (new term start, term in months, new cost a year; the new renewal date is start plus term; the price change against the old cost is recorded; open suggestions for the licence close; audited); **Mark as not renewing** (reason required; says it does not cancel anything with the supplier; audited); **Add to cost program** (creates an initiative of kind "other", status proposed, with an estimated target; needs `program.delegate`; once only). Marking renewed or not renewing needs the owner or `program.delegate`. A disabled action says why. | NEW, PRG-001 |
| LIC-008 | **The OmniOps subscription row.** The register includes the OmniOps subscription itself: plan, hosting choice, renewal date, users used of bought. Its renewal action opens an in-app **Request renewal or change** dialog, not an outside page. The dialog (change wanted, details, contact) writes a request of kind `renewal` to `D.serviceRequests` and an audit entry, and the requester sees its status. OmniOps does not offer to replace or rebuild itself for this row. | NEW |
| LIC-009 | **Suggestions are cost recommendations of kind `licence`.** They use the cost recommendation record of CMT-008 (id, kind, title, scope, why, evidence, assumptions, confidence, estimate, owner, status, expiry, log) and appear in the licence drawer, on Licences, and in the existing cost recommendations queue. Statuses and the accept (L3 or above), defer (later date), reject (reason), hand-out (`program.delegate`) rules are those of CMT-007 and CMT-008. A suggestion expires after 45 days or when the licence is renewed or marked not renewing. Suggestions are made only within 180 days of the renewal date. The AI engineering review is not touched. | NEW, CMT-008 |
| LIC-010 | **Kinds of suggestion.** *Renew as is* (nothing else applies); *right-size* (use under 80% of bought: renew the peak plus 10%); *consolidate* (two or more active licences in one category: flagged by category only, with an estimate of up to the cheaper tool's cost); *renegotiate* (the last renewal raised the price by 8% or more, or a usage-based licence fell 15% or more in 90 days: the estimate uses only the sample entry's own price rise or fall, and the text says "compare quotes"); *replace* (price or use has moved: no saving until a quote is entered); *build in-house* (only where the sample marks the capability as buildable and the default comparison shows building cheaper over 3 years). No market benchmark, average or percentage from outside the record is used (PRN-011). | NEW |
| LIC-011 | **Estimates are labelled and kept apart.** Every suggestion shows an ESTIMATE label, its assumptions, a confidence and its expiry. A suggestion estimate is never added to realized savings, to potential savings from stale assets, or to the cost program target (PRN-013). The initiative target made from one is an estimate until an L5 other than the owner confirms a billing reduction (PRG-004). | PRN-013 |
| LIC-012 | **Renew or replace is a decision advisor, not only for licences.** A picker offers four decision types: **Renew a licence** (pick a licence from the register), **Switch cloud provider** (stay or migrate), **Buy vs build AI** (external product or build), and **Replace a tool** (any tool, not on the register). All use one comparison engine. Cloud and AI decisions are not tied to a licence row. | NEW |
| LIC-013 | **The comparison.** Options sit side by side. Licence and tool: Renew (as is or right-sized), Replace with another product (your quote), Build in-house yourself, Build with OmniOps. Cloud: Stay, Migrate yourself, Migrate with OmniOps. AI: Use an external product, Build in-house yourself, Build with OmniOps. For each: one-off cost (with its lines), yearly run cost, total over 1 and 3 years, effort in person-weeks, time to value, break-even month against the first option, the run cost that would match it over 3 years, risks, and ratings of better, same or worse for control, data ownership, customisation, lock-in, security and compliance effort and maintenance burden (cloud: lock-in, data residency and compliance effort, downtime risk, team skills, control, maintenance burden). Ratings start as illustrative judgements and are editable. | NEW |
| LIC-014 | **Maths.** Totals over a horizon are one-off cost plus the current option's run cost until the switch is finished plus the new run cost afterwards, so double running is counted. Effort is valued at the editable day rate of the organisation's own staff. Break-even is the first month, up to 120, in which the cumulative cost of the option is below the first option, or "not within 10 years". The page also shows the run cost and the first option's run cost at which the answer would flip. | NEW |
| LIC-015 | **Honesty rules.** The page opens with an answer that says which option is cheapest over 3 years **including when keeping or renewing is cheapest**, and says "illustrative figures, not yours yet" until a figure is changed. Every input is editable and says whether it is an illustrative default or the person's figure. Replacement quotes and cloud or AI run costs default to the current cost (no saving assumed). No market price, provider price, benchmark, savings percentage or customer claim is shown (PRN-011). Invalid numbers show an error and count as zero. | PRN-011 |
| LIC-016 | **Disclosure.** A visible notice on the page, in the dialogs and in every proposal says OmniOps offers the proof-of-concept and build services and benefits from them, that independent quotes should be compared, and that the services are paid and agreed in writing by sales before any work. | NEW |
| LIC-017 | **What would change your decision.** A computed list per alternative: the run cost it would need, the current cost at which it would win, the effort at which the answer flips, plus fixed items (a written quote or proof-of-concept result, the cancel-by date, non-cost factors, independent quotes). | NEW |
| LIC-018 | **Rate card and effort bands.** A visible, editable rate card holds the OmniOps SME day rate, a review and management uplift, the organisation's own day rate, and three effort bands (small, medium, large) with day ranges for proof of concept, build and handover, own-team person-weeks, upkeep and months to use. Values are SAMPLE and labelled as not market prices; in the product OmniOps sales owns them (DEC-43). | NEW |
| LIC-019 | **Paid proof of concept request.** A dialog from Renew or replace asks for what it replaces, must-have capabilities, constraints, effort band, target date (after today) and contact, and an acknowledgement. It shows an indicative range = band day range times SME day rate times (1 plus uplift), the assumptions, "indicative, not a quote", and that it is a paid service agreed in writing by sales before any work. It writes a request of kind `poc` to `D.serviceRequests` (tenant, decisionType, licence or decision id, scope, indicative range, status `new`, paid-service flag) and an audit entry. Nothing is sent outside the product. | NEW |
| LIC-020 | **Ask OmniOps to build it.** A second dialog, for every decision type, shows an indicative proposal: three phases (proof of concept, build, handover) each with a day range and cost range from the rate card, the total range, the run cost after handover (hosting, own upkeep, optional support plan), what you would gain (own the code and data, customise, use OmniOps data, no seat licences, optional support plan), what is **not** included (third-party fees, cloud and hosting bills, own staff time, migration, training and support unless scoped, taxes) and the same honesty and disclosure rules. It writes a request of kind `build` (decisionType, licence or decision id, band, phases, indicative range, run cost after handover, `salesLead:true`, status `new`) to `D.serviceRequests`. | NEW |
| LIC-021 | **Shared requests list and the operator console.** `D.serviceRequests` is the only list shared with the operator console and the commercial screens. Each record has: `id` (SRQ-nnn), `kind` (renewal, poc, build), `tenant` {id, name}, `status` (new, review, quoted, agreed, in-progress, done, declined, withdrawn), `requestedBy`, `createdAt`, `subject`, `decisionType`, `licenceId`, `decisionId`, `scope`, `indicative` {low, high, currency, statement}, `history`. The Signups and requests queue lists every record; poc and build records show as sales leads. Operators change the status; the tenant sees it on Licences and on Renew or replace under "Your requests to OmniOps". | NEW, PLT-001 |
| LIC-022 | **Saved decisions.** A comparison can be saved with an owner, a status (draft, under review, decided) and the option chosen. A decided status needs a chosen option. A saved decision can be reopened with its figures and ratings. Saving changes nothing outside the product. | NEW |
| LIC-023 | **Raise a decision as a cost recommendation.** From a comparison where an alternative costs less over 3 years than the first option, a person at L3 or above can raise a cost recommendation (kind `licence` when tied to a licence, kind `decision` otherwise) with the 3-year difference divided by 36 as a monthly estimate, medium confidence only if the person changed a figure and otherwise low. It is disabled, with the reason, when keeping the first option is cheapest, when the person is below L3, or when one is already open. | NEW, CMT-008 |
| LIC-024 | **No external effects.** Nothing on these screens sends email, calls a supplier, buys, cancels, builds or changes a resource. Dialogs say so. Every write is audited with actor, target and note. | SCP-001 |

---

## 6J. Integrated application: sign-in, hosting and live routes (APP-001 to APP-022)

The prototype stays as the offline sample preview. The product is a signed-in web app (`apps/web`) served by the API on the tenant's own data. Nothing here changes a rule owned elsewhere: every route calls the domain function that owns its rule (ROL-008).

| ID | Requirement | Src |
|---|---|---|
| APP-001 | **Password sign-in.** `POST /v1/auth/login` takes email, password and realm (tenant or platform), checks the scrypt hash (SEC-009) and sets the session and CSRF cookies (SEC-010, SEC-014). The response carries the CSRF token and the person (APP-003). A wrong email, password or realm gives one plain message (SEC-012). Sign-in, failed sign-in and sign-out are audited in the person's tenant (the platform audit for operators, PLT-008). | NEW |
| APP-002 | **Sign-out and sessions.** `POST /v1/auth/logout` revokes the session and clears the cookies. `GET /v1/auth/sessions` lists the person's own active sessions and `DELETE /v1/auth/sessions/:id` revokes one (SEC-011). The development header login, OIDC and SCIM keep working unchanged. | NEW |
| APP-003 | **Who am I.** `GET /v1/me` returns id, name, email, realm, tenant (id, name, whether it holds sample data), level, roles including implied ones, a permissions summary (booleans per action for hiding controls; the server decides again on every request, ROL-008) and the CSRF token. | NEW |
| APP-004 | **Hosting.** The API serves the built web app (`apps/web/dist`) at `/` and any path outside `/v1`, `/scim` and `/prototype`, as a single-page app, with `no-cache` for the page, immutable caching for content-hashed files, ETag and 304. API paths stay under `/v1` and `/scim/v2`. | NEW |
| APP-005 | **Security headers.** The web page is sent with a strict Content-Security-Policy: scripts and styles only from this site's own files (no inline script or style), `connect-src 'self'`, no framing, no base tag; also `nosniff`, no referrer and, over https, HSTS. JSON answers are `no-store`. | NEW |
| APP-006 | **Offline prototype.** `GET /prototype/` serves the existing single-file prototype unchanged. It makes no API calls (`connect-src 'none'`); its inline script is allowed by hash, and Google Fonts, which it already uses, is the only outside address. | NEW |
| APP-007 | **Build.** The container build runs both front-end builds (the prototype's and the web app's) before the API starts; a missing web build is reported plainly by the page route (503) and never stops the API. | NEW |
| APP-008 | **Operator routes.** `/v1/platform/*` answers only platform sessions (SEC-013). Any platform role lists tenants; creating a tenant needs platform administrator or super administrator (PLT-013). | NEW |
| APP-009 | **Test accounts.** When seeding is on (SEC-015), the sample tenant "Acme Demo" gets one account per role and level: viewer L1, L3, L4, two L5, tenant administrator, tenant super administrator, agent administrator, auditor; and the platform realm gets a super administrator, an administrator and a support account. Passwords are random and strong, shown once in `docs/test-accounts.md` (with the banner "Test accounts only; never enable in production") and kept only as hashes. | NEW |
| APP-010 | **Seeding is idempotent; rotation.** Starting again changes no existing account, grant or sample record. `node tools/test-accounts.ts` regenerates every test password, rewrites the document and the hashes, and ends the old sessions. | NEW |
| APP-011 | **First platform administrator.** With `OMNIOPS_BOOTSTRAP_ADMIN_EMAIL` and `OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD` set (from a secret store, never printed) and no platform super administrator yet, startup creates one (PLT-004). | NEW |
| APP-012 | **Create tenant and invite.** `POST /v1/platform/tenants` registers a pooled tenant with no sample data and returns a single-use, seven-day invitation token for its first super administrator, who accepts it with `POST /v1/auth/accept-invitation` by choosing a name and a password. The token is stored only as a hash. | NEW |
| APP-013 | **Sample data on the server.** When seeding is on, Acme Demo loads the prototype's facts as its own records (18 systems, 9 initiatives, 10 teams with three sources, 31 people, 4 commitments and 3 cost recommendations), flagged `sample: true`, and every list answer says so so a screen can show "SAMPLE DATA". A tenant created in production has none (PRN-013 applies: estimates stay estimates). | NEW; SMP-001 |
| APP-014 | **Loading sample data twice changes nothing.** A marker record makes the load a no-op the second time; removing the sample leaves the tenant's other records alone. | NEW |
| APP-015 | **Systems and tiers.** `GET /v1/systems`, `/v1/systems/:id` and `/v1/tiers/standard` return systems with their tier, the evaluated checks and verdict from the domain's tier rules, the roll-up per tier and runbook coverage (TIR-001 to TIR-010). | NEW |
| APP-016 | **Initiatives.** `GET/POST /v1/initiatives`, `POST /v1/initiatives/:id/delegate|advance|verify` and `GET /v1/program/rollup` run the program rules (PRG-001 to PRG-008): handing out needs program.delegate, advancing needs the owner or program.delegate, verifying needs program.confirm and never the owner (FIN-003). | NEW |
| APP-017 | **Teams and people.** `GET /v1/teams` returns teams with systems, cost, confirmation status and the data-health findings; `POST /v1/teams` edits or merges (team.edit) and `POST /v1/teams/:id/confirm` confirms or corrects (team.confirm); `GET /v1/people` returns work facts only (TEAM-001 to TEAM-016, PPL-002). | NEW |
| APP-018 | **Ownership.** `GET /v1/ownership` returns owner status per system, coverage, unowned spend, orphaned critical systems and tag coverage; `POST /v1/ownership/:systemId/confirm|assign` records a confirmation or a new owner (OWN-001 to OWN-012). | NEW |
| APP-019 | **Commitments and cost recommendations.** `GET /v1/commitments`, `GET/POST /v1/cost-recommendations` and `POST /v1/cost-recommendations/:id/accept|defer|reject|create-initiative` apply the domain's sizing and decision rules; everything is advice, nothing is bought (CMT-001 to CMT-014, SCP-001). | NEW |
| APP-020 | **Trends.** `GET /v1/trends` computes monthly series from the tenant's own records (verified saving, initiatives started, changes in the audit trail); with no history it returns an empty list and says so (TRD-001 to TRD-010, PRN-002). | NEW |
| APP-021 | **Audit.** Every change made through these routes writes an audit entry naming the person, the action and the target (SEC-006). | NEW |
| APP-022 | **Tenant isolation.** Every live route reads and writes only through the storage of the signed-in person's own tenant (ARC-017, DBR-004); another tenant's record is simply not found. | NEW |
| APP-023 | **One-step Docker install.** `install.sh` (Linux, macOS) and `install.cmd` / `install.ps1` (Windows) check that Docker is running, create `.env` with random secrets (session secret, first OmniOps administrator with a generated password written only to a git-ignored file and never printed), build and start `docker-compose.yml` (one container, SQLite on a named volume, health check, unprivileged user), wait for the health route and print the address. Options: sample tenant and test accounts for evaluation only (`--demo`, SEC-015), port, administrator email, stop, and reset that deletes data only after typing `delete`. Running again keeps `.env` and data. Documented in `docs/docker-install.md`. | APP-001, SEC-015 |

## 7. AI engineering review and recommendations

| ID | Requirement | Src |
|---|---|---|
| ENG-001 | Reviews cover code, pull requests, dependencies, security findings, API and architecture patterns, database configuration, Kafka settings, Kubernetes manifests, cloud configuration, IaC and policy-as-code, scoped by tenant and repository or environment. | v3 §6 |
| ENG-002 | A recommendation records: category, severity, affected asset or repository, evidence, confidence, impact, rationale, proposed change, test strategy, owner, status, created and updated times, expiry. | v3 §6 |
| ENG-003 | Remediation stages: identify and explain; structured recommendation; human approves PR creation; AI creates a code-only PR with tests and explanation; human review and repository policy approve and merge; separate human deployment approval; existing CI/CD deploys; OmniOps observes post-deployment health. | v3 §6 |
| ENG-004 | PR creation is an external side effect requiring a distinct approval bound to repository, branch, change set, tests and expiry. A material diff change invalidates the approval. The PR is code-only. | v4 §6 |
| ENG-005 | Merge, deployment and rollback follow customer repository, CI/CD and operations policy. OmniOps records status and evidence and MUST NOT impersonate their approvals. | v4 §6 |
| ENG-006 | **Deployment approval gate.** OmniOps MAY record a human deployment approval as a gate bound to the release artifact and evidence. That record never substitutes for customer CI/CD protection rules. Proposed default pending DEC-04. | NEW (v3 and v4 conflicted) |
| ENG-007 | Approval roles for PR creation, merge and deployment map to customer repository and CI/CD protection rules, not to L1–L5 (DEC-03). | v3+v4 §16 |
| ENG-008 | OmniOps may detect regressions and recommend rollback with evidence; it cannot execute it. | v3+v4 |
| ENG-009 | Policy-as-code review may propose an improved version through the same PR gates. It MUST NOT apply or activate live policy. | v3+v4 |
| ENG-010 | Non-code recommendations are advisory with owner, rationale, expected impact and acknowledgement. Execution status is never fabricated. | v3 §6 |
| ENG-011 | Review queues show evidence, confidence, impact, scope, proposed action, agent and version, data freshness, risks, affected services and required approver policy. Users can accept, reject, defer, request more evidence or assign an owner. | v4 §6 |
| ENG-012 | The Health & Incident agent does not claim a fix was applied unless independently verified. | v4 §4 |

---

## 8. Agent ecosystem

| ID | Requirement | Src |
|---|---|---|
| AGT-001 | **Discovery & Inventory:** read-only discovery across connected sources; identifiers, tags, owners, environments, regions, configuration metadata and coverage. | v4 §4 |
| AGT-002 | **Relationship & Topology:** proposes service, dependency, ownership and data-flow relationships with confidence and provenance. | v4 §4 |
| AGT-003 | **Change & Drift:** consumes events or incremental polling; records new, changed, missing or drifted resources as evidence-backed change records. | v4 §4 |
| AGT-004 | **Health & Incident Investigation:** correlates logs, metrics, traces, deploys, incidents and topology into investigation summaries and next steps. | v4 §4 |
| AGT-005 | **FinOps Intelligence:** see FIN-008. | v4 §4 |
| AGT-006 | **AI Engineering Review:** reviews authorized repositories and configuration; proposes changes; PR creation needs human approval. | v4 §4 |
| AGT-007 | **Stale Evidence Assessment:** gathers usage, ownership, dependency, schedule, backup/DR and telemetry-coverage evidence; calculates confidence; recommends candidates only. | v4 §4 |
| AGT-008 | **Security & Policy Review:** reviews findings and policy-as-code in approved read scopes; cannot activate or apply live policy. | v4 §4 |
| AGT-009 | **Reporting & Digest:** compiles digests and reminders using only data the recipient may see. | v4 §4 |
| AGT-010 | The agent catalog shows purpose, version, status, owner, data sources, scopes, permissions, triggers, schedule, last and next run, run health, model and tool dependencies, and current limitations. | v4 §4 |
| AGT-011 | Agent definitions are versioned and reviewed before activation. A change to tools, prompts, model, data scope, output schema, schedule or action permissions creates a new version and an audit event. | v4 §6 |
| AGT-012 | Default access is read-only. An agent cannot expand its own scope or grant permissions. | v4 §2 |

---

## 9. Background jobs, schedules and triggers

| ID | Requirement | Src |
|---|---|---|
| JOB-001 | Support event-driven, scheduled, manual and dependency-triggered runs. Prefer events where a source offers reliable webhooks or streams; polling is source-rate-limited. | v4 §5 |
| JOB-002 | Default cadence (tenant-tunable, not guarantees): see Appendix A. | v4 §5, App. A |
| JOB-003 | Schedules support timezone-aware recurrence, blackout windows, business hours, quiet hours, maintenance windows, per-connector rate limits, concurrency limits, retry and backoff, run timeout, pause and resume, and manual run. Schedule changes are audited. | v4 §5 |
| JOB-004 | Every job has a durable run record: states, times, trigger, actor or service identity, agent version, model and tool versions, scope, checkpoint, input and evidence references, output artifacts, usage and cost, retry history, errors, correlation IDs. | v4 §5 |
| JOB-005 | **Unified run states:** `QUEUED`, `AUTHORIZING`, `RUNNING`, `VALIDATING`, `SUCCEEDED`, `PARTIAL`, `FAILED`, `SKIPPED`, `RETRY_WAIT`, `PAUSED`, `CANCEL_REQUESTED`, `CANCELLED`, `TIMED_OUT`, `DEAD_LETTERED`. (`PARTIAL` and `SKIPPED` were in v4.0 but missing from the LLD.) | NEW (reconciliation) |
| JOB-006 | Runs are idempotent where possible; long jobs use durable orchestration, persisted checkpoints and bounded retries. | v4 §5 |
| JOB-007 | Poison messages go to a dead-letter path with controlled replay. Cancellation stops future steps safely and does not undo external actions. | v4 §5 |
| JOB-008 | Dependency chains (collect → normalize → analyze → notify) have explicit inputs, outputs, timeouts and failure behavior. | v4 §5 |
| JOB-009 | Stale reassessment: weekly full reassessment; daily candidate refresh only where sufficient new evidence exists. (v4.0 gave three overlapping cadences.) | NEW (resolution) |
| JOB-010 | Self-hosted and BYOC schedules continue or degrade in a documented, testable way when the control plane or model provider is unavailable (DEC-09). | v4 §10, testability NEW |
| JOB-011 | **Incremental collection.** Every collector keeps a per-source, per-scope **watermark**: the source-side timestamp, change token or cursor up to which data was read successfully. A run reads only changes after the watermark. | NEW (user-directed) |
| JOB-012 | **First run is a full read.** With no watermark (new source, new scope, or reset), the collector reads everything, in pages, with persisted checkpoints (JOB-006). Coverage stays PARTIAL until the full read completes. | NEW (user-directed) |
| JOB-013 | The watermark advances only when a run (or a source within it) completes successfully, and only to the newest timestamp actually read, not to the run's clock time. A failed, cancelled or timed-out run leaves it unchanged. On PARTIAL, only completed sources advance. | NEW |
| JOB-014 | Each incremental read overlaps the watermark by a configurable window (default 5 minutes) and de-duplicates by stable ID and version, so late-arriving data is not lost and repeated reads are idempotent. | NEW |
| JOB-015 | Incremental runs cannot see deletions or permission changes for sources without change feeds. A scheduled **full reconciliation** (default weekly, per source, tenant-tunable) and a manual "Run full read" action cover this. Assets not seen in a full reconciliation are marked missing, never deleted. | NEW |
| JOB-016 | The run record states the collection mode (full or incremental), the watermark it read from and the one it reached. Resetting a watermark is an audited admin action. Sources that offer events or change feeds are preferred over timestamp polling (JOB-001). | NEW |
| JOB-017 | **Manual rerun to resolve discrepancies.** An authorized person (agent operations administrator, or the owner of the source scope) can re-run any collector on demand, choosing: retry from the current watermark; re-read from an earlier time they choose; or a full read. A reason is required and stored in the run record and audit log. | NEW (user-directed) |
| JOB-018 | A manual rerun is read-only, idempotent (JOB-014) and obeys source rate limits, concurrency locks and blackout windows unless an administrator overrides a blackout with a recorded reason. It never deletes anything; unseen assets are marked missing (JOB-015). The UI warns about expected duration and API quota before a full read. | NEW |
| JOB-019 | A rerun cannot move a watermark backwards permanently. On success the watermark becomes the newest timestamp read (JOB-013). Evidence replaced by a rerun keeps its previous version so a discrepancy can be investigated and explained; if a rerun changes a stale candidate's evidence, any pending approval for it is invalidated and must be re-requested (GOV hash binding). | NEW |
| JOB-020 | **Run logs in the UI.** Every run, and every attempt within it, has logs that authorized users can read in the product without access to infrastructure: time offset, level (info, warning, error), step, message, correlation ID. Failures show the failing step and error first. Users can filter by level and download the logs. | NEW (user-directed) |
| JOB-021 | Logs follow the same scope permissions as the run record. Secrets and personal data are redacted before storage (SEC), never shown in the UI, and log retention follows the tenant retention setting (default 90 days for agent run logs). Log access is audited. | NEW |
| JOB-022 | **Configurable retry policy.** Per job, an administrator sets: number of attempts after a failure, the wait between attempts, and the wait pattern (fixed or doubling, with a cap). Tenant-wide bounds apply (proposed: 1 to 6 attempts, 1 to 30 minutes). Defaults: 3 attempts, 5 minutes, fixed. Changes are audited. | NEW (user-directed) |
| JOB-023 | Only transient failures are retried automatically (timeouts, rate limits, 5xx). Access failures (401, 403, expired credentials) are not retried; they pause the source and notify its owner until access is renewed (JOB-015 reruns then resume it). When attempts are exhausted the run ends FAILED (or DEAD_LETTERED for poison input), the owner is notified, and no further automatic retries happen until the next scheduled run. | NEW |
| JOB-024 | **Resume from the last successful run.** After failures, the next scheduled run (the next day, or the next interval, whatever the frequency) starts from the watermark of the last successful run, not from the failed run and not from the current time. Failed attempts never advance the watermark (JOB-013), so no data between the last success and now is skipped. With no successful run ever, the run is a full read (JOB-012). | NEW (user-directed) |
| JOB-025 | The run view shows attempt number out of the maximum, result and wait for each attempt, the time of the next retry while waiting, the retry policy in force, and where the next run will resume from. | NEW |
| JOB-026 | **Every run captures a fixed set of facts**, listed in Appendix E: the watermark field and where the run read from and up to; clock and skew observations; counts of records read, new, changed, unchanged, repeats removed and removals detected; pages and calls; rate-limit responses and time waited; attempts and their results; data volume; schema and collector versions; a batch check value; and the trigger and identity. A run that failed or was partial still records every fact it has. | NEW |
| JOB-027 | **Each connector declares its watermark** (API-005): the field used, whose clock it is (source or collector), time zone, whether values only increase, the finest resolution, how late data can arrive, and the cursor type. The watermark uses the source's clock, never the collector's. | NEW |
| JOB-028 | Clock skew between collector and source is measured every run and stored. If skew or late arrivals exceed the declared tolerance, the overlap window grows automatically and an alert is raised to the owner. Trends in skew, late records, rate-limit waits and run duration are shown in the run history so a degrading source is noticed before it fails. | NEW |
| JOB-029 | **Persistent failure alerting.** After 3 consecutive failed scheduled runs of a source (configurable), the owner and the agent operations administrator are alerted, the run is placed in a dead-letter view with its logs, and every view that depends on that source shows its data as stale with the age of the last good run. A source with no successful run for 3 times its normal interval is shown as overdue even without errors. | NEW |
| JOB-030 | **Run concurrency and priority.** One run per source and scope at a time (lease lock). Full reconciliation runs in the tenant's quiet window, never at the same time as an incremental run on the same scope, and yields to incremental runs. A manual rerun queues behind a running one. | NEW |

---

## 10. Agent governance and safety

| ID | Requirement | Src |
|---|---|---|
| SAF-001 | Tool access uses allowlists and short-lived scoped credentials. Default connector access is read-only. | v4 §6 |
| SAF-002 | Secrets come from a vault/KMS and never appear in prompts, logs or user-visible artifacts. | v4 §6 |
| SAF-003 | Logs, tickets, repository files, comments and external content are data, not instructions. Defenses: content isolation, tool allowlists, output validation, and no scope expansion from retrieved text. | v3+v4 |
| SAF-004 | Kill switches exist by tenant, agent and tool. | v4 §12 |
| SAF-005 | Prohibited for agents: delete, stop, resize, quarantine, reconfigure or decommission infrastructure; apply live policy or configuration; merge; deploy; roll back. Such recommendations are advisory. | v4 §6 |
| SAF-006 | Record model, provider and version, prompt template version, tool versions, retrieval evidence and evaluation outcome for material agent decisions. | v4 §12 |
| SAF-007 | Evaluate discovery completeness, entity resolution, evidence coverage, finding quality, unsupported-claim rate, policy violations, run reliability, latency and cost. | agentic-ops spec |
| SAF-008 | Output schemas are validated; invalid output is rejected; model retries are bounded. | LLD |

---

## 11. Security, privacy and model governance

| ID | Requirement | Src |
|---|---|---|
| SEC-001 | OIDC/SAML SSO; SCIM where appropriate; RBAC+ABAC; separation of duties; signed service identities; short-lived credentials; vault/KMS; encryption in transit and at rest; append-only audit. | v3+v4 |
| SEC-002 | Customer-managed keys in self-hosted and BYOC profiles. | v3 §13 |
| SEC-003 | Redact secrets and configurable PII before model processing. Support regional model routing, approved model allowlists, customer-hosted models where feasible, prompt and output retention controls, and opt-outs. | v3+v4 |
| SEC-004 | Define retention and deletion for raw telemetry, evidence excerpts, run logs, outputs, audit records and model context. Ordinary users cannot shorten audit retention. | v4 §12 |
| SEC-005 | Avoid copying full source documents into run records; keep references and minimized redacted excerpts. Do not store credentials in agent definitions or job payloads; store vault references. | v4 §9 |
| SEC-006 | Append-only audit covers role changes, integration and credential-scope changes, assessments, approvals, recommendations, PR creation, merge and deploy signals, schedule and agent-version changes, configuration, exports and notification delivery, traceable by tenant and correlation ID. | v3+v4 |
| SEC-007 | Design controls to support customer audits. | v3 §13 |
| SEC-008 | Integrations request least-privilege scopes, display granted permissions, and explain why each is needed. | v4 §11 |
| SEC-009 | **Passwords.** A password is hashed with scrypt (node:crypto, per-password random salt, cost stored with the hash) and only the hash is kept. A password is never logged, returned, stored in plain text or placed in an audit entry. A chosen password has at least 12 characters. | NEW |
| SEC-010 | **Session cookie.** A browser session is an HttpOnly, SameSite=Lax cookie (`omniops_session`), marked Secure whenever the request came over https, signed with a server secret, and valid for 8 hours. It holds a random id; the database holds only the hash of that id. | NEW |
| SEC-011 | **Rotation and revocation.** Every sign-in issues a new session id and revokes the one presented. Sessions are rows in the tenant's own settings; signing out deletes the row at once, a person can list and revoke their own sessions, and replacing a password revokes that person's sessions. An expired, revoked or forged cookie is the same as no cookie. | NEW |
| SEC-012 | **Throttle, lockout and no enumeration.** Five failed sign-ins for the same email and address within 15 minutes lock that pair for 15 minutes, and 30 from one address lock the address; the answer is a plain message with the wait. An unknown email, a wrong password and a wrong realm give the same answer in about the same time (a dummy hash is checked), so no one can learn which emails exist. Constant-time comparison is used for every secret. | NEW |
| SEC-013 | **Realm separation.** A tenant session can never call a platform route and a platform session can never call a tenant route; either gets `REALM_MISMATCH`. The platform realm's accounts live in a reserved tenant no tenant user can reach (PLT-003, PLT-008). | NEW; DEC-39 |
| SEC-014 | **CSRF.** A change (POST, PUT, PATCH, DELETE) authenticated by a cookie must carry the session's CSRF token in the `x-csrf-token` header and the same token in the `omniops_csrf` cookie (double submit), and any `Origin` header must be this site. Otherwise the answer is 403 `CSRF`. The header login, bearer tokens and SCIM are not cookie-authenticated and are not affected. | NEW |
| SEC-015 | **Test credentials never in production.** Test accounts exist only for the owner's own development: they are created only when `OMNIOPS_SEED_TEST_ACCOUNTS=true` (default on only with the development login, or when the database is empty and `NODE_ENV` is not `production`), get random passwords shown once in `docs/test-accounts.md` and stored only as hashes, and are rotated with `node tools/test-accounts.ts`. A production deployment never enables them; its first administrator comes from `OMNIOPS_BOOTSTRAP_ADMIN_EMAIL` and `OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD` (APP-011). | NEW |

---

## 12. Experience requirements

### 12.1 Workspaces

Command: **Executive Scorecard**; **How OmniOps is doing**; **Trends**; Master Dashboard; Executive Insights. Operations: Health & Log Intelligence; Monitoring & Incidents; Asset Inventory; Asset Topology. Intelligence: AI Engineering Review; FinOps & Cost Intelligence; **Commitment Coverage**; Security & Governance. Governance: Stale Asset Management; **Cost Program**; **Tier Compliance**; **Ownership and Tagging**; **Licences**; **Renew or replace**; **Bulk Uploads**; Approval Centre; Progress & Follow-ups; Reports & Insights. Platform: Data Catalog; **MCP Repository**; Integration Marketplace; Admin Control Center; Platform Operations; **Agent Operations Center** (v4 §7). People: **People**; **Teams**; **Team Data Health**. Support: **About**; **Glossary**; **Why can't I do this?**; **Help**. Plus a unified **Activity & Notifications** surface (v4 §8). **Operator console** (a separate audience with its own sign-in, PLT-001): Tenants; Tenant detail; Create and provision; Platform health; Support access; Platform audit; Operators and roles; Open tenant app; and the Commercial group: Plans and pricing; Signups and requests; Subscriptions and billing; Onboarding and offboarding; Support; Marketing content.

### 12.2 Minimum content per workspace

| ID | Workspace | MUST provide | Src |
|---|---|---|---|
| UX-001 | Master Dashboard | Cross-estate health, spend, inventory, approved stale opportunities, realized savings (with source), risk, integration freshness, agent health, work awaiting action; global search; cascading org, environment, cloud filters | v3+v4 |
| UX-002 | Executive Insights | Decision-ready trends across reliability, cost, engineering, governance | v3 |
| UX-003 | Health & Log Intelligence | Error clusters, incident context, probable root cause, code and deploy correlation, runbook references, service impact, next steps | v3 |
| UX-004 | Monitoring & Incidents | Timeline, severity, SLO/SLA, latency, error rate, saturation, Kafka lag, observability-source switcher, drill-through to service, asset, owner, evidence | v3 |
| UX-005 | Asset Inventory | Search, ownership, lifecycle, cost, evidence, freshness | v3 |
| UX-006 | Asset Topology | Dependency graph with runtime and code-reference evidence, traffic recency, blast radius, relationship confidence and provenance | v3+v4 |
| UX-007 | AI Engineering Review | Findings by domain; recommendation acceptance, PR, merge, deployment and post-deployment outcomes | v3 |
| UX-008 | FinOps & Cost | Multi-cloud spend, allocation, budget vs actual, forecast, anomalies, service and team breakdown, potential and realized savings | v3 |
| UX-009 | Security & Governance | Identity posture, access reviews, permission drift, audit events, exceptions, retention, residency, policy status | v3 |
| UX-010 | Stale Asset Management | Candidate queue, evidence coverage and confidence, pending L5 approvals, protected assets, decision history with reasons, potential-savings estimate | v3 |
| UX-011 | Approval Centre | Unified inbox (stale, PR creation, deployment record, decommissioning if scoped). For each: exact scope, evidence snapshot, expiry, initiator, separation-of-duties check, required approver policy; actions accept, reject, defer, request evidence, assign | v3+v4 |
| UX-012 | Progress & Follow-ups | Workflow and approval aging, ownership, follow-up schedules, workload | v3 |
| UX-013 | Reports & Insights | Scheduled reports, exports, cost and savings ledgers, evidence summaries, audit-ready decision histories | v3 |
| UX-014 | Integration Marketplace | Catalogue, guided connect, connection tests, permission diagnostics with rationale, coverage, freshness, quotas, recovery | v3+v4 |
| UX-015 | Admin Control Center | Tenant, hierarchy, roles, SSO, integrations, schedules, thresholds, protected-asset rules, notifications, autonomy controls, retention, entitlements | v3 |
| UX-016 | Platform Operations | Service health, worker queues, connector runs, ingestion lag, model status, retries, failed jobs | v3 |
| UX-017 | Agent Operations Center | See AOC-001 to AOC-004 | v4 |
| UX-018 | Activity & Notifications | Agent run events, findings, approvals and digests in one permission-scoped surface | v4 §8 |
| UX-019 | Data Catalog | Field editor with one row per field (name, type, sensitive flag) and a preview of how records will look; list of data types (built in and user-defined) in a data table; define a type from a template or from scratch; per type: fields, source, schedule, retry policy, retention, audience, run history (first run full, later incremental), open data, run now, add to dashboard | NEW |
| UX-020 | MCP Repository | Table of MCP servers (USE-010) with origin, status, version, owner, tools (read and write marked); filters for org-built and third-party; entry detail with the tools agents may use and the ones they never get; register, edit, submit, approve, reject, block, deprecate; copyable setting | NEW |
| UX-024 | Bulk Uploads | A workspace for bulk upload with the whole approval flow in view. The heading says how many uploads wait and how many wait for the signed-in person. A "how it works" strip shows the steps: download the template, upload and check, submit, approved by someone else, applied with undo. **New upload** is a three-step guided dialog: choose a file (or paste rows), check the preview with the choice of stopping or applying only valid rows and of allowing new assets, then submit. The list shows every upload with its state; opening one shows a progress strip, a plain statement of what happens next, Approve and Reject (disabled with the reason for the submitter and for anyone below L5 who is not a tenant administrator), Undo after applying, the preview that was reviewed, and the evidence (DAT-038). Refused submissions appear in the list too. The navigation shows a count of uploads waiting for the signed-in person. | NEW (user-directed) |
| UX-025 | Executive Scorecard | The page in EXE-001 to EXE-003, first in the Command group: the answer in the heading, then tiles for budget, verified saving against target, Tier 0 and Tier 1 compliance, overdue initiatives and runbook coverage; a tier table; the biggest gaps; teams; each opening its detail | NEW |
| UX-026 | Cost Program | The program of PRG-001 to PRG-008: heading with verified against target, tiles, initiative list with owner, due date, status and saving, hand out, update progress, confirm saving, team view | NEW |
| UX-027 | Tier Compliance | Tier roll-up (TIR-005), systems table with filters by tier, team and criterion, per-system scorecard (TIR-004) with evidence and who fixes each gap (TIR-006), runbook coverage (TIR-007), and the standard each tier must meet, readable on the page | NEW |
| UX-028 | About (Support group) | The page in ABT-001 to ABT-008: an answer-first heading, then nine tabs in this order: Objective, Screens, Architecture, Tech specs, AI policy, Security, Run & test, Limits, Roadmap | NEW |
| UX-029 | Help (Support group) | The page in HLP-001 to HLP-008: a searchable FAQ, a demo tour and a rule-based help assistant | NEW |
| UX-030 | How OmniOps is doing (Command group, after the Executive scorecard) | The page in USG-001 to USG-012: answer in the heading, time-range control (30, 90, 365 days), tiles, and four sections (assets, incidents covered, automated fixes, files and recommendations), each with a chart or meter, a table view and CSV export | NEW |
| UX-021 | People and roles (Admin Control Center, Roles tab) | Table of people with level, named roles and roles included through another role; change roles (give or remove) where the viewer is allowed, with the reason shown when not; hand over the super administrator role (super administrator only) | NEW |
| UX-022 | Email delivery (Admin Control Center, Notifications tab) | Provider, sender, vault reference; edit for tenant administrators; the table of who is emailed for what (Appendix I) | NEW |
| UX-023 | Bulk upload (Asset Inventory) | Download template; paste or choose a file; preview with create, update, no-change and rejected counts and the rows behind them; rejected rows with row, column and reason; submit for approval; list of uploads with state and Approve and Reject for eligible people | NEW |
| UX-031 | Help, Start here | The role guides of HLP-009 to HLP-012, above the FAQ. | NEW |
| UX-032 | Report a problem or suggest a change | The dialog and feedback list of HLP-014, HLP-015. Reachable from the top bar and Help. | NEW |
| UX-033 | Why can't I do this? (Support group) | The page in HLP-017 to HLP-019. | NEW |
| UX-034 | Glossary (Support group) | The page in GLS-001 to GLS-006, and What's new in Help (HLP-013). | NEW |
| UX-035 | Commitment coverage (Intelligence group, after FinOps and cost) | An answer-first heading with coverage, utilization and the estimated monthly saving; four tiles (coverage, utilization, uncovered steady spend, estimated saving labelled Estimate); coverage by family as meters with a line at 100%; the Cost recommendations queue (what to change, why, estimated saving with confidence, break-even and risk, status); commitments ending within 90 days; and a decision log. A drawer shows the evidence (lowest, average and highest day, history length, existing and uncovered commitment), assumptions, risk and log, with Accept, Defer, Reject and, once accepted, Create cost-program initiative. Disabled buttons say why on activation. The FinOps screen links here with a short callout. No horizontal scrolling at 390 px. | NEW |
| UX-036 | Ownership and tagging (Governance group, after Tier compliance) | The page in OWN-001 to OWN-012: answer heading, four tiles, filterable fix table, Assign owner dialog, tag drawer, Bulk uploads hint, definitions | NEW |
| UX-037 | Trends and team views (Command group, after How OmniOps is doing) | The page in TRD-001 to TRD-010: answer heading, range control, tiles with change in words, six small multiples with table view, team table, all-measures table, CSV | NEW |
| UX-038 | **Board pack action.** The Export board pack button sits beside Export CSV, is reachable by keyboard, names what it does, and on completion says in plain words whether the window opened and that a file was saved. The pack page has a visible Print button, is readable without colour (status is always text), and works on a phone: below 900 px it becomes one column with no horizontal scroll. | NEW | NEW |
| UX-039 | **Digest preference and preview.** The weekly digest switch and weekday sit with the other notification preferences, with a one-line explanation (what it contains, off unless turned on, quiet hours do not hold it). The weekday is disabled while the digest is off. **Preview this week's digest** opens a dialog (focus inside, Escape closes) with the subject, the six items and an "Open <page>" button for each, says whether this is only a preview, and offers a text download. The dialog fits 390 px with no horizontal scroll. | NEW | NEW |
| UX-040 | People directory (People group) | The page in PPL-001 to PPL-014: answer heading, tiles, searchable table, person drawer with source beside each fact, sources of truth table, link to Admin People and roles | NEW |
| UX-041 | Teams (People group) | The page in TEAM-001 to TEAM-004: answer heading, tiles, organisation structure table, team drawer, sources comparison, Propose merged record dialog | NEW |
| UX-042 | Team data health (People group) | The page in TEAM-005 to TEAM-016: answer heading, problems by type, problems table with a Fix button each, Confirm your team, confirmations table, CSV on every table | NEW |
| UX-043 | Console frame | Top-bar badge "Operator console", orange top edge, own navigation (Tenants; Operations; Governance; Tenant app), user menu headed "Platform sign-in" with the demo operators, "Open tenant app" and "Sign out of Platform sign-in" | NEW |
| UX-044 | Tenants (console) | The page in PLT-010: answer heading, four tiles, status filter chips, searchable and filterable table, CSV, Create tenant | NEW |
| UX-045 | Tenant detail (console) | The page in PLT-011: status pills, plan, quotas with meters, registry entry, identity yes/no, super administrator, action panel with reasons, move and offboarding progress panels, recent audit | NEW |
| UX-046 | Create and provision | Create tenant dialog (PLT-013) and provisioning checklists with step status and a resend control | NEW |
| UX-047 | Platform health | The page in PLT-020 | NEW |
| UX-048 | Support access (console) | The page in PLT-021 to PLT-023: active grants with countdown, pending requests with who must approve, history, request dialog | NEW |
| UX-049 | Platform audit | The page in PLT-024 | NEW |
| UX-050 | Operators and roles; Open tenant app (platform view) | The pages in PLT-026 and PLT-009 | NEW |
| UX-052 | Plans and pricing | Tabs: Plans (comparison table), Hosting and who looks after the data, Price calculator, Quotes and discounts. The heading states the answer. | NEW |
| UX-053 | Signups and requests | Funnel meter with counts and shares, services line, then the queue, open items first, with row actions that explain when disabled. | NEW |
| UX-054 | Subscriptions and billing | Tiles (MRR, ARR, renewals in 90 days, over entitlement, overdue), subscriptions, renewals table, invoices, and a standing notice that the billing provider is planned and not built. | NEW |
| UX-055 | Onboarding and offboarding | Two tabs, one panel per customer with a progress meter and the step table. | NEW |
| UX-056 | Support | Queue with priority, clock, status, owner and actions; the target table; the satisfaction notice. | NEW |
| UX-057 | Marketing content | Block list with checks, an editor with preview, claim and placeholder messages, and versions. | NEW |
| UX-058 | Accessibility and layout | Keyboard operable, tables become cards at phone width, no horizontal page scroll at 390 px, light and dark tokens only, plain language and answer-first headings (NFR-010 to NFR-014). | NEW |
| UX-059 | Tables | The register and each other table on the two screens export as CSV with a SAMPLE note; the register is a data table with search, sort, column filters and keyboard-openable rows. | UX-001 |
| UX-060 | Words and icons | Every expiry flag, status and estimate uses an icon and words. Estimates carry an Estimate or Indicative label. | USE-001 |
| UX-061 | Plain language and SAMPLE | Plain wording, no jargon, and the sample data is labelled. Disabled actions say why when pressed. | USE-001 |
| UX-062 | Phone and themes | No horizontal page scroll at 390 px; tables become cards; light and dark use tokens only. | UX-008 |
| UX-063 | Keyboard and focus | Everything works with the keyboard; dialogs trap focus and return it; typed figures keep focus and caret while totals update; errors are announced. | UX-009 |
| UX-064 | Disclosure placement | The OmniOps interest notice is visible without scrolling on Renew or replace and inside both request dialogs. | LIC-016 |
| UX-065 | Support access (tenant app, Platform group) | The page in PLT-022: answer heading, pending requests with who asked, why, how long and what they could see, Approve and Decline (tenant super administrator only; others read the page and see why the buttons are disabled), open grants with time left and End access now, history. Decisions are written to the tenant audit trail and to Platform audit | NEW |
| UX-070 | Signed-in web app | `apps/web` is a dependency-free front end (plain ES modules, HTML, CSS, built by `node apps/web/build.mjs` into `apps/web/dist`) served by the API at `/`. It has no sample or offline mode: the offline prototype stays at `/prototype/`. | PRN-011 |
| UX-071 | Sign-in screen | Email and password; "Sign in to your organisation" by default and a quiet "OmniOps staff" link for the platform realm. Labelled fields, errors announced in a live region, keyboard only. Lockout and throttle messages are the server's words. A session that ends returns to sign-in with a plain notice. | USE-001 |
| UX-072 | No secrets in the browser | The session cookie is HttpOnly. The CSRF token is held in memory and the readable CSRF cookie, never in localStorage or sessionStorage. Only the colour-theme preference is stored locally. The page uses no inline script or style (strict content policy). | SEC-001 |
| UX-073 | Identity from the server | Name, level, roles and permissions come from `/v1/me`; there is no demo-user switcher. Client checks only decide whether a button looks enabled and say why; the server decides every request and its refusal is shown in words. | ROL-015 |
| UX-074 | Live data states | Every connected screen loads on navigation and after each write, with a loading state and a plain error state with Try again. An unreachable server shows a "cannot be reached" banner with Try again. | USE-001 |
| UX-075 | Sample and not-connected labelling | A tenant that holds the labelled sample shows SAMPLE DATA in the top bar and on every screen whose response says so; a real tenant shows its name and LIVE. A screen with no backend yet is either absent or says "Coming soon (not connected yet)" and shows no figures. | PRN-011, UX-061 |
| UX-076 | Realm separation in the interface | A platform (OmniOps staff) session sees only the Operator console navigation and no tenant screens; a tenant session never sees the console. | PLT-003 |

### 12.3 Agent Operations Center

| ID | Requirement | Src |
|---|---|---|
| AOC-001 | Workspace shows agent catalog, health overview, active and queued jobs, recent runs, schedule calendar, source coverage, stale-data alerts, failures and retries, cost and consumption, approvals waiting, audit timeline. | v4 §7 |
| AOC-002 | Agent detail: purpose, owner, version, status, permitted tools and scopes, sources, schedule and triggers, last successful run, next run, run history, freshness, quality and coverage, outputs, failure diagnostics, pause and resume, configuration history. | v4 §7 |
| AOC-003 | Run detail: trigger and initiator, scope, agent, model and tool versions, step timeline, input evidence, outputs, confidence, usage and cost, retries, warnings, policy decisions, approval links, exportable audit record. Sensitive prompts, secrets and protected data are not shown by default. | v4 §7 |
| AOC-004 | Authorized users can run now, pause, resume, cancel, rerun, disable; every control is audited. | v4 §7 |

### 12.4 Usability as the product's differentiator (NEW)

| ID | Requirement |
|---|---|
| USE-001 | **Answer first.** Every workspace opens on the question it answers and the single most important number, state or decision, before detail. |
| USE-002 | **One obvious next action** per screen and per record; consequential actions state their consequence and what they do not do. |
| USE-003 | **Progressive disclosure.** Summary → drill-down → evidence. Users never need more than three actions to reach evidence behind any number. |
| USE-004 | **Trust is visible.** Freshness, coverage, confidence and sample status are shown beside the number they qualify, not in a separate screen. |
| USE-005 | **Never a dead end.** Every empty, loading, partial and error state explains what happened and what to do next. |
| USE-006 | **Keyboard-first.** A command palette and global shortcuts reach every workspace, search and action. |
| USE-007 | **Reversible and safe.** Filters, layouts and drafts are undoable; destructive UI actions are rare and confirmed. |
| USE-008 | **Plain language.** Labels use the user's vocabulary; governance terms are explained in context. |
| USE-009 | **Benchmarked.** The ten most frequent tasks (find an asset, see why it is flagged, decide an approval, check a source's freshness, build a view, …) have usability benchmarks (MET-010) measured in testing with representative users. |
| USE-010 | **Data tables.** Asset, incident, source, run, approval and similar record lists use one data-table pattern: every column sortable (ascending, descending, off; numbers sort as numbers, time and duration by value, unknown last); a search box across all columns; a filter box per column; the visible row count; pagination with a page-size choice; and export of the rows as currently filtered. | NEW (user-directed) |
| USE-011 | Data tables keep the user's search, filter, sort and page while they work on the same page; announce result counts to assistive technology; are fully keyboard operable (sort buttons, filter inputs, rows open the detail); and on narrow screens become cards with a sort selector and the global search. Unknown values are shown as Unknown, never blank or zero. | NEW |
| USE-012 | **Visual first.** Wherever a value is a share, a trend, a comparison or a status, show it visually (meter, bar, sparkline, chart) with the number beside it, never the number alone. Unknown or missing data is drawn as unknown (a gap or hatched band), never as zero or as a bridged line. Savings cards show realized and potential side by side above total cost and never add them together (FIN). | NEW |

### 12.5 Dashboards and charts

| ID | Requirement | Src |
|---|---|---|
| DSH-001 | Ship role-aware standard dashboards for executive, SRE/operations, engineering, FinOps and governance. | v3 §8 |
| DSH-002 | Users add, remove, rearrange and resize widgets; configure widget filters; save named views; set a default; duplicate; reset to standard; share where permitted. | v3 §8 |
| DSH-003 | Admins may publish locked organization widgets and baseline views. Users cannot hide mandatory security or governance notices or bypass data permissions through widget configuration. | v3+v4 |
| DSH-004 | Widget catalog includes discovery coverage, inventory freshness, agent run success, failed jobs, findings awaiting review, approvals pending, cost anomalies and digest summaries. | v4 §7 |
| DSH-005 | Views persist server-side per user and tenant with versioning and safe defaults. Browser-local persistence is prototype-only. Sharing model per DEC-12. | v3 §8 |
| CHT-001 | Every chart has a clear question, legend, units, time range, source, freshness and sample status, and an accessible text summary. | v3+v4 |
| CHT-002 | Selecting a mark applies a scoped filter or opens a drill-down preserving selected dimension and time range, with clear-filter and back-to-overview paths. | v3+v4 |
| CHT-003 | Charts and tables are fully keyboard-operable. Status never relies on colour alone. | v3+v4 |

### 12.6 Notifications

| ID | Requirement | Src |
|---|---|---|
| NTF-001 | Delivery in-app, email and supported chat or webhook; severity and topic preferences; quiet hours; deduplication; escalation; daily and weekly digest subscriptions; links to scoped records. | v4 §7 |
| NTF-002 | Delivery respects recipient authorization at send time and at open time. | v4 §7 |
| NTF-003 | Email is the default channel; approval emails cannot be switched off; asset-change emails may be set to in-app only; quiet hours and digests apply to informational email only (DEC-08, Appendix I). | v4 §15 |
| NTF-004 | **Email is the default channel.** Every person with an email address receives notifications by email unless they choose otherwise for informational topics. Approval notifications (NTF-006) are always emailed and cannot be switched off. The in-app list always shows every notification too. | NEW |
| NTF-005 | **Asset changes.** Any change to an asset (stale approved, protected, unlocked or revoked; a bulk upload applied or undone; an edit to a managed field) sends an email to every member at level L3 or above in that tenant who is allowed to see the asset. Members of other tenants never receive it. | NEW |
| NTF-006 | **Approvals.** When an approval is needed (stale classification, bulk upload) an email goes to the initiator and to every eligible approver (L5, never the initiator). When it is decided, an email goes to the initiator and the person who decided. A person who qualifies for more than one reason gets one email, using the most urgent topic. | NEW |
| NTF-007 | **Message content.** Each email says what happened, who did it, when, on which asset, the reason or detail, and gives a link to the record. The subject starts with the topic: "Approval needed", "Decision recorded" or "Asset changed". | NEW |
| NTF-008 | **Delivery is recorded, never blocking.** Each notification has a status (queued, sent, failed) and an error when it failed. A failed email never fails the action that caused it; failures are retried and shown to administrators. A repeated event never sends twice. | NEW |
| NTF-009 | **Pluggable delivery.** Email is sent through a replaceable provider (SMTP or a cloud email service chosen by the customer). Until one is configured, messages are kept in an outbox so they can be read, and nothing leaves the platform. | NEW |
| NTF-010 | **Administrators are told of administration changes.** Any change to email settings, to tenant administrators or to the super administrator sends an email to every tenant administrator and the super administrator, with the actor, what changed and when. | NEW |
| NTF-011 | **Email delivery is configured per tenant.** A tenant administrator chooses the provider (SMTP, a cloud email service, a webhook relay, or the internal outbox for testing), the sender address and name, and the provider details (host and port, region, or address). Credentials are never entered or stored in the setting: only a reference to the vault (SEC-005) is. Invalid settings are refused with a reason. The platform can send through a webhook relay, through **Resend** (a cloud email service with a free plan, HTTPS only, the API key read from the vault reference), and through the internal outbox for testing. A provider the platform cannot yet send with (SMTP, Amazon SES) is accepted but marked "cannot send", and its deliveries are recorded as failed (NTF-008) instead of being dropped. Until a tenant sets this up, the platform default applies. | NEW |
| NTF-012 | **Quiet hours, digests and in-app only (personal).** Each person can set quiet hours (a start, an end and their time zone offset), choose a daily digest, or choose in-app only for asset changes. These apply to **asset-change email only**. Approval emails and tenant-settings emails are always sent at once (NTF-004). Held email is kept (status held) and sent as one digest email when the person asks for it or when the daily digest runs; a digest is one email whatever the number of changes. An in-app item is never emailed. The in-app list shows all of them, held or not. | NEW (user-directed) |
| NTF-013 | **Executive digest topic.** The weekly executive digest (DIG-001 to DIG-007) is a notification topic, **Executive digest**. It is informational, off by default and switched on by the recipient; unlike asset-change email it is not held by quiet hours or the daily digest, and unlike approval email it can be switched off. It appears in the in-app list like every notification (NTF-004). Appendix I has the row. | NEW |

### 12.7 MCP repository (NEW)

A workspace in the Platform group that shows which MCP servers the organisation allows, and the ones it built itself.

| ID | Requirement | Src |
|---|---|---|
| MCP-001 | **MCP Repository workspace.** A catalogue of MCP servers, each either *org-built* (the organisation's own) or *third-party*, with status (draft, pending review, approved, rejected, deprecated, blocked), version, owner and tools. | NEW |
| MCP-002 | **What an entry records.** Name, origin, purpose, transport (remote https address, or a local command with arguments), version, owner, repository address (required for org-built), the tools it offers each marked **read** or **write**, the kinds of data it can reach, and a vault reference for its credential (SEC-005). Raw credentials are refused. | NEW |
| MCP-003 | **Who sees what.** Every member of the tenant sees approved entries. People with the mcp-dashboard-admin role (and so tenant administrators) also see drafts, entries in review, rejected, deprecated and blocked ones. Another tenant never sees any of it. | NEW |
| MCP-004 | **Agents use approved MCPs only, and only their read tools.** An agent's tool grant (ROL-003, SAF-001) can name only tools of approved entries. Tools marked write are shown but are never given to agents (PRN-005, SAF-005); a blocked, deprecated or in-review entry gives agents nothing. | NEW |
| MCP-005 | **Who registers.** An L4 or above, or anyone with the mcp-dashboard-admin role, can register an MCP or change an entry. Registering sends it to review. | NEW |
| MCP-006 | **Review.** A holder of the mcp-dashboard-admin role (tenant administrators included) approves or rejects, never their own submission. A rejection needs a reason. | NEW |
| MCP-007 | **Change means review again.** A change to the address or command, the version, the tool list, the data it reaches or its credential reference sends an approved entry back to review, and agents lose it until approved again. Changing a description does not. | NEW |
| MCP-008 | **Copyable setting.** An approved entry offers the setting a person pastes into an MCP client. It contains a vault placeholder, never a credential. | NEW |
| MCP-009 | **Block, deprecate, restore.** A reviewer can block (with a reason) or deprecate an entry; either removes it from agents at once. Restoring sends it back to review. Every move is audited and the MCP administrators are emailed. | NEW |
| MCP-010 | **Org-built MCPs are first class.** They show their repository, owner and version, follow the same review, and can be filtered from third-party ones. Usage (which agents use which MCP, how often, with what result) is shown on the entry once agents report it. | NEW |


---

### 12.8 About, Help and the OmniOps scorecard (NEW)

### About

| ID | Requirement | Src |
|---|---|---|
| ABT-001 | **Answer first.** About opens on one sentence saying what OmniOps is for and that AI never acts without a person, then a tab bar. | NEW |
| ABT-002 | **Nine tabs, fixed order:** Objective, Screens, Architecture, Tech specs, AI policy, Security, Run & test, Limits, Roadmap. The tab bar is a `tablist`; each tab has `aria-selected`; one tab is in the page tab order; Left, Right, Home and End move between tabs; the panel is a `tabpanel` labelled by its tab. | NEW |
| ABT-003 | **Content comes from this document and the repository only.** Each tab states facts that exist in the Master PRD or the repository (stack, packages, roles, limits, release plan). It invents no customer, benchmark or capability (PRN-011). | NEW |
| ABT-004 | **Screens tab is generated** from the navigation, so a new workspace appears with its one-line purpose and an Open button; a workspace with no description still appears. | NEW |
| ABT-005 | **Limits tab is honest.** It lists what is not built (Appendix N), the open decisions and flags (for example DEC-28, DEC-18, DEC-19, DEC-10) and the prototype-only limits. It is updated whenever Appendix N changes. | NEW |
| ABT-006 | **Roadmap tab** shows the release plan (section 18) with where each phase stands, release 1 and release 2 content, and FUT-001 to FUT-013 as planned and not scheduled. | NEW |
| ABT-007 | **Plain language.** Every technical term is explained where it first appears (for example row-level security, MCP, BYOC, p95). | USE-008 |
| ABT-008 | **The AI policy tab states that the prototype makes no AI call** and that its AI-looking content is sample content. | PRN-014 |

### Help

| ID | Requirement | Src |
|---|---|---|
| HLP-001 | **FAQ.** At least 30 real questions grouped by topic (roles and access, approvals, bulk upload, tiers and standards, cost program, notifications, evidence and trust, AI and the product). Every answer cites the requirement IDs it comes from and offers a button to the relevant screen. | NEW |
| HLP-002 | **Live filter.** A search box filters the FAQ as the person types, matching every word anywhere in question, answer or topic. Focus and cursor stay in the box. The count of matches is announced politely. A topic filter and a Clear action exist. An empty result says what to do next (USE-005). | NEW |
| HLP-003 | **Questions are disclosure buttons** (`aria-expanded`), operable by keyboard. | NEW |
| HLP-004 | **Demo tour.** A guided tour of 8 to 10 steps moves the person between real screens and shows a small floating card with the step number, a title, a sentence, Back, Next (Finish on the last step) and Close. It is keyboard operable: focus lands on Next after each step; Left and Right arrows step; Escape closes. Back on the first step is disabled and says why. The card never blocks the page and never traps focus. | NEW |
| HLP-005 | **Help assistant.** A chat panel labelled "Help assistant (sample, answers from the FAQ and the PRD, no AI call)". It matches the question to FAQ entries by keyword scoring (words in the entry's keywords weigh most, then the question, then the answer), replies with the best entry, names its source, offers "Open ..." buttons to the relevant screens and up to two related questions. | NEW |
| HLP-006 | **It says when it does not know.** Below a minimum score it replies plainly that it has no answer and suggests the search box and example questions. It never invents an answer. | PRN-011 |
| HLP-007 | **No network and no model.** The assistant and the tour run entirely in the browser. | NEW |
| HLP-008 | **Conversation is live to assistive technology** (`role="log"`, polite). Sending keeps focus in the input. | NEW |
| HLP-GLS | The Glossary has 40 or more terms; searching "rto" shows the RTO entry only plus any definition that mentions it; searching a word in no entry shows the empty state and count 0; every "Where it appears" button opens an existing screen; typing keeps focus in the box. | GLS-001 to GLS-006 |
| HLP-GUIDE | Each of the four guides shows exactly five steps; every step button opens a screen that exists; the default guide matches the role of the signed-in demo person (Dara: Administrator, Elena and Farid: Approver, others: Team lead). | HLP-009 to HLP-012 |
| HLP-FB | Submitting feedback with an empty note is refused; a valid note appears in the Help list, adds one audit event and shows a toast; the screen field is filled with the screen the person was on. | HLP-014, HLP-015 |
| HLP-009 | **Start here guides.** Help opens with a "Start here" panel above the FAQ. A pressed-state button group offers four role guides: Executive, Team lead / system owner, Approver (L5 or tenant administrator) and Administrator. The guide for the signed-in person's role is preselected and marked as suggested until they choose another. | NEW |
| HLP-010 | **Five steps each.** Every guide is an ordered list of exactly five steps. Each step has a title, one plain sentence and an "Open ..." button that goes to a real screen. A step never links to a screen that does not exist. | NEW |
| HLP-011 | **Guide content.** Executive: scorecard, FinOps, tier compliance, cost program, How OmniOps is doing. Team lead: inventory, tier gaps, stale assets, cost program, progress. Approver: Approval Centre, stale, verify savings, bulk uploads, Why can't I do this?. Administrator: roles, integrations, agents, MCP repository, platform operations. | HLP-001 |
| HLP-012 | **Keyboard and focus.** Guide buttons and step buttons are native buttons in the tab order. Choosing a guide keeps focus on the chosen button. | HLP-003 |
| HLP-013 | **What's new.** Help lists release notes for the last four drafts, newest first, each with date, a title, a plain summary and buttons to the changed screens. Notes are sample content and match the version history (section 20). | DOC-010 |
| HLP-014 | **Report a problem or suggest a change.** A button in the top bar and in Help opens a form dialog with a type (problem, suggestion, question), the current screen filled in automatically (editable) and a required free-text note. An empty note or screen is refused with a message. | NEW |
| HLP-015 | **Feedback is recorded and shown.** A submitted note is stored in the prototype's feedback list (`D.feedback`), an audit event "Submitted feedback" is written with the person, id, type and screen, and a toast confirms. Help lists the latest six notes with type, time, person and screen. Prototype only: nothing leaves the browser; the Help text says so. | PRN-014 |
| HLP-016 | **Narrow screens.** On a phone width the top-bar feedback button is hidden to save room; the Help button remains. No Help section causes horizontal page scroll at 390 px. | UX-004 |
| HLP-017 | **A Why can't I do this? screen** (Support group) shows the signed-in person's name, title, level and named roles (marking roles included in a higher role), and the permission check for every action the product gates. | ROL-012 |
| HLP-018 | **Each action row** shows a plain label, a result (Allowed, Sometimes, Not allowed; never colour alone), the reason, the rule in one line and who can do it in the sample directory. The reason for Not allowed is exactly the text the permission check returns, so it matches the message shown when a disabled button is pressed elsewhere. | USE-005 |
| HLP-019 | **Follows the person.** Switching the demo person, from the person menu or from the buttons on the page, recomputes the heading counts and every row. A filter (All, Allowed, Not allowed) narrows the table. A hint explains switching and that real levels and roles come from the directory and a tenant administrator. | ROL-014 |

### How OmniOps is doing

This report is about the tool itself, not about the estate. Until real telemetry exists (Appendix N), every figure is labelled SAMPLE.

| ID | Requirement | Src |
|---|---|---|
| USG-001 | **Answer first and computed.** The heading states real numbers from the selected range: the share of incidents covered by a runbook or automation and the implementation rate of approved recommendations. | USE-001 |
| USG-002 | **Assets.** *Added*: an asset seen for the first time, by discovery or by an approved bulk upload. *Updated*: an existing asset whose recorded value changed in a run or an applied upload; a run or upload that changes nothing counts nothing. *Deleted*: an asset confirmed removed by a full read (INV-004); absence from one incomplete scan is not a deletion. Net new = added minus deleted. | NEW |
| USG-003 | **Incidents.** An incident is one reported by the customer's incident tool. *Detected*: OmniOps raised or linked it. *Covered*: detected, and a runbook or an automation matched it. *Missed*: reported by the tool but not detected in time. Covered is a subset of detected. Coverage = covered ÷ all incidents. | NEW |
| USG-004 | **Automated fixes.** *Recommendation created*: a code-fix recommendation (ENG-002). *Approved*: a person with the right to approved it (ENG-004). *Pull request created*: opened only after approval. *Merged*: merged by people under the customer's repository rule (ENG-005). Each stage is a subset of the one before. | NEW |
| USG-005 | **Files reviewed** counts each file once per review run. | NEW |
| USG-006 | **Recommendation given**: published to a person, advisory or code. **Approved**: a person approved or accepted it. **Implemented after approval**: approved first, then merged, or (advisory) marked done by the owner with evidence. A recommendation never counts as implemented without a prior approval. | NEW |
| USG-007 | **Implementation rate** = implemented ÷ approved. **Approval rate** = approved ÷ given. Both show their counts beside the percentage. | NEW |
| USG-008 | **Funnels.** Automated fixes show created, approved, pull requests, merged. Recommendations show given, approved, implemented. Each step shows its count and its share of the step before. | NEW |
| USG-009 | **Time range.** A segmented control offers 30, 90 and 365 days (a pressed-state group). Every figure, chart, table and export follows it, and tiles compare with the equal period before. | NEW |
| USG-010 | **Visual rules.** One value axis per chart (counts that differ in scale get separate charts); direct labels at the line end or bar; status is never colour alone (counts and labels sit beside every bar); unknown or missing is drawn as unknown, never zero (USE-012); light and dark safe through design tokens. | CHT-001, CHT-003 |
| USG-011 | **Table and export beside every chart.** Each section has View as table and Export CSV; the CSV matches the range and states it is SAMPLE. The page also exports all sections together. | CHT-001 |
| USG-012 | **Definitions on the page.** The definitions in USG-002 to USG-007 are printed at the bottom of the page and match the export. | USE-008 |

---

## 13. Data model (consolidated)

| Domain | Entities |
|---|---|
| Tenant and identity | Tenant, User, Group, Role, Permission, Scope, RoleBinding, IdPMapping, ServiceIdentity |
| Asset and evidence | Asset, AssetType, AssetIdentifier, AssetAlias, AssetRelationship, AssetOwner, AssetTag, EvidenceObservation, EvidenceBundle, EvidenceSource, CoverageWindow, ConfidenceAssessment, ConnectorFreshness |
| Governance | StaleAssessment, StaleDecision, ProtectionLock, ApprovalRequest, ApprovalDecision, Exception, AuditEvent, DecommissionCase (scope per DEC-06) |
| AI review | ReviewRun, Finding, Recommendation, RecommendationEvidence, PullRequestLink, CodeReviewStatus, DeploymentApproval, DeploymentObservation, RollbackRecommendation |
| FinOps | CostRecord, CostObservation, AllocationRule, Budget, Forecast, CostAnomaly, SavingsOpportunity, RealizedSavingsLedgerEntry |
| Agents and jobs | AgentDefinition, AgentVersion, AgentOwner, AgentToolGrant, AgentScope, AgentSchedule, AgentTrigger, AgentJob, AgentRun, AgentRunStep, AgentRunEvent, AgentCheckpoint, AgentInputReference, AgentOutputArtifact, AgentFinding, AgentHealth, AgentBudget, AgentApprovalGate, AgentEvaluationResult, AgentAuditEvent |
| Platform | Integration, ConnectorConfig, ConnectorRun, SyncCheckpoint, DataQualityIssue, SavedDashboard, DashboardWidget, ReportSchedule, Notification, NotificationPreference, DigestSubscription, DeliveryAttempt |

| ID | Rule | Src |
|---|---|---|
| DAT-001 | Each run stores an immutable agent-version reference, scope, trigger, identity, policy context, evidence references, output schema version, status, timestamps, usage, retries and correlation IDs. | v4 §9 |
| DAT-002 | Records are tenant-scoped, carry stable IDs and timestamps, and name the actor or service identity. | LLD |
| DAT-003 | `SavingsOpportunity` and `RealizedSavingsLedgerEntry` are never merged into one entity. | NEW (LLD used one `SavingsRecord`) |
| DAT-004 | **User-defined data types.** Assets and incidents are two built-in data types of one mechanism. An authorized administrator can define further types (for example logs, metrics, tickets, cost lines). A definition has: name, kind, source (a connected integration), scope filter, fields (name and type), discovery frequency, full-read cadence, retry policy, retention, audience, owner and an optional dashboard widget. | NEW |
| DAT-005 | A data type inherits the collection rules JOB-011 to JOB-025: the first run is a full read, later runs are incremental from the last successful run, retry and resume are configurable, and run logs are visible. Creating a type starts its first run; a type with no connected source waits and says so. | NEW |
| DAT-006 | **Schema versioning.** Every field has an immutable field ID; its display name can change. A data or asset type has a version number: additive changes raise the minor number, breaking changes raise the major number. Each record stores the schema version it was written with. Details and rules: DAT-017 to DAT-021. | NEW
| DAT-007 | Each field can be flagged sensitive. Sensitive fields are redacted in the UI, exports, notifications and agent inputs unless the viewer's permission allows them. Log-like types support sampling and level filters at the source to control volume. | NEW |
| DAT-008 | Each data type has a tenant quota for records, storage and read cost. A definition shows an estimated volume and cost before saving, and collection pauses with a clear message at the quota instead of failing silently. | NEW |
| DAT-009 | Defining, changing, pausing or deleting a data type, and every grant of access to it, are audited. Agents may use only the fields and types their permissions allow (SAF, SEC). Deleting a type follows retention and DEC-13. | NEW |
| DAT-010 | Every data type can be opened as a sortable, searchable table (USE-010), shows a records-over-time chart, and can add a widget to a dashboard (DSH-001) for users allowed to see it. | NEW |
| DAT-011 | **One model for built-in and user-defined data.** Assets, incidents and user-defined data types are all entries in one data catalog and share the same definition, collection, permission, table, chart and dashboard behaviour. A user-defined type can be viewed, searched and processed next to the built-in ones. | NEW |
| DAT-012 | **User-defined asset types.** An administrator can add an asset type (for example a Redis cluster, a search cluster or a message queue) by naming it and giving: source, how to recognise a resource (resource type, tag or label), the details to show (name and type), how to find its cost, where it appears in the inventory (its own tab or inside an existing one), and whether it can be reviewed as stale. | NEW |
| DAT-013 | A new asset type's first discovery is a full read; later reads are incremental (JOB-011 to 016). Its assets get a stable ID, owner, environment, criticality, health, freshness, coverage and cost like any asset, appear in search, topology, FinOps and the Approval Centre, and follow the stale-governance rules (GOV) only if marked eligible. | NEW |
| DAT-014 | **Linking data to assets.** A data type can declare which assets it describes (one asset type or any). Linked records carry the asset's stable ID; each asset shows its related data, and each linked record opens its asset. Access to linked data follows the stricter of the two permissions. | NEW |
| DAT-015 | **Discovery frequency is the administrator's choice, with a recommendation.** Every asset type and data type shows its recommended frequency, the fastest safe interval, and why, before the administrator picks one. Defaults and limits per family are in Appendix D. A value faster than the fastest safe interval, or that would exceed the call budget for the connection, is refused with a message that says what to choose instead. A value near the budget is allowed with a visible warning. | NEW |
| DAT-016 | **Rate limiting and politeness.** Collectors obey the source's declared limits: a per-connection call budget shared fairly across all collectors and tenants; token-bucket pacing; random delay (jitter) so runs do not start together; backoff and `Retry-After` on rate-limit responses; conditional requests and change feeds where offered; paged reads. Incremental runs have priority over full reconciliation. A run that hits limits slows down and finishes late; it does not fail, and it shows the wait. | NEW |
| DAT-017 | **Schema change classes.** Compatible: add an optional field; add a choice value; widen a type (whole number to decimal, shorter text to longer); rename a field's display name; change a description. Needs review: add a required field (must have a default); change sensitivity flags; change the identity key; change the recognition rule or scope (re-evaluates which resources match). Breaking: remove a field; narrow or change a type; change the meaning of a field. | NEW |
| DAT-018 | Compatible changes take effect at once with a new minor version and need L5 approval to apply. Breaking changes need L5 approval after an impact preview, create a new major version, and never rewrite or delete existing records. Old and new versions are readable together for up to 30 days, but never longer than the type's retention (dual read), or until the old data is backfilled. Removing a field marks it deprecated; its history is kept until retention ends. Dual read lasts the shorter of 30 days and the type's retention. | NEW |
| DAT-019 | Dashboards, saved views, agent inputs, links, exports and evidence bundles refer to field IDs, not names. Before a change is applied, an impact preview lists every dependent dashboard, view, agent, link and open approval. A dependent that cannot follow a breaking change shows "field deprecated" instead of a wrong or empty value. | NEW |
| DAT-020 | Evidence bundles and approvals record the schema version of the data they used (EVD, GOV). A schema change never silently alters a pending approval's evidence; if the meaning of evidence changes, dependent pending approvals are invalidated (JOB-019). | NEW |
| DAT-021 | Every schema change is audited with actor, before and after, impact preview, version, and time. A change can be rolled back by publishing a new version that restores the previous definition; records are never edited by a rollback. | NEW |
| DAT-022 | **Evidence invalidation.** An approval, recommendation or savings estimate is bound to the evidence and schema version it used. Any change to that evidence invalidates dependent pending items and marks decided items "evidence changed, review needed". Changes that count: a manual rerun or reconciliation that alters the evidence; a removal detected in a full read; a schema change that alters a field's meaning; a source correction or late data that changes a value; a change to the recognition rule or scope. A change that leaves every bound value identical (a repeat, a no-op rerun) invalidates nothing. | NEW |
| DAT-023 | **Definitions as code.** Data type, asset type, schedule and retry definitions can be exported and imported as versioned files. An import shows the same impact preview as a manual change, needs the same approval, and is audited. | NEW |
| DAT-024 | **Freshness tiers.** Each asset type and data type has a freshness mode: **Real time** (change events first, polling only as a safety net), **Balanced** (the default: events where the source offers them, adaptive polling otherwise), or **Scheduled** (fixed interval, no adaptation). "Real time" means seconds to under a minute; "near real time" means a few minutes. Neither is promised beyond what the source can deliver, and the achieved freshness is always shown. | NEW |
| DAT-025 | **Adaptive balance between speed and load.** In Balanced mode the scheduler adjusts reads from measured load: source call budget used (DAT-016), collector CPU, memory and queue depth, platform ingestion lag, and cost. Under 50% budget use it runs at the configured speed; from 50% to 80% it backs off one step and combines events into short batches; above 80% it slows further, coalesces events into longer batches, and defers full reconciliation (JOB-030). It returns to the configured speed when load falls and stays there for a set time, so it does not oscillate. | NEW |
| DAT-026 | **Priority under pressure.** When resources are short, work is shed in this order: low-criticality and rarely-changing types first; scheduled full reconciliations next; then slower polling for the rest. Time-critical types (incidents, protected and production-critical assets) are shed last. Shedding never drops data: skipped reads are caught up in the next run from the watermark. | NEW |
| DAT-027 | **Event handling.** Events are de-duplicated, ordered per resource, coalesced over a short window when a resource changes repeatedly, and verified by a periodic poll (events can be lost). An event storm turns into batches instead of one read per event. A source with no event feed is polled at the fastest safe interval (DAT-015). | NEW |
| DAT-028 | **Freshness is visible.** Each type shows its configured mode, what it is doing now, why (for example "call budget 75% used, so polling backs off one step"), and the age of its newest data against its target. Changes of mode by the scheduler are recorded in the run history. A tenant's freshness targets are part of its SLOs (DEC-10), and a type missing its target raises the alert in JOB-029. | NEW |
| DAT-029 | **Bulk upload from Excel or CSV.** A user with the right permission (DAT-034) can create and update assets of one asset type by uploading an Excel (.xlsx) or CSV file. Every asset type offers a downloadable template: the identity column first, then only the fields that can be bulk-edited. Limits are 10,000 rows and 10 MB per file; larger sets are split. | NEW |
| DAT-030 | **Only managed fields can be bulk-edited.** A field is either *discovered* (it comes from the source and only a run can change it) or *managed* (people own it: owner, environment, criticality, cost centre, tags, notes). An upload may set managed fields only. A column for a discovered field is refused with the reason, so a spreadsheet can never overwrite what the source says. The type's owner chooses which fields are managed (default: none until chosen). | NEW Exception (DEC-30, SRC-003): a person may record a manual override on a descriptive field even when the source supplies it; the source value is kept beside it and the override wins in every view. Observed facts are never overridden. |
| DAT-031 | **Rows are matched by the identity key** (DAT-017). A row whose key exists updates that asset; a row whose key does not exist creates a *manually registered* asset, unless the uploader turns creation off. A blank cell means "leave unchanged"; the text `[clear]` empties a managed field. A file with a repeated key is refused on the repeated rows. | NEW |
| DAT-032 | **Preview before anything changes.** Every upload is checked first and shows: rows to create, update, leave unchanged and reject; for each update the before and after values; and for each rejected row the row number, the column and a plain reason. The rejected rows can be downloaded as a file with a reason column, fixed and uploaded again. Nothing is written until the user confirms the preview. | NEW |
| DAT-033 | **Validation uses the type's own rules.** Values are checked against field type, choices, required fields (for creates) and sensitive-field rules. Header problems (unknown column, discovered column, missing identity column) refuse the whole file. The user chooses *stop if any row is rejected* (default) or *apply the valid rows and report the rest*. | NEW |
| DAT-034 | **Review and approval.** An upload never changes data by itself. An L4, an L5 or anyone with the data-import-admin role can submit one; it then waits as a *pending upload* until an L5 or a tenant administrator reviews the preview (DAT-032) and approves it. The approver is never the submitter (GOV-003). Only approved uploads change data. The approval is bound to the file's hash and preview: if the target assets change before approval, the preview is rebuilt and approval is asked again (DAT-022). Sensitive fields can be submitted by L5 only. A change to a field used as evidence invalidates dependent approvals (DAT-022); a protected asset is changed only by someone allowed to unlock it. | NEW |
| DAT-035 | **Audit and undo.** One batch record stores who, when, file name and hash, counts, and per-row before and after values. Uploading the same file twice changes nothing the second time. A batch can be undone: each asset returns to its earlier values unless it was changed again since, in which case that asset is skipped and listed. | NEW |
| DAT-036 | **Manually registered assets and discovery.** A manually registered asset is shown with its origin. When discovery later finds the same identity key, the two records merge: the source wins for discovered fields, the uploaded values stay for managed fields. A manually registered asset the source never confirms is flagged "not seen in source" after the type's reconciliation period, and never enters stale review automatically. | NEW Where a manual override exists (SRC-002) it wins over the source for descriptive fields until it is retired (SRC-005). |
| DAT-037 | **Usability.** Download template, drag and drop, a column-mapping step when names differ slightly, preview with counts first and rows second, and a clear result screen with a link to the audit record and undo. Works with only a keyboard. | NEW |
| DAT-038 | **Evidence for every bulk upload run.** Every submission is a run, and every run keeps all of its inputs and logs, whatever its outcome: the file exactly as received; its SHA-256 check value; who submitted it, when, and the options chosen; the preview (counts and each create, update, unchanged and rejected row with reasons); the rejected-rows file; a log of each step in order with times (received, options, validated, submitted, preview rebuilt, approved or rejected, applied, undone, refused), each with a level (info, warning, error); the decision with who and why; the before and after values of every change; and the audit events. A submission that is refused (bad header, rejected rows in stop mode, nothing to change) is stored as a run in the state refused with its log. Evidence is never edited or deleted before the audit retention ends (SEC-004). It is readable by the submitter, approvers and auditors, and can be downloaded as one bundle. | NEW (user-directed) |
| DAT-039 | **The approval flow is part of the workspace** (UX-024): preview, then submit, then a decision by an L5 or tenant administrator who is not the submitter, then applied, then undo. At every step the screen says what happens next and who can do it, and a disabled action says why. | NEW (user-directed) |

---

## 14. Architecture direction

| ID | Requirement | Src |
|---|---|---|
| ARC-001 | Modular control plane with a durable workflow layer and customer-side collectors for BYOC. A bounded agent runtime is surrounded by deterministic schedulers, connectors, policy enforcement, durable state and audit. | v4 §10 |
| ARC-002 | Six planes: Experience; Control (identity, tenant config, policy, schedules, approvals, audit); Data (connectors, collectors, normalization, event bus, evidence store); Intelligence (retrieval, bounded agents, evaluation, recommendations); Analytics (metrics, costs, trends, graph); Integration/action (PR creation after approval only; no infrastructure executor). | v4 §10 |
| ARC-003 | PostgreSQL is the transactional authority for tenants, identity mappings, inventory, workflow, approvals, recommendations, saved views, connector metadata and audit index. Graph and analytics stores never hold the only copy of approvals or financial ledgers. | v3+v4 |
| ARC-004 | Candidate technologies (not decisions, except as DEC-21 says): Next.js/React/TypeScript; PostgreSQL; Neo4j; ClickHouse; object storage; Redis; durable event bus; Temporal or equivalent; LangGraph or equivalent. Each is validated against scale, deployment, skills and licensing. **Decided (DEC-21): the backend and API are TypeScript on Node; FastAPI is no longer a candidate.** | v3+v4; decision NEW |
| ARC-005 | Redis is never the sole durable workflow store. Multi-day approvals are not in-memory tasks. | v3 §10 |
| ARC-006 | SaaS: hosted multi-tenant control plane plus customer-side collectors, outbound-only where possible, region-aware processing, configurable residency. Self-hosted: same codebase in customer infrastructure, customer-managed keys, optional disconnected mode. | v3+v4 |
| ARC-007 | **Multi-tenant by design (decided 7 Dec 2026).** One shared control plane serves many tenants. Every record, queue message, cache key, object and graph node carries a tenant ID. Isolation is enforced in the data layer, not only in application code: PostgreSQL row-level security; tenant-prefixed partitions and keys in analytics, graph and object storage; per-tenant encryption keys. A dedicated-database or dedicated-cluster tier is an option for customers who need stronger isolation, and BYOC (ARC-006) remains the strictest option. | NEW (decided)
| ARC-008 | A catalog layer, placed in the Control plane (definitions) with execution in the Data plane, holds every data and asset type definition (fields, source, schedule, retention, sensitivity, linkage). Storage is chosen by kind: relational for assets, incidents and records; columnar or object storage for logs and metrics; graph for relationships. The catalog is the single metadata layer over them. | NEW |
| ARC-009 | **Noisy-neighbour control.** Each tenant has quotas and rate budgets for records, storage, source calls per hour per connection, concurrent runs, agent runs and model spend. Schedulers use fair queuing across tenants; one tenant's backlog or retry storm cannot delay another's runs. | NEW |
| ARC-010 | Support and operations staff have no standing access to tenant data. Access is time-boxed, tenant-approved where the contract requires it, scoped, and audited. Cross-tenant queries are impossible through the application API. See PLT-005, PLT-006 and PLT-022. | NEW |
| ARC-011 | Tenant isolation is tested continuously: automated tests attempt cross-tenant reads and writes through every API, queue, cache, export and agent tool, and run in the release gate (ACC-014). A tenant can be exported and deleted completely, including backups on schedule (DEC-13). | NEW |
| ARC-012 | **BYOC collector lifecycle.** A customer-side collector sends a heartbeat, reports its version and queue depth, and supports a defined version window (current and previous two minor versions). An out-of-window or silent collector is shown in Integrations and Agent Operations with what to do. Because it is outbound-only, it receives change events by pulling from a customer-side event feed or relay, not by accepting webhooks. | NEW |
| ARC-013 | **Two levels of data.** The *platform level* is one shared control-plane database that holds only what runs the product: the tenants registry (each customer and its isolation tier), identity mappings (sign-in identity to tenant and person), role definitions and grants, catalog definitions (ARC-008), schedules, billing and entitlements (plan, quotas, features), platform audit (platform and support actions) and the connector registry (connectors and BYOC collectors, ARC-012). The *tenant level* holds everything a customer owns. The platform database holds no tenant evidence, ledgers or approvals. | NEW; ARC-003, ARC-007 |
| ARC-014 | **What a tenant owns.** Per tenant: assets and their evidence; governance and approvals; savings ledgers; uploads (run records, the file as received and evidence bundles, DAT-035, DAT-038); notifications and preferences; saved views; run history and watermarks; teams and people; the tenant's audit trail. All of it carries the tenant ID. | NEW |
| ARC-015 | **Placement follows the table "Data placement by kind of data" below (DEC-16).** The catalog (ARC-008) records for every type which store holds it, so a new type needs no change to this table's rules, only a catalog entry. | DEC-16 |
| ARC-016 | **Relational store (PostgreSQL) is the default isolation tier and the authority for approvals, audit and ledgers (ARC-003).** Every table has a `tenant_id` column that leads its primary key. Row-level security is enabled and forced on every table, with one policy that allows a row only when `tenant_id` equals the session setting `app.tenant_id`, for reads and writes. The application role is neither a superuser nor a table owner, or the policy is bypassed. The audit table allows no UPDATE or DELETE for the application role (SEC-006). A request that sets no tenant context sees no rows. Every table is hash-partitioned by `tenant_id`; the tenant policy is declared once on the parent table (DBR-001, DBR-002). | NEW; db/migrations/0001_init.sql |
| ARC-017 | **Tenant context per request.** The tenant ID comes from the signed-in identity, never from a request field. The policy service checks role and tenant membership. The data layer then sets the tenant context for the transaction (`SET LOCAL app.tenant_id`) before any query. Analytics, graph, object and cache access use the same tenant ID as a key or partition prefix. | NEW; ARC-007 |
| ARC-018 | **Isolation tiers.** (1) Shared schema with row-level security: the default, all tenants in the same tables. (2) Dedicated database: the tenant's data in a database of its own, same schema and catalog. (3) Dedicated cluster or BYOC: the tenant's own cluster, or the customer's infrastructure with customer-side collectors (ARC-006, ARC-012); the strictest option. Every tier runs the same code (ACC-017). Moving a tenant between tiers is an exported-and-imported move that keeps ledgers, approvals and audit unchanged and is itself audited. The detailed scope of tiers 2 and 3 is open (ARCH-2) and is decided before the first customer asks for one. Tier 2 is built (DBR-003 to DBR-006, DBR-014); tier 3 differs only in who runs the database. | DEC-11, ARC-007; tier move NEW |
| ARC-019 | **Per-tenant encryption keys.** Each tenant has its own key for stored data (relational, columnar, object). Customer-managed keys are available in self-hosted and BYOC profiles (SEC-002). Keys are held outside the data stores they protect and rotation is audited. | ARC-007, SEC-002 |
| ARC-020 | **Crypto-erase.** Deleting a tenant's key, or the key for a class of its evidence, makes the stored data unreadable. The audit record keeps its hash so integrity can still be shown (DEC-13, EVD-004). Erasure covers backups on the schedule in SEC-004. | DEC-13, EVD-004, SEC-004 |
| ARC-021 | **Backup and restore.** Backups are taken per tenant scope (shared tier: per tenant export plus platform backup; dedicated tiers: per database or cluster). RPO and RTO are stated per profile and restore is tested (NFR-007). Restore order is fixed (NFR-009): (1) approvals, audit and savings ledgers; (2) evidence; (3) analytics, rebuilt or replayed to match. Pending approvals whose evidence cannot be proven after a restore are invalidated. Restoring one tenant never overwrites another tenant's data. | NFR-007, NFR-009; per-tenant scope NEW |
| ARC-022 | **Tenant export and delete.** An administrator with the right grant can export every record, file and audit entry of the tenant, and can delete the tenant completely. Deletion removes or crypto-erases data in every store, leaves the tenant's audit hash and a deletion record in platform audit, and removes backups on the schedule (ARC-011, DEC-13). Both actions need a reason, a second approver and an audit entry. The second approver is a different platform administrator (PLT-018, DBR-016). | ARC-011, DEC-13; approvals NEW |
| ARC-023 | **Noisy-neighbour budgets live in the platform database** as entitlements (records, storage, source calls per hour per connection, concurrent runs, agent runs, model spend) and are enforced by schedulers with fair queuing (ARC-009). In tier 2 and 3, quotas still apply to every shared service (schedulers, model gateway, event bus). | ARC-009, DEC-15 |
| ARC-024 | **Only caches and queues in Redis.** Redis keys are tenant-prefixed, hold nothing that cannot be rebuilt or replayed, and are never the sole durable store of any workflow, approval or ledger (ARC-005). Losing Redis delays work but loses none. | ARC-005 |
| ARC-025 | **PostgreSQL is the system of record from release 1.2.** All tenant, identity, asset, approval, upload, evidence, audit and ledger data lives in PostgreSQL with row-level security on every table (ARC-007, ARC-011). The dev SQLite store is kept only for local runs and fast tests, behind one storage interface; the same test suite runs against both, and against PostgreSQL in CI. Other stores (columnar, graph, object storage, Redis) are added only when a measured need appears (DEC-16). | NEW (user-directed) |
| ARC-026 | **Attributes in three layers.** (1) Core columns on the asset for what every asset has and screens filter on (id, tenant, type, name, owner, team, tier, environment, state). (2) One **attribute row** per attribute per source: field ID, typed value, source, observed time, and for overrides who set it, why and the review date (SRC-002). (3) An **effective view** per asset, a JSON column rebuilt when attributes change, holding the value to show (the override if any, otherwise the preferred source), indexed for filtering on type-specific attributes. Asset types and attributes stay data, not schema (INV-008, DAT-012). | NEW (user-directed) |
| ARC-027 | **Shared schema by default.** Tenants share tables and are separated by tenant ID and row-level security; a dedicated database is a deployment option for a customer who needs it, reached by pointing the same storage interface at another database, with no code change (ARC-007). Schema-per-tenant is not used, because every change would have to run once per tenant. The same storage interface and router serve the shared and a dedicated database (DBR-004). A large tenant inside the shared database can be given a partition of its own (DBR-013). | NEW |
| ARC-028 | **Scale is tested, not assumed.** A generated tenant at the DEC-10 reference size (1,000,000 assets) is loaded weekly in CI; each screen's list query has a recorded query plan and a response-time limit (dashboard p95 under 2 s, search p95 under 1 s); a missing index fails a test. Large tables are partitioned by tenant, attribute history by time. Run history, audit and attribute history are also split by month (DBR-009). | NEW |

### 14.1 Data placement and status

#### Data placement by kind of data

| Kind of data | Store | How tenants are kept apart | Authority? | Retention and deletion |
|---|---|---|---|---|
| Tenants registry, identity mappings, roles, catalog definitions, schedules, billing and entitlements, connector registry | Platform PostgreSQL (control plane) | Platform tables; tenant ID is a column, access only through the control-plane service | Yes (platform) | Kept while the tenant exists; deletion record kept |
| Platform audit | Platform PostgreSQL, append-only | Tenant ID on every entry | Yes | SEC-004 |
| Assets, incidents and records (built-in and user-defined types) | Tenant PostgreSQL | Row-level security on `tenant_id` | Yes | Catalog retention per type |
| Governance and approvals | Tenant PostgreSQL | Row-level security | Yes | SEC-004; never shortened by ordinary users |
| Savings ledgers | Tenant PostgreSQL | Row-level security | Yes | SEC-004; restored first (NFR-009) |
| Tenant audit trail | Tenant PostgreSQL, append-only | Row-level security; no update or delete for the application role | Yes | SEC-004 |
| Run history, watermarks, stale records | Tenant PostgreSQL | Row-level security | Yes | Catalog retention |
| Uploads: run record, log, plan, decision | Tenant PostgreSQL | Row-level security | Yes | Until audit retention ends (DAT-038) |
| Upload file as received, evidence bundles, evidence files, raw payloads | Object storage | Tenant-prefixed keys and the tenant's encryption key | File is evidence; hash kept in PostgreSQL | Crypto-erase (DEC-13) |
| Notifications, preferences, saved views, teams and people | Tenant PostgreSQL | Row-level security | Yes | Per policy; a person's preferences go with the person |
| Logs, metrics, costs, trends | Columnar store (ClickHouse is the candidate, ARC-004) | Tenant-prefixed partitions | No (rebuilt or replayed, NFR-009) | Catalog retention; erased with the tenant key |
| Relationships between assets, teams and services | Graph store (Neo4j is the candidate, ARC-004) | Tenant ID on every node and edge | No | Rebuilt from relational facts |
| Caches and queues | Redis | Tenant-prefixed keys | Never (ARC-005, ARC-024) | Expires; rebuilt |
| Type definitions (metadata over all of the above) | Catalog, in the control plane (ARC-008) | Tenant ID on user-defined types | Yes | Per DAT-009 |

#### Status today

| Piece | Today | Planned |
|---|---|---|
| Development API store | SQLite, ten tables each keyed on `tenant_id`; every query filters by tenant. Kept for local runs and fast tests, selected when `DATABASE_URL` is not set (`OMNIOPS_DB`), same behaviour as before the cutover | Retired for production when PostgreSQL is live |
| PostgreSQL schema | `db/migrations/0001` to `0004`: all tables hash-partitioned by tenant with forced row-level security, asset attribute layers, control-plane tables and lifecycle procedures (DBR-001 to DBR-022). Applied to PostgreSQL 16 and checked for isolation, pruning, own-partition and offboarding. The API's request handlers, identity, SCIM, sync, scorecard and sample-data code use the asynchronous storage interface obtained once per request from the router, and setting `DATABASE_URL` serves every request from PostgreSQL. Run against a real server only by hand through a stand-in driver and by CI; the real `pg` driver is exercised by CI only (DBR-021) | Production tenants through registry entries; scale test (ARC-028) |
| Collected records | In memory | Columnar and object storage |
| Graph, columnar, object store, Redis | Not wired in | Per ARC-004 once validated |
| Per-tenant keys, crypto-erase, dedicated tiers, quotas, restore order, tenant export and delete | Specified | Phase 2 onward |


### 14.2 Database partitioning and routing (DBR-001 to DBR-022, DEC-40)

Built in `db/migrations/0002` to `0004`, `db/tests/*.sql` and `apps/api/src/storage/*`. Verified against PostgreSQL 16 here for the migrations and SQL checks; the adapter with the real `pg` driver, and the API started with `DATABASE_URL`, are verified only by CI (DBR-021).

| ID | Requirement | Source |
|---|---|---|
| DBR-001 | **Every table is partitioned by tenant.** Every table of the schema carries `tenant_id`, which leads its primary key, and is hash-partitioned on it (32 partitions). A table that grows without bound (run history, audit, attribute history, platform audit) is additionally split by month under each hash partition, with a default partition so no row is ever refused for want of a month. A migration that adds a table without `tenant_id` or without partitions fails CI (DBR-020). | DEC-40; ARC-016, ARC-028 |
| DBR-002 | **Row-level security on every table, forced.** One policy per table allows a row only when `tenant_id` equals the session setting `app.tenant_id`, for reads and writes. It is forced, so it binds the table owner. A row with an empty `tenant_id` cannot exist, because an empty setting would match it. A session with no tenant setting sees no rows. The application connects as a role that is neither superuser nor owner and holds no privilege on any partition, only on the parent. | ARC-016, ARC-017 |
| DBR-003 | **Three tiers, one code path.** *Pooled*: the tenant's rows are in the shared partitioned database (default). *Dedicated*: the tenant has a database of its own with the same schema. *Own cloud*: the tenant's own infrastructure (ARC-006). Which one applies is a registry entry, not a code branch. | DEC-40; ARC-018, ARC-027 |
| DBR-004 | **Routing from day one.** Every request reaches tenant data through one storage router. `forTenant(tenantId)` looks the tenant up in the registry and returns storage bound to that tenant on the right database. The returned object has no way to name another tenant, and no operation of the router takes a tenant id and reads another tenant's rows. A handler asks the router once per request, so a suspension takes effect on the next request. Platform lookups that must find the tenant first (sign-in by email domain) read each active tenant in its own context. | DEC-40; ARC-007, ARC-010 |
| DBR-005 | **Tenant registry.** Platform level, separate from every tenant's data. One entry per tenant: tier, database target, region, partition key (the value in every `tenant_id` column; today equal to the tenant id), status (active, suspended, offboarding), and the encryption key reference. The database target is a **vault reference** such as `vault:db/acme`, resolved on the server from its secret store. A connection string, a password or a path is refused with a plain reason. | ARC-013, ARC-019 |
| DBR-006 | **Plain refusals.** A request for an unknown, suspended, offboarding, erased or currently-moving tenant, or one whose database cannot be opened, is refused with a sentence that says which and why, never with a database error. A suspended tenant's data is kept. | PRN-002 |
| DBR-007 | **One storage interface, two implementations.** The API reaches storage through an asynchronous interface that covers everything the current store does. SQLite (local runs, fast tests) and PostgreSQL implement it. One contract test suite runs against both; CI runs it against PostgreSQL 16. | ARC-025 |
| DBR-008 | **Tenant context per transaction.** The PostgreSQL implementation runs every operation inside a transaction that first sets `app.tenant_id` for that transaction only, and puts the tenant id in every statement as a second guard. No statement runs outside such a transaction. A record that names another tenant than the one it is written for is refused before any statement. | ARC-017 |
| DBR-009 | **Time sub-partitions.** Run history, audit, attribute history and platform audit are split by month under each hash partition. The current month and two ahead are created with the schema; a monthly job creates more ahead of time. | ARC-028 |
| DBR-010 | **Attribute layers (ARC-026) in the schema.** Core columns on `assets`; one `asset_attribute` row per attribute per source with field id, typed value (exactly one typed column, matching its type), observed time, and for an override who set it, why, and the review date (all required when `is_override`); an `effective` JSON column on the asset with a GIN index for filtering. Every change is appended to the attribute history. | ARC-026, SRC-002, SRC-006 |
| DBR-011 | **Control-plane tables.** The registry, platform audit, entitlements and quotas are in the platform database, carry `tenant_id`, are partitioned and under forced row-level security like the tenant tables. They are written only by a separate platform role. The application role can read its own entitlements and quotas and cannot read the registry or platform audit at all, so a tenant request cannot learn where another tenant lives. | ARC-013, ARC-023 |
| DBR-012 | **Append-only history.** Audit, attribute history and platform audit allow no update or delete, for anyone including the table owner. The only exception is the offboarding or relocation procedure, which lifts the guard for the length of its own transaction. | SEC-006 |
| DBR-013 | **A partition of its own for a large tenant.** An operator can give one tenant its own partition inside the shared database with one documented SQL procedure. Queries and code do not change. The procedure also works for month-split tables and for a second large tenant in the same bucket. | DEC-40; ARC-027 |
| DBR-014 | **Moving a tenant between databases.** Steps: (1) mark the tenant moving; nobody reads or writes it; (2) copy every row; (3) verify row counts and checksums of every table against the source, read again after the copy; (4) only if identical, switch the registry; (5) keep the source until someone confirms. A mismatch or error changes nothing, removes the partial copy and is audited. Before confirmation the move can be reverted, and changes made since come back with it. The destination must be empty. | ARC-018; NEW |
| DBR-015 | **A move changes nothing a person can see.** Ledgers, approvals and the audit trail are identical after a move (same rows, same checksums); the move itself is audited at start, switch, confirmation and failure. | ARC-018, NFR-009 |
| DBR-016 | **Offboarding.** Two people (the requester cannot approve). The tenant stops being usable at approval. The procedure writes a deletion record to platform audit with a digest of the tenant's audit trail and the key reference, then drops the tenant's own partitions or deletes its rows in every table, then clears the registry's key reference and records the erase request. It does not destroy the key (that is the key service's step, by the person named in the record). Backups age out on the SEC-004 schedule. | ARC-020, ARC-022, DEC-13 |
| DBR-017 | **Suspension.** A reason is required. A suspended tenant's data is kept and untouched and nothing can read or change it until it is resumed. | NEW |
| DBR-018 | **Backups and restore.** Shared database: platform backup plus a per-tenant export. Dedicated: one backup per database. Restore order follows NFR-009: audit, approvals and savings ledgers first; then evidence; then everything that is rebuilt. Restoring one tenant never touches another tenant's rows. | ARC-021, NFR-007, NFR-009 |
| DBR-019 | **Quotas follow the tenant.** A dedicated database does not remove a tenant from quotas on shared services (schedulers, model gateway, event bus). Quotas live in the platform database. | ARC-009, ARC-023 |
| DBR-020 | **Isolation is tested from the catalog.** CI lists every table from the database's own catalog, so a table added later is checked without editing the test: it carries `tenant_id`, is partitioned, has forced row-level security and the tenant policy; a role in tenant A's context sees zero rows of tenant B in every table, sees nothing with no or empty context, cannot write for B, cannot change audit; partition pruning (one hash partition, month pruning) is asserted from the query plan. A seed file must give both test tenants a row in every table, and CI fails if one is missing. | ARC-011, ARC-028 |
| DBR-021 | **Honest status.** The PostgreSQL implementation is marked as verified only by CI against a real server with the real driver. The API's request handlers reach data only through the storage interface, obtained from the router once per request (DBR-004); setting `DATABASE_URL` serves every request from PostgreSQL, and leaving it unset serves from SQLite with the same behaviour and answers. A tenant that is unknown, suspended or offboarding is refused with a plain 4xx answer carrying the router's reason. The `pg` driver is added where PostgreSQL is deployed; if it is missing the API says so and does not start. | PRN-002 |
| DBR-022 | **Own-cloud keeps the control plane.** For an own-cloud tenant the customer owns and operates the database; OmniOps keeps the registry entry, licence, version heartbeat and, only with the customer's consent, collector health. | ARC-006, ARC-012 |


## 15. API and integration

| ID | Requirement | Src |
|---|---|---|
| API-001 | Versioned REST/OpenAPI for the agent catalog, versions, schedules, triggers, jobs, runs, steps, outputs, findings, approvals, notifications, digests, health and the user-facing operations in section 12. | v3+v4 |
| API-002 | Long-running work returns durable job or run resources. Cursor pagination, filtering, idempotency keys on mutations, optimistic concurrency for approvals and configuration, schema versioning, audit correlation IDs. | v3+v4 |
| API-003 | An approval request stores immutable payload hash, target IDs, parameter snapshot, evidence snapshot version, initiator, eligible approver policy, expiry, status and decision. | v3 §12 |
| API-004 | Signed webhooks, replay protection, idempotent consumers, tenant routing, dead-letter observability. | v3+v4 |
| API-005 | A connector declares capabilities, its watermark (JOB-027), its call budget and minimum safe interval (DAT-015), resources, scopes, read/write capability, sync modes, event support, pagination, rate limits, deletion semantics, freshness guarantees, coverage limitations, checkpoint format, health check and schema version. | v3+v4 |
| API-006 | The API path prefix and resource names are defined once in the OpenAPI contract; design docs and the prototype follow it (the HLD, LLD and prototype notes currently differ). | NEW |

### 15.1 Identity and directory endpoints (IDN-001 to IDN-014)

| Method and path | Who | What |
|---|---|---|
| `GET /v1/tenant/identity` | Tenant administrator | Settings, whether people can sign in, SCIM state (token exists, when rotated), last sync run, counts of active people and leavers |
| `PUT /v1/tenant/identity` | Tenant administrator | Replace the settings (validated; vault references only); re-checks everyone against the group table; audited and emailed |
| `POST /v1/tenant/identity/test` | Tenant administrator | Plain-reason checks for the saved settings, or for the settings in the body without saving them |
| `POST /v1/tenant/identity/scim-token` | Tenant administrator | Create or rotate the SCIM token; returns it once |
| `POST /v1/tenant/identity/sync` | Tenant administrator | Run the pull sync now; `{"force": true}` confirms a held run |
| `GET /v1/tenant/identity/runs` | Tenant administrator | Sync runs, newest first (last 30) |
| `GET /v1/tenant/identity/people` | Tenant administrator | People the directory told OmniOps about, with level, roles, groups, sources and status |
| `POST /v1/auth/oidc/start` | Public | `{email}` or `{tenant}`: the address to send the person to, with state, nonce and PKCE |
| `POST /v1/auth/oidc/callback` | Public | `{state, code}`: verifies and answers with a session token |
| `/scim/v2/Users`, `/scim/v2/Users/{id}`, `/scim/v2/Groups`, `/scim/v2/Groups/{id}` | Per-tenant bearer token | SCIM 2.0 create, read, replace, patch, delete, list with filter |
| `GET /scim/v2/ServiceProviderConfig`, `GET /scim/v2/ResourceTypes` | Per-tenant bearer token | SCIM discovery |

### 15.2 Application endpoints (APP-001 to APP-022)

The full request and response shapes are in `docs/api-contract.md`. All JSON errors are `{ "error": { "code", "message" } }`.

| Method and path | Who | What |
|---|---|---|
| `POST /v1/auth/login` | Public | Email, password and realm; sets the session and CSRF cookies (APP-001) |
| `POST /v1/auth/logout`, `GET /v1/auth/sessions`, `DELETE /v1/auth/sessions/:id` | Signed in | Sign out; list and revoke own sessions (APP-002) |
| `POST /v1/auth/accept-invitation` | Public, with the invitation token | Create the first tenant super administrator (APP-012) |
| `GET /v1/me` | Signed in | The person, roles and permission summary (APP-003) |
| `GET /v1/platform/tenants`, `POST /v1/platform/tenants` | Platform sessions; create needs platform administrator or above | List tenants; create one with an invitation (APP-008, APP-012) |
| `GET /v1/systems`, `/v1/systems/:id`, `/v1/tiers/standard` | Any member | Systems with evaluated checks; the standard per tier (APP-015) |
| `GET/POST /v1/initiatives`, `POST /v1/initiatives/:id/delegate`, `advance`, `verify`, `GET /v1/program/rollup` | Member; changes by program.delegate, owner or program.confirm | The cost-reduction program (APP-016) |
| `GET/POST /v1/teams`, `POST /v1/teams/:id/confirm`, `GET /v1/people` | Member; edit by team.edit; confirm by team.confirm | Teams, data health, confirmation, people (APP-017) |
| `GET /v1/ownership`, `POST /v1/ownership/:systemId/confirm`, `assign` | Member; confirm by team.confirm; assign by team.edit | Ownership and tag coverage (APP-018) |
| `GET /v1/commitments`, `GET/POST /v1/cost-recommendations`, `POST /v1/cost-recommendations/:id/accept`, `defer`, `reject`, `create-initiative` | Member; decisions L3 or above; create-initiative by program.delegate | Commitment coverage and cost advice (APP-019) |
| `GET /v1/trends` | Any member | Monthly series from the tenant's own records (APP-020) |
| `GET /`, any non-API path, `GET /prototype/` | Public | The web app and the offline prototype (APP-004 to APP-006) |

## 16. Non-functional requirements

| ID | Requirement | Src |
|---|---|---|
| NFR-001 | **Performance** targets exist for inventory freshness, event-to-finding latency, dashboard response, search, graph traversal, run queue delay, job completion and drill-down latency, set per deployment profile and tenant size (DEC-10). | v3+v4 |
| NFR-002 | **Scalability:** stateless horizontal APIs, workload-specific workers, tenant-aware quotas, bounded graph traversals, partitioned analytics, per-connector concurrency. | v3+v4 |
| NFR-003 | **Reliability:** durable scheduling, checkpoint recovery, idempotent ingestion, replay, backpressure, dead-letter monitoring, graceful degradation. | v4 §13 |
| NFR-004 | **Accessibility:** WCAG 2.2 AA; keyboard operation; semantic tables; chart text alternatives; visible focus; colour-independent status; reduced motion. | v3+v4 |
| NFR-005 | **Responsive:** desktop-first; usable on tablet and mobile; tables become cards or scrollable grids with filters retained. | v3 §14 |
| NFR-006 | **Observability:** structured logs, metrics, traces, correlation IDs, queue lag, per-connector freshness, agent success, partial and failure rates, retry rates, model and tool errors, cost per run, evaluation quality. | v3+v4 |
| NFR-007 | **Recovery:** RPO and RTO per profile; tested restore, event replay, schedule recovery, checkpoint restoration, workflow continuation. | v3+v4 |
| NFR-008 | **Typography and legibility:** body text no smaller than 12px and primary data no smaller than 13px at default zoom; contrast meets WCAG 2.2 AA. | NEW |
| NFR-009 | **Restore order.** After a restore, the approvals, audit and savings ledgers are authoritative and restored first; evidence, then analytics, are rebuilt or replayed to match them. Pending approvals whose evidence cannot be proven after a restore are invalidated. | NEW |
| NFR-010 | **Light and dark themes.** Every colour is a design token. A dark set of tokens follows the device setting (`prefers-color-scheme: dark`) and a manual choice always wins (`data-theme="light"` or `"dark"`). Charts, meters, hatch patterns, pills, status colours, drawers, dialogs, tables and the chart tooltip work in both. Status is never shown by colour alone: every status pill has an icon and words, every status dot has words beside it, "unknown" is always hatched. Printing always uses the light set. | NEW |
| NFR-011 | **Theme choice.** A control in the top bar offers System, Light and Dark. System is the default. The choice is a menu that works by keyboard (arrow keys, Enter, Escape), is announced when it changes, takes effect at once without a reload, and is remembered in the browser. If the browser blocks storage the choice still works for the visit and nothing fails. No animation is added, so reduced motion is honoured. | NEW |
| NFR-012 | **Contrast in both themes.** Every text and background pair in the token set is at least 4.5:1 (3:1 for large text). Every control border, focus ring and chart mark that carries meaning is at least 3:1 against its surface. Where the fixed status palette cannot reach 3:1 on white (amber and orange fills) the fill has a darker edge and always sits beside an icon and words. The four series colours pass the palette validator (lightness, chroma, colour-blind separation, contrast) in light and in dark, and the green and red meter fills pass it as a pair. | NFR-004, NFR-008 |
| NFR-013 | **Screen reader structure.** Each screen has one banner, a labelled navigation, one main region and one level-1 heading; headings never skip a level; every button, link and field has a name that is unique in its context (a repeated "Open" or "Review" carries the row's name); every field has a label; tables have column headers with scope; drawers and dialogs have a role, a name, trap focus, close on Escape and return focus; status changes, toasts and search counts are announced from a live region that exists before the message. | NFR-004 |
| NFR-014 | **Phone width.** At 390 px wide no screen scrolls sideways as a page, no text is cut off or overlaps (including chart axis labels), every control is at least 24 by 24 px, and text is at least 12 px. A two-dimensional diagram (the topology map) may scroll inside its own panel and says so. | NFR-005, NFR-008 |
| NFR-015 | **Capacity and operations.** A connection pooler fronts the database; read replicas serve reports and exports when load needs them; managed backups with point-in-time recovery and a tested restore (NFR-007, NFR-009); metrics on slow queries, table growth and replication lag; per-tenant quotas (ARC-009). The order for relieving load is: tune queries and indexes, add read replicas, move time-series data to a columnar store, only then anything else. | NEW (user-directed) |
| NFR-016 | **No query without a tenant.** Every query the application issues names the tenant, so the database reads one of 32 hash partitions (and one month where time is given), never all of them. A list query that reads more than one hash partition fails the plan check in CI. | DBR-001, ARC-028 |
| NFR-017 | **A move is proved before it is used.** A tenant move switches only after row counts and checksums of every table match. The source copy is kept until confirmed. | DBR-014 |

## 17. Acceptance criteria

| ID | Criterion | Verifies |
|---|---|---|
| ACC-001 | A new tenant connects an authorized read-only source, runs initial discovery, sees resources with provenance, and receives incremental updates without duplicates. | INV-003, INV-005, EVD-001 |
| ACC-002 | Every connector and key data domain shows last collection, expected next run, observed source time, coverage and lag or error. A failed source is never shown as complete. | EVD-006, EVD-007 |
| ACC-003 | Schedules support timezone, pause, resume, on-demand run, retries, timeout, concurrency limits, audit and run history. | JOB-003, JOB-004 |
| ACC-004 | Every agent has scope, version, tool allowlist, service identity, budget, timeout and stop conditions. Unauthorized tools and cross-tenant access are denied server-side. | PRN-003, AGT-012, SAF-001 |
| ACC-005 | Agents cannot delete or mutate infrastructure, apply live policy, merge, deploy or roll back. PR creation is blocked until an eligible human approves the exact code-only change set. | PRN-005, ENG-004, SAF-005 |
| ACC-006 | L1/L2 stale mutations are denied. L3/L4/L5 can initiate. L5 approval is required. An L5 initiator cannot self-approve. Stale marking causes no asset mutation. Protect removes the asset from candidates and savings, records justification and suppresses scans until explicit unlock. | GOV-001 to GOV-006, ROL-008 |
| ACC-007 | Potential savings include only approved stale assets and are labelled estimates. No stale label creates realized savings. No agent writes realized savings. | FIN-002, FIN-005 |
| ACC-008 | Digests and notifications are configurable, link to permission-checked records, and respect quiet hours and recipient authorization at send and open time. | NTF-001, NTF-002 |
| ACC-009 | Dashboards support rearranging, add and remove, resize, filters, named views, defaults and reset to role defaults; permissions remain enforced; mandatory notices stay visible. | DSH-001 to DSH-003 |
| ACC-010 | Every chart has labels, units, legend, time context, accessible summary, keyboard controls and a drill-down that preserves filters. | CHT-001 to CHT-003 |
| ACC-011 | The Agent Operations Center exposes health, schedules, run history, freshness, findings, failures, usage and approvals. | AOC-001 to AOC-004 |
| ACC-012 | Run, schedule, agent-version, credential-scope, approval and delivery events are traceable by tenant and correlation ID. | SEC-006 |
| ACC-013 | SaaS and BYOC run from one codebase with documented differences in secrets, residency, upgrades, backup and supportability. | ARC-006 |
| ACC-014 | Automated tests cover the authorization matrix, separation of duties, approval expiry, idempotency, tenant isolation, stale and protect transitions, savings ledger correctness, AI action boundaries, connector replay and dashboard persistence. | GOV, FIN, SEC, SAF |
| ACC-015 | Usability benchmarks (MET-010, USE-009) are defined and measured on representative tasks before release. | USE-001 to USE-009 |
| ACC-016 | Discovery is incremental (rerun in ACC-017): first run reads everything; later runs read only after the watermark; failed runs do not advance it; late data and repeated reads create no duplicates; weekly full reconciliation detects removed assets. | JOB-011 to JOB-016 |
| ACC-017 | An authorized user can manually rerun a collector (retry, from a chosen time, or full read) with a required reason; the rerun is audited, read-only and de-duplicated; unauthorized users see why the action is unavailable; a rerun that changes evidence invalidates dependent pending approvals. | JOB-017 to JOB-019 |
| ACC-018 | After a failed run, logs are readable in the UI by authorized users with secrets redacted; retries follow the configured attempts and wait; access errors are not retried; the next scheduled run resumes from the last successful run's watermark with no gap and no duplicate; policy changes are audited. | JOB-020 to JOB-025 |
| ACC-019 | The inventory has one tab per asset type with type-specific columns; incidents, assets, sources and runs appear in data tables where every column sorts, every column filters, and search spans all columns; exports match the filtered rows; tables work by keyboard and on a phone-width screen. | INV-007, USE-010, USE-011 |
| ACC-020 | An administrator can define a new data type with source, fields, frequency, retry policy and retention; invalid field definitions and duplicate names are rejected with a clear message; the first run reads everything and later runs read only changes; the type opens as a data table and chart and can be added to a dashboard; non-administrators see why they cannot define one; every change is audited. | DAT-004 to DAT-010, UX-019 |
| ACC-021 | An administrator can define an asset type (for example Redis) with source, recognition rule, details, cost rule and stale eligibility; invalid details and duplicate names are rejected; the first discovery reads everything; the type gets its own tab (or appears in an existing one) with sortable, searchable columns; its assets appear in search and drawers; linked data shows on each asset and opens its asset; a type marked not eligible never enters stale review; every change is audited. | DAT-011 to DAT-014, INV-008 |
| ACC-022 | The recommended frequency and fastest safe interval are shown for every asset type and data type; an unsafe frequency is refused with a reason; a frequency change is audited and applies to the next run; under rate limiting a run slows, shows its wait and completes. | DAT-015, DAT-016 |
| ACC-023 | Schema changes follow the class rules: compatible changes apply and keep old records readable; breaking changes need an impact preview and L5 approval, create a new major version and delete nothing; dashboards and agents that cannot follow show "field deprecated"; pending approvals bound to changed evidence are invalidated. | DAT-017 to DAT-021 |
| ACC-024 | Every run record contains the facts in Appendix E; for a failed run the watermark is shown as not advanced; skew and late-record trends are visible; a tenant's retry storm does not delay another tenant's runs. | JOB-026 to JOB-028, ARC-009 |
| ACC-025 | Every acceptance criterion has a written test method, a named data set from Appendix G, and a pass threshold before release; the test-data catalogue in Appendix G is part of the release gate. | ACC-014 |
| ACC-026 | Three consecutive failures raise an alert and mark dependent views stale; full and incremental runs never overlap on one scope; a BYOC collector that is silent or out of version is shown with next steps; after a restore, approvals are consistent with the evidence they bound. | JOB-029, JOB-030, ARC-012, NFR-009 |
| ACC-027 | Each type shows configured and effective freshness with the reason; under rising load Balanced mode backs off in steps, coalesces events, defers full reconciliation, and returns to speed without oscillating; time-critical types are shed last; skipped reads are caught up with no gap; an event storm produces batches, lost events are repaired by the safety poll; a type missing its target raises an alert. | DAT-024 to DAT-028 |
| ACC-028 | A bulk upload shows a preview with create, update, unchanged and rejected counts before anything is written; a column for a discovered field is refused with a reason; blank cells change nothing and `[clear]` empties a managed field; a rejected row names its row, column and reason and can be downloaded; stop-on-error and apply-valid modes both work; the same file uploaded twice changes nothing; a batch is audited and can be undone; nothing changes until an L5 other than the uploader approves the previewed upload; a changed target forces a new preview and approval; sensitive fields can be submitted by L5 only; a later discovery merges with a manually registered asset without overwriting managed values. | DAT-029 to DAT-037 |
| ACC-029 | A change to an asset emails every L3+ member of that tenant and nobody else; a new approval request emails the initiator and every other L5; a decision emails the initiator and the decider; one email per person per event; a failing email provider does not fail the action and the failure is recorded; a replayed event sends nothing new; the message names the action, actor, time, asset and detail. | NTF-004 to NTF-009 |
| ACC-030 | Each tenant has exactly one super administrator and any number of tenant administrators; only a tenant administrator can read or change email settings; only the super administrator adds or removes administrators or transfers the role; the super administrator cannot be removed, only replaced in one step; only members of the tenant can be made administrators; an email setting containing a secret is refused; every change is audited and emailed to all administrators; one tenant's settings and administrators are invisible to another; level L5 alone gives no administration right. | ROL-009 to ROL-011, NTF-010, NTF-011 |
| ACC-031 | A person with L4 or above, or the mcp-dashboard-admin role, can register an MCP; a different mcp-dashboard-admin approves it; the submitter cannot; members see only approved entries; an approved MCP shows a copyable setting with a vault placeholder; a changed address, version, tools, data or credential reference sends it back to review and agents lose it; write tools are never given to agents; a blocked MCP is removed from agents at once; a secret in an entry is refused; another tenant sees nothing. | MCP-001 to MCP-010 |
| ACC-032 | One person can hold several named roles and each opens only its own functions; a role never raises the level; tenant-admin includes the mcp and data-import roles but not agent, audit or approval-rule roles; a tenant with a single L5 can start a stale request and another L5 or a tenant administrator decides it, never the initiator; a tenant administrator cannot decide a request started by an L3 or L4. | ROL-012, ROL-013, GOV-004 |
| ACC-033 | A person the identity source vouches for can read the product on first sign-in with no grant, at level L1 and with no named roles; they cannot change anything; a person the source does not know has no access; a tenant administrator can give a role to a colleague who has not signed in yet but not to someone the source does not know. | ROL-014, ROL-015 |
| ACC-034 | Every bulk upload submission, including refused ones, stores the original file with its check value, the preview, the step log and the decision; an auditor, a submitter and an approver can read the evidence and download it; nobody else can; the log shows each step in order; the file is stored byte for byte; the flow in UX-024 works with only a keyboard; the Approve button is disabled with a reason for the submitter. | DAT-038, DAT-039, UX-024 |
| ACC-035 | Quiet hours (including a window across midnight), a daily digest and in-app only hold or suppress asset-change email only; approval and tenant-settings emails are never held; held items are sent as one digest and then cleared; invalid settings are refused with a reason; email through Resend uses the vault key and records a failure rather than failing the action. | NTF-011, NTF-012 |
| ACC-036 | Each system shows a tier taken from its criticality; the scorecard lists exactly the criteria for that tier; a missing proof shows as unknown and the system does not meet the standard; a recovery test that missed its recovery time fails; the roll-up counts meeting, failing and unproven systems by tier and by criterion; a gap can be handed to an owner with a due date and the owner is emailed; runbook coverage shows with and in-date counts; a tenant administrator can change a limit after seeing the impact, and old scorecards keep their old standard. | TIR-001 to TIR-009 |
| ACC-037 | An L4 or above or a tenant administrator can hand out an initiative with an owner and a due date; a person below that cannot, and is told why; status moves in the allowed order only; a saving is verified only by an L5 who is not the owner, with a billing source and a measured amount; target and verified are never added to potential savings; overdue and by-team figures are correct; cancelled work is excluded from the target. | PRG-001 to PRG-008 |
| ACC-038 | The executive scorecard opens on an answer sentence that matches its figures; every figure drills to its detail; a gap or initiative can be handed out from the page within the person's permissions; the figures equal those on the Tier Compliance and Cost Program workspaces; the export matches what is shown; the page works at phone width and with a keyboard. | EXE-001 to EXE-003 |
| ACC-039 | About shows exactly nine tabs in the stated order; selecting each shows its panel and sets `aria-selected`; arrow keys, Home and End move between tabs; every tab has content from the PRD or repository; the Screens tab lists every workspace in the navigation; the Limits tab matches Appendix N; no horizontal scroll at 390 px width. | ABT-001 to ABT-008 |
| ACC-040 | The FAQ has at least 30 entries, each with source IDs; typing filters live and focus stays in the box; the count is announced; the demo tour visits 8 to 10 real screens, works by keyboard and closes with Escape; the assistant answers a question in each topic with a source and a button to the screen, says plainly that it has no answer to an unrelated question, and makes no network request. | HLP-001 to HLP-008 |
| ACC-041 | The scorecard heading numbers equal the tiles and the tables; changing the range changes every figure and the export; each of the four sections has a visual, a table view and a CSV; funnels never increase from one step to the next; covered ≤ detected ≤ incidents; implemented ≤ approved ≤ given; the definitions are on the page; the SAMPLE label is visible; no horizontal scroll at 390 px. | USG-001 to USG-012 |
| ACC-042 | The Why can't I do this? page lists exactly the actions that the permission check gates (22 in this build); for each demo person the Allowed count in the heading equals the number of rows marked Allowed; a person with L1 and no roles sees no row marked Allowed except, at most, Sometimes for withdrawing their own request. | ROL-012, Appendix F, Appendix H |
| ACC-043 | For every Not allowed row the reason equals the text the permission check returns for that person, and for every row the "who can" list equals the demo people for whom the check passes. No row relies on colour alone. | ACC-014 |
| ACC-044 | Switching person changes the heading, the roles list and the table without a page reload; the Allowed/Not allowed filter and the switch buttons are operable by keyboard; no horizontal scroll at 390 px. | UX-033 |
| ACC-045 | Coverage, utilization, uncovered steady spend and wasted commitment equal the sums of the family rows; steady spend uses the minimum, so a single high day never raises it; a recommendation is never larger than the uncovered steady spend; every recommendation shows assumptions, confidence, break-even and risk, and is labelled an estimate; estimates are never added to realized or verified savings; commitments ending within 90 days appear soonest first; expired recommendations cannot be decided. Domain tests cover each branch. | Appendix G: Spiky usage, Short history, Already covered, Over-committed, Expiring renewals, Estimate not realized |
| ACC-046 | Accepting needs L3 or above; rejecting needs a reason; deferring needs a later date; after accepting, "Create cost-program initiative" is enabled only for L4 or above or a tenant administrator, creates a proposed commitments initiative with no owner and the estimate as target, and links both ways; every decision is in the decision log and the audit log; the AI engineering review list is unchanged; the screen has no page errors and no horizontal scroll at 390 px. | Appendix G: Accept and hand out, Reject without reason, Low role |
| ACC-047 | The ownership heading, tiles and fix table agree (coverage = owned over total; unowned spend = sum of unowned costs). Filters by tier, team and missing tag change the table and the CSV. Assigning an owner at L4 or above raises coverage, adds an audit entry, and on a tiered system makes the Owner criterion pass on the Tier compliance scorecard; at L3 or below the button is disabled with its reason. An item with no owner is never counted as owned. No horizontal scroll at 390 px. | OWN-001 to OWN-012 |
| ACC-048 | Changing the range changes every chart, table and export; the last month equals the live figures on Tier compliance, Cost program and Ownership; each chart has its own axis, a table view and keyboard values; every arrow has words; the team table has no individual names and no ranking; every export states SAMPLE; no horizontal scroll at 390 px. | TRD-001 to TRD-010 |
| ACC-049 | **Executive digest.** Given the scenarios "Digest default off", "Digest content", "Digest scope", "Digest send once a week", "Digest failure" and "Digest tenant isolation" in Appendix G: preview works for every level and writes nothing; the send returns 403 to every non-administrator; each subscriber is mailed exactly once per ISO week; quiet hours do not hold it; a failing provider returns 200 with the failure recorded and the retry sends only the failed ones; another tenant's figures, people and decisions never appear. Covered by apps/api/test/digest.test.ts and packages/notify/test/executive-digest.test.ts. | NEW |
| ACC-050 | **Board pack.** Given the scenario "Board pack export" in Appendix G: the action opens a new window and downloads one .html file; printing it to PDF gives exactly one A4 landscape page; it contains the answer, six tiles, the three tables and the decisions; it shows SAMPLE DATA, the date and "Prepared from OmniOps AI"; it makes no external request; and it has no horizontal scroll at 390 px width. | NEW |
| ACC-051 | The People directory shows only work facts; each fact in the drawer names its source and last sync; missing facts read Unknown and sort last; a leaver still on a team is called out in the heading, the table and the drawer; level and roles agree with Admin and the drawer links to it; every table exports a CSV that says SAMPLE; no horizontal scroll at 390 px. | PPL-001 to PPL-014 |
| ACC-052 | Team data health reads "N problems across M teams" and N and M equal the open findings; each of the ten types is raised for the Appendix G cases and not for their negatives (unknown on-call, empty source, field not provided); proposing a merge changes nothing until approved, approval needs `team.edit` and writes one audit entry; a team lead (below L4) can confirm and correct only their own team, a team over 30 days since confirmation shows overdue, a never-confirmed team shows overdue with no day count; disabled fixes state the reason; the Executive scorecard is unchanged. | TEAM-001 to TEAM-016 |
| ACC-053 | A manual override survives every sync and is shown tagged with who, when and why; a source that later matches closes the override as confirmed at source; an override past its review date appears in the data health views; observed facts cannot be overridden; the Conflicts screen offers Correct at source only where a write grant exists, shows the exact change first, records queued, sent, confirmed or failed, and never writes without a person's choice; an infrastructure change is never offered. | SRC-001 to SRC-015 |
| ACC-054 | After `pnpm sample true` the tenant "Acme Demo" exists with 24 people at levels L1 to L5, one super administrator, two administrators and an auditor; five user-defined types with managed fields marked and one discovered field; 8 teams, 24 people, 48 systems, 96 cost lines and 14 initiatives; every record, type and person is labelled as sample data; and the nine uploads in the run list each have a stored file with its SHA-256, the options, the preview, the step log, the decision and the audit events. Every applied upload was submitted by one L5 and approved by a different L5; none was written any other way. | SMP-001, SMP-002, SMP-003, SMP-004 |
| ACC-055 | The run list shows two refused uploads: one naming a discovered column and one in stop-on-error mode with four rejected rows and a rejected-rows file that gives each row, column and reason. The same bad file in *apply the valid rows* mode applies ten rows and skips four; the corrected file creates four and leaves ten unchanged; an update file changes six systems and keeps before and after values. | SMP-004, SMP-005 |
| ACC-056 | `GET /v1/scorecard` answers every signed-in member of the tenant, including L1, and answers 401 to nobody signed in. Its Tier 0 and Tier 1 figures, its verified saving and target, its spend and budget and its overdue list equal what the domain functions give for the imported rows (3 initiatives past due in the sample). Approving an upload, and undoing one, changes it; submitting one does not. The executive digest preview for a sample-tenant member reports the same figures and never says "not reported". | SMP-006, SMP-007 |
| ACC-057 | Another tenant's members see an empty scorecard, none of the sample types, uploads or evidence, and a 404 for a sample upload; a bulk upload in another tenant does not change the sample tenant's scorecard; the sample tenant's digest contains no other tenant's figure. | SMP-007, ARC-007 |
| ACC-058 | `pnpm sample false` leaves no row of the sample tenant in any table and no `.sample/` folder, leaves every other tenant's rows as they were, and repeating it removes nothing more. `git status` after loading and after removing shows no sample data or generated file. | SMP-008 |
| ACC-059 | Every table in the tenant relational schema has `tenant_id` leading its primary key, row-level security enabled and forced, and the tenant policy for read and write. A schema test fails the build if a table lacks any of these. | ARC-016, ARC-011 |
| ACC-060 | With the application role, no tenant context returns zero rows; tenant A's context returns only A's rows and cannot insert or update a row for B; the audit table refuses UPDATE and DELETE. These run against a real PostgreSQL in CI and in the release gate. | ARC-016, ARC-017, SEC-006, ACC-018 |
| ACC-061 | Cross-tenant tests try reads and writes through every API, queue, cache key, graph query, object key, export and agent tool; every attempt is refused or returns nothing, and the attempt is audited. | ARC-011, ARC-017 |
| ACC-062 | After a restore of the Appendix G data set, approvals, audit and ledgers are restored and checked first; evidence and analytics are then replayed to match; an approval whose evidence cannot be proven is invalidated and shown with the reason; other tenants' data is unchanged. | ARC-021, NFR-009 |
| ACC-063 | Deleting a tenant key makes that tenant's object and columnar data unreadable while a different tenant's data stays readable and the audit hash still verifies; tenant export contains every record, file and audit entry; tenant delete leaves a deletion record and removes backups on schedule. | ARC-019, ARC-020, ARC-022, DEC-13 |
| ACC-064 | The About > Architecture tab shows the platform level, the per-tenant level, the isolation tiers and the built-versus-planned table; every diagram has a title, description and text labels, works in light and dark themes, has no horizontal page scroll at 390 px, and the built-versus-planned table matches this fragment and Appendix N. | ARC-013 to ARC-024, ABT-005 |
| ACC-065 | With the device set to dark and the choice on System, the app is dark; choosing Light makes it light, choosing Dark makes it dark whatever the device says, and choosing System returns to the device. Reloading keeps the choice. With storage blocked the choice still applies and no error appears. The toast "Colour theme: Dark." is announced and focus returns to the theme button. | NFR-010, NFR-011 |
| ACC-066 | In both themes, every token pair listed in the results below meets its ratio, and a scan of every text node on every screen (default view and every tab, at 1280 and 390 px) finds no text under 4.5:1 (3:1 for large text). | NFR-012, NFR-008 |
| ACC-067 | On every screen at 1280 and 390 px in both themes: one main, one banner, a labelled navigation, one h1, no heading level skipped, no unnamed control, no unlabelled field, no `th` without scope, no `tabindex` above 0, no broken `aria-labelledby` or `aria-controls`, no duplicate id. | NFR-013 |
| ACC-068 | Every focusable element shows a focus indicator (computed outline) in both themes. A drawer, a dialog and the search palette each: have role dialog, aria-modal and a name; move focus in; keep Tab and Shift+Tab inside; close on Escape; return focus to what opened them. | NFR-013, NFR-004 |
| ACC-069 | With the keyboard only: switch theme, open an asset drawer, open and leave the approval dialog, open the Hand out drawer, open the search palette and hear the result count, filter a table and hear the row count, run the demo tour to step 2 and close it with Escape, ask the help assistant a question and find the reply in the live log. | NFR-011, NFR-013 |
| ACC-070 | At 390 px, light and dark, no screen scrolls sideways, no text is clipped, no two chart labels overlap, and every control is 24 px or more (the clickable bar segments in a stacked bar are mouse-only; the legend rows below them are the keyboard and touch controls). | NFR-014 |
| ACC-071 | Given the scenarios "Settings refused", "Settings saved and announced", "Domain claimed twice" and "Administrator group needs super administrator" in Appendix G: only a tenant administrator reads or saves the settings (403 `NEEDS_TENANT_ADMIN` for L5 and every other person); a field that looks like a secret or a value that is not a vault reference is a 422 with a plain reason and saves nothing; a saved change is audited and emailed to every tenant administrator and the super administrator and to nobody in another tenant; the audit text contains no credential reference; Test connection reports one plain line per check and never the secret. | IDN-001 to IDN-004, IDN-012 |
| ACC-072 | Given the scenarios "SSO sign-in", "SSO bad signature", "SSO wrong audience", "SSO expired token", "SSO replayed state", "SSO nonce from another attempt", "SSO wrong domain", "SSO unverified email" and "SSO secret missing" in Appendix G: a correct sign-in answers with a session that reads at once; each failure is refused with its own code and plain reason and creates nobody; RS256 and ES256 both work; `none` and shared-secret tokens are refused; the state works once and expires after 10 minutes. | IDN-005, IDN-006 |
| ACC-073 | Given "Viewer on first sight" and "Group table": a person no group mentions is L1 with no roles and can read but changes nothing; the highest level and the union of roles of their groups apply; the super administrator role is refused as a group row; with the development login off, the `x-principal` header is ignored and only a signed session works. | IDN-003, IDN-005, ROL-014 |
| ACC-074 | Given "SCIM token shown once", "SCIM create find patch" and "SCIM groups": the token is shown once and only its hash is stored; the old token fails the moment a new one is made; create answers 201 and a repeat 409; the filter, paging, replace, the Entra and Okta patch shapes, delete and group membership behave as in IDN-007; a person outside the allowed domains is refused; SCIM answers 403 when the tenant did not choose it. | IDN-007 |
| ACC-075 | Given "Leaver at once", "Leaver super administrator" and "Leaver after sign-in": a person set inactive by SCIM, deleted, or missing from a sync is refused on their next request even with an unexpired session, holds no named role, cannot sign in again, stays in the audit trail, and one email to every tenant administrator and the super administrator names them and their removed roles; the super administrator keeps the recorded role and the email says it needs a hand-over. | IDN-008, ROL-015 |
| ACC-076 | Given "Hand-given role survives" and "Group table changed": a role a group gave goes when the group does; a role a tenant administrator gave by hand stays; signing in again with the same groups writes no access change; changing the table re-checks every active person. | IDN-010 |
| ACC-077 | Given "Sync idempotent", "Sync changes and leavers", "Sync failed read", "Sync empty answer", "Sync leaver brake" and "Sync overlap": the mappers produce the expected people from the Okta, Graph and Google fixtures (guests left out, suspended people inactive); a second run changes nothing and writes no audit; a failed run changes nothing and leaves the watermark where it was; an empty answer and a run that would remove more than 25% are held until confirmed; two runs never overlap; only the last 30 runs are kept; a due source runs by itself. No test touches the network. | IDN-009 |
| ACC-078 | Given "SCIM tenant isolation" and "Settings tenant isolation": a second tenant's token sees none of the first tenant's people or groups and cannot change them; the same user name in two tenants is two people; a leaver in one tenant emails nobody in the other; one tenant's administrator never reads the other's people; the prototype tab is for tenant administrators, labelled SAMPLE, and each disabled action says why. | IDN-011, IDN-013, ARC-007 |
| ACC-079 | Given "Tenant user opens console route": every tenant user (L1 to L5, tenant administrator, tenant super administrator) who opens a console address sees "This page is not available to your role", no console content in the page or title, and `platform.*` actions return a reason; tenant navigation, search and menus never name the console. | PLT-003, PLT-007 |
| ACC-080 | Given "Operator sees no tenant data": on every console screen, for each platform role, no asset name, tenant person name, evidence or approval appears; tenant screens show "not available in the Operator console"; console search returns no assets; console exports write only to the platform audit. | PLT-005, PLT-006, PLT-027 |
| ACC-081 | Given "Platform role matrix": each platform action in Appendix F is allowed or refused for each role exactly as listed, every refusal carries a reason naming the needed role, and the same refusal happens when the action is called directly. There is exactly one platform super administrator. | PLT-002, PLT-004, PLT-012 |
| ACC-082 | Given "Support access needs the tenant": a request stays pending, no operator can approve it, only the tenant super administrator's decision starts the time box, the grant never exceeds 4 hours, expires on its own, and every step appears in the platform audit. | PLT-021 to PLT-023, PLT-025 |
| ACC-083 | Given "Suspend and resume", "Move to dedicated database" and "Offboard with crypto-erase": the dialogs say what is and is not done; data is untouched by suspension; the old database copy is kept until confirmed; a deletion needs a suspended tenant, the typed tenant id and a second, different platform administrator; the deletion record and audit hash remain. | PLT-016 to PLT-019, PLT-030 |
| ACC-084 | Given "Console accessibility and phone": every console screen has one h1 that states the answer, works by keyboard, has status in text as well as colour, works in light and dark, and has no horizontal page scroll at 1280 px and 390 px; the existing 36 tenant screens still pass the same check. | PLT-029, NFR-010 to NFR-014 |
| ACC-089 | Given "Empty tenant context", "Pooled isolation" and "Appended history" in Appendix G, run against PostgreSQL 16: every table of the schema, found from the catalog, carries `tenant_id`, is partitioned, has forced row-level security and the tenant policy; a role in tenant A's context sees none of tenant B's rows in any table and exactly its own; with no or empty context it sees none; it cannot insert for tenant B and cannot update or delete audit; the application role holds no privilege on any partition; the plan of a query naming the tenant reads one hash partition. | DBR-001, DBR-002, DBR-012, DBR-020 |
| ACC-090 | Given "Unknown tenant", "Suspended tenant", "Registry holds a connection string" and "Reference not set up": the router refuses each with its own code and a plain reason; a suspended tenant's data is intact after resume; a handler given storage for one tenant cannot read or write another's. | DBR-004, DBR-005, DBR-006, DBR-017 |
| ACC-091 | Given "Tenant move verified", "Tenant move mismatch", "Source kept until confirmed" and "Move reverted": after a move every table has the same count and checksum at the destination; nobody can use the tenant during the copy; a mismatch switches nothing and removes the partial copy; the source stays until confirmed; a revert brings back changes made since; every step is in the platform audit. | DBR-014, DBR-015, NFR-017 |
| ACC-092 | Given "Own partition for a large tenant" and "Offboard pooled tenant", run against PostgreSQL 16: the tenant's rows are in a partition of their own with no row lost and other tenants untouched, also for month-split tables and for a second tenant in the same bucket; offboarding is refused unless the registry says offboarding; afterwards the tenant has no rows in any table, its partitions are dropped, platform audit holds a deletion record with the audit digest and the key reference, and the append-only guard is back on. | DBR-012, DBR-013, DBR-016 |
| ACC-093 | Given the Storage contract suite: the same tests pass on SQLite and, in CI, on PostgreSQL as the non-owner application role; a unit test with a recording fake driver shows every PostgreSQL statement runs inside a transaction that sets the tenant first and names the tenant. | DBR-007, DBR-008, ARC-025 |
| ACC-094 | A tenant user cannot open any Commercial screen: each shows "not available to your role" with no commercial figures, and tenant search lists none of them. | Tenant user opens a Commercial screen |
| ACC-095 | The calculator shows no price for a plan and hosting combination the plan does not offer, and states which combinations it does. Every price view shows who looks after the data for the chosen hosting choice. | Starter with Customer-hosted |
| ACC-096 | A discount above the threshold cannot be downloaded until a second platform administrator approves; the asker cannot approve; above the cap is refused. | Discount 15% |
| ACC-097 | The funnel numbers equal the counts of the queue's own records, and service and build requests are not counted as leads or as MRR. | Funnel recomputed |
| ACC-098 | Convert to tenant opens Create tenant filled from the request; the request becomes Converted and an onboarding checklist exists once the tenant exists. | Convert a qualified trial |
| ACC-099 | MRR and ARR equal the sum computed from the subscriptions; Customer-hosted usage shows Not measured; no card or bank field exists on any screen. | Subscriptions tiles |
| ACC-100 | An erase step completes only with two different platform administrators and only after the export is delivered and access is removed. | Two-person erase |
| ACC-101 | A ticket's first-reply target follows the customer's plan and priority; the data-access button is disabled for a Customer-hosted tenant and opens the console's Support access request otherwise. | Support clock |
| ACC-102 | A block with a placeholder marker or a flagged claim cannot be sent for review or published; the author cannot publish their own block; every empty case-study slot stays empty. | Claim checker; Content publish |
| ACC-103 | Given the scenario "Licence expiry flags" in Appendix G, the headline count and value equal the active licences 0 to 90 days out; each licence shows the one flag of LIC-003 with an icon and words; cancel-by equals renewal minus notice. | Playwright |
| ACC-104 | Given "Renewal link rules", an https link renders as a plain `a` with `target=_blank` and `rel="noopener noreferrer"`; an http or empty address renders a disabled button with a reason; the OmniOps row opens the in-app request and writes a `renewal` request. | Playwright |
| ACC-105 | Given "Licence actions", Mark renewed moves the renewal date to start plus term and records the price change and an audit entry; Not renewing needs a reason; Add to cost program creates exactly one initiative of kind other, status proposed; Assign owner refuses below L4 without the administrator role. | Playwright |
| ACC-106 | Given "Licence suggestions", the cost recommendation queue contains kind `licence` records with an Estimate label, assumptions, confidence and expiry; none is added to realized savings or the program target; no suggestion uses a figure from outside the sample record. | Playwright, review |
| ACC-107 | Given "Renew or replace comparison" for each of the four decision types, totals equal one-off plus running cost per LIC-014 for 1 and 3 years; the answer names the baseline when it is cheapest; the disclosure is visible; editing a figure updates totals without losing focus. | Playwright |
| ACC-108 | Given "Proof of concept request" and "Build request", an invalid form shows errors and writes nothing; a valid one writes one `D.serviceRequests` record of kind `poc` or `build` with decisionType, indicative range, status `new` and an audit entry, and the requester sees its status; nothing is sent externally. | Playwright |

## 18. Release approach

Proposed sequence (v3.0 §17, extended; the minimum viable first release is DEC-14):

1. Domain model and authorization invariants (roles, scopes, approval and stale state machines).
2. Connector framework, inventory, evidence, freshness.
3. Governance and approval engine, audit.
4. Job and agent runtime, Agent Operations Center, notifications.
5. Analytics and FinOps, savings ledgers.
6. AI engineering review with human-gated PR flow.
7. Dashboard customization and role-aware defaults.
8. SaaS and BYOC packaging, hardening, recovery testing.

**Release 1 content (8 Dec 2026).** The first release delivers the cost-reduction program, tier compliance with runbooks, and the executive scorecard (section 6A), together with the estate, FinOps, stale governance, approvals and the platform capabilities already specified. Section 6B lists what is deliberately left for later releases.

**Verification:** contract tests; authorization and property tests; workflow replay; connector simulators; synthetic tenant data; accessibility checks; responsive browser testing; usability testing against MET-010; threat modeling. Demo data stays labelled SAMPLE.

## 19. Decision register

On 7 Dec 2026 the product owner asked that decisions be taken wherever needed and only conflicts be flagged. Each item below is therefore **Decided (provisional)**: the default was adopted so work can proceed, and it is confirmed at sign-off (DOC-005). Three conflicts were flagged and confirmed by the product owner on 7 Dec (DEC-05, DEC-14, DEC-17).

| ID | Decision | Decision taken | Status | Needed by |
|---|---|---|---|---|
| DEC-01 | Who may unlock a protected asset | L5, with justification; the asset owner is notified; audited | Decided | Phase 3 |
| DEC-02 | L3 versus L4, and L1 versus L2 | Keep five tiers with the matrix in Appendix F: L1 view; L2 view and request; L3 initiate and protect in own scope; L4 the same across business units and manage schedules; L5 approve and administer | Decided | Phase 1 |
| DEC-03 | Minimum role for PR creation, merge, deployment approval | PR request: L2 and above. PR approval: the customer's repository rule. Merge: repository rule only. Deployment approval: the customer's CI/CD environment rule. OmniOps never substitutes its own role for these | Decided | Phase 6 |
| DEC-04 | Recorded deployment approval gate | OmniOps records a human gate bound to the release artifact. It mirrors and never replaces CI/CD rules (ENG-006) | Decided | Phase 6 |
| DEC-05 | Single-L5 tenants | A tenant may have a single L5. An L5-initiated request is decided by another L5 or a tenant administrator (GOV-004) | Decided. Changed 7 Dec on the product owner's instruction; replaces the earlier "appoint an alternate L5" rule | Phase 3 |
| DEC-06 | Decommissioning | External human process; billing evidence imported; OmniOps never executes it | Decided | Phase 5 |
| DEC-07 | Connector priority | Release 1: AWS, Azure, GCP, Kubernetes, GitHub and GitLab, Prometheus and Datadog, Kafka, Jira and PagerDuty, CI/CD. Release 2: log sources (Splunk and similar), cost lines beyond cloud billing, user-defined sources | Decided | Phase 2 |
| DEC-08 | Notification channels | **Email by default** for everyone with an address, plus in-app; approval emails cannot be switched off; quiet hours and digests for informational topics only (NTF-004) | Decided. Changed 7 Dec on the product owner's instruction; replaces the earlier opt-in default | Phase 1 |
| DEC-09 | Model provider and processing | Provider-agnostic model gateway; processing in the tenant's region; customer data is never used to train models; customer-hosted model for self-hosted and BYOC; with no model reachable, all non-AI features keep working | Decided | Phase 4 |
| DEC-10 | Reference scale, SLOs, retention, RPO and RTO | Assumptions to validate with design partners: large tenant 100,000 to 1,000,000 assets; dashboard p95 under 2 s; search p95 under 1 s; event to finding under 5 min; inventory freshness 15 min for priority families; RPO 15 min; RTO 4 h; evidence 400 days; audit 7 years; logs 30 days default | Decided (assumed) | Phase 1 |
| DEC-11 | Tenancy isolation model | Multi-tenant shared plane with data-layer isolation (ARC-007, ARC-009 to 011); dedicated tier optional; BYOC strictest | Decided by product owner | Phase 1 |
| DEC-12 | Dashboard sharing | Personal, team and admin-published, all with permission checks | Decided | Phase 7 |
| DEC-13 | Evidence deletion | Crypto-erase per tenant key, with the audit hash retained | Decided | Phase 2 |
| DEC-14 | First release scope | Phases 1 to 3, read-only dashboards, built-in types running on the catalog model, and user-defined asset types (DAT-012). User-defined data types such as logs (DAT-004) follow in release 2 | Decided. Conflict confirmed by product owner 7 Dec: release 2 for user-defined data types | Now |
| DEC-15 | Who may define data types and asset types; quotas | Administrators (L5); quotas by tenant tier (DAT-008, ARC-009) | Decided | Phase 2 |
| DEC-16 | Storage by kind of data | Relational (PostgreSQL) for assets, incidents, records, approvals and ledgers; columnar store (ClickHouse) for logs, metrics, costs and trends; graph store for relationships; object storage for evidence and raw payloads; the catalog is the metadata layer over all of them (ARC-008) | Decided | Phase 1 |
| DEC-17 | Change events for BYOC collectors | Collectors pull from a customer-side event feed or relay; no inbound webhooks to the customer network (ARC-012). Real time versus near real time is balanced adaptively from load (DAT-024 to DAT-028) | Decided. Conflict confirmed by product owner 7 Dec; balance rule added | Phase 2 |
| DEC-18 | Bulk upload scope | Excel/CSV upload edits **managed fields only**, matches by identity key, previews first, needs L5 approval before it changes anything, is audited and undoable; discovered fields stay owned by the source (DAT-030). Creates become manually registered assets | Decided (provisional). Conflict to confirm: should a spreadsheet ever be allowed to override a discovered value? Default is no | Phase 1 |
| DEC-19 | Tenant administration roles | One super administrator and many tenant administrators per tenant, separate from L1 to L5 (ROL-009). Email provider is a per-tenant setting with vault references only (NTF-011). Tenant settings no longer belong to L5 by level | Decided (provisional). Conflict to confirm: Appendix F gave "change tenant settings" to L4 and L5; it now needs the tenant administrator role. Schedules stay with L4 and L5 | Phase 1 |
| DEC-20 | Roles per tenant | One level plus any number of named roles. Eight exist (ROL-012). No further roles are added now; each page that needs an administrator gets one named role: mcp-dashboard-admin for the MCP repository, data-import-admin for bulk upload (section 3.3). Everyone is a viewer by default (ROL-014) | Decided 7 Dec 2026 by the product owner | Phase 1 |
| DEC-21 | Backend technology | TypeScript on Node for the packages and the API; FastAPI is dropped from the candidates (ARC-004). ADR-0002 accepted | Decided 7 Dec 2026 by the product owner | Phase 1 |
| DEC-22 | Where people come from | The organisation's own directory: SSO claims, SCIM, Microsoft Entra ID or Teams through Microsoft Graph, Google Workspace or Okta. Everyone found is a viewer by default (ROL-014, ROL-015) | Decided 7 Dec 2026 | Phase 1 |
| DEC-23 | Email provider | Resend as the first real provider: the most widely used developer email service with a free plan (3,000 emails a month at the time of writing), sent over HTTPS with no mail server. Amazon SES and SMTP follow when a customer needs them. The key is a vault reference | Decided 7 Dec 2026 (product owner: pick the most popular free one) | Phase 1 |
| DEC-24 | Where the API runs | Railway for the development and test deployment of the API (a container with a volume for the database file, variables for secrets). GitHub Pages keeps serving the prototype. Production hosting is decided with the first customer (ARC-006) | Decided 7 Dec 2026 (product owner suggested Railway) | Phase 1 |
| DEC-25 | Traceability matrix from the v3 and v4 PDFs (QA-3) | **Not needed.** This document is the single source and states every requirement in full; the archived PDFs are history only. A line-by-line matrix would only prove what the Master already says. Withdrawn from the open items | Decided 7 Dec 2026 on the product owner's question "is it needed?" and the recommendation of the review | Closed |
| DEC-26 | Tiers and the first standard | Tier 0 to Tier 3 are taken from the existing Criticality values (Critical, High, Medium, Low). The first standard is an **internal** checklist per tier (TIR-002); no external framework in release 1 | Decided 8 Dec 2026 (product owner confirmed; recommendation adopted) | Phase 1 |
| DEC-27 | What executives need beyond release 1 | Recorded as future items FUT-001 to FUT-013 in section 6B, not in release 1 | Decided 8 Dec 2026 by the product owner | Now |
| DEC-28 | First external framework | **SOC 2** (Trust Services Criteria), the most requested by customers of software products; **ISO 27001** second. Controls are mapped to criteria when FUT-013 is scheduled | Decided 8 Dec 2026 by the product owner (most popular one) | When FUT-013 is scheduled |
| DEC-29 | Where team and people facts come from | OmniOps is the reconciled view, not the system of record: the identity provider owns people, directory groups own membership, the service catalog owns ownership, cost centre and structure, PagerDuty owns on-call. When sources disagree the preferred source per field wins (TEAM-012) unless a manual override exists (DEC-30). Work facts only (PPL-002). Team leads confirm monthly (TEAM-014). Duplicate teams are judged by shared members over the union at 80% | Decided (provisional) 8 Dec 2026 | Phase 1 |
| DEC-30 | Manual overrides versus sync | Every correction a person makes is a manual override that takes preference over sync, for descriptive fields only; the source value stays visible and the override retires itself when the source matches (SRC-002 to SRC-008). Amends DAT-030 and DAT-036 | Decided 8 Dec 2026 by the product owner | Phase 1 |
| DEC-31 | Correction at source | The Conflicts screen asks whether to correct at the source whenever OmniOps can (write grant), otherwise offers a ticket or pull request, otherwise only keep or accept. Descriptive data only, never infrastructure (SRC-009 to SRC-015). Built in release 1.2 | Decided 8 Dec 2026 by the product owner | Release 1.2 |
| DEC-32 | Provenance on every fact | Every fact shows its source, last confirmation and any disagreement (SRC-001) | Decided 8 Dec 2026 | Release 1.2 |
| DEC-33 | Cost recommendations are separate from engineering review | Commitment and other cost advice has its own queue, record and statuses (CMT-008); the AI engineering review screen holds engineering recommendations only | Decided 8 Dec 2026 by the product owner | Phase 1 |
| DEC-34 | Break-even model for commitments | Cash paid on the commitment compared with on-demand cost for the same usage (CMT-007) | Decided (provisional); product owner to confirm | Phase 1 |
| DEC-35 | Where sign-in and directory are configured | **Per tenant.** Each organisation sets its own OIDC settings, directory source, SCIM token and group table (IDN-001 to IDN-014). SAML is stored but cannot sign anyone in yet. Amends DEC-22 (where people come from) | Decided 8 Dec 2026 by the product owner |
| DEC-36 | Database | PostgreSQL is the system of record; SQLite only for local runs and tests; other stores only on measured need (ARC-025) | Decided (provisional) 8 Dec 2026; product owner prefers PostgreSQL, hybrid only when needed | Release 1.2 |
| DEC-37 | How asset attributes are stored | Three layers: core columns, one attribute row per attribute per source, and an effective view (ARC-026). Not NoSQL | Decided (provisional) 8 Dec 2026, from the product owner's one-row-per-attribute proposal refined to keep screens fast | Release 1.2 |
| DEC-38 | Tenancy in the database | Shared schema with row-level security by default; dedicated database as an option (ARC-027) | Decided (provisional) 8 Dec 2026. Amended by DEC-40 | Release 1.2 |
| DEC-39 | Two audiences | OmniOps has two audiences with separate sign-ins: **operators** (platform super administrator, platform administrators, platform support) use the **Operator console** and see platform-level facts only; **everyone else** uses the tenant app. Platform roles are separate from tenant roles and never granted by a tenant. Tenant data is reachable by operators only through a tenant-approved, time-boxed, scoped, audited support session (ARC-010). Offboarding and moves to a dedicated database are platform super administrator actions with a second person where data is destroyed. | Decided by the product owner | Release 1.2 |
| DEC-40 | Database topology | **Partition every table by tenant, and allow a separate database per tenant.** In the shared database every table is hash-partitioned by tenant (32 partitions) under forced row-level security. Pooled (shared, partitioned) is the default. A dedicated database is a per-tenant tier chosen in the tenant registry. Routing through a registry and a storage router exists from day one, so a pooled tenant and a dedicated tenant run the same code and a tenant can be moved between databases without a code change. **Amends DEC-38**: DEC-38 said "shared schema by default, dedicated database as an option"; DEC-40 keeps that default, adds partitioning of every table, and builds the routing now instead of when the first customer asks. Own-cloud (BYOC, ARC-006) is a third tier of the same registry. | Decided by product owner 8 Dec 2026 | Release 1.2 |
| DEC-41 | Customers choose where their data is hosted, and the price follows the choice | Three hosting choices: **Pooled** (shared, partitioned, ARC-007), **Dedicated database** (ARC-018 tier 2) and **Customer-hosted (BYOC)** (ARC-006, ARC-012). Each plan offers a defined subset of the choices. Price numbers are set by the product owner and are placeholders in the prototype. | Decided 8 Dec 2026 by the product owner | Release 1.2 |
| DEC-42 | Shared responsibility | If the customer chooses to own their data (BYOC), the customer operates and backs up the data plane. OmniOps does not monitor the customer's data. OmniOps still runs the control plane, the licence and version heartbeat, security advisories and upgrade packages, and sees collector health only with the customer's consent (ARC-012). The table in section B is part of the contract text. | Decided 8 Dec 2026 by the product owner | Release 1.2 |
| DEC-43 | Sell advice, proofs of concept and builds openly | OmniOps offers paid proof-of-concept and build services as an alternative to renewing or buying a third-party product, with a visible disclosure, an honest answer when renewing is cheaper, no outside prices or benchmarks, every range marked indicative and no work before sales agrees in writing (LIC-015, LIC-016, LIC-018 to LIC-020). Alternatives considered: hiding the offer; presenting it as a recommendation | Proposed 8 Dec 2026 by the product owner's request; needs sign-off from product owner and sales | Release 1.2 |

## 20. Document governance

| ID | Rule |
|---|---|
| DOC-001 | This file is the living master. Changes go through pull request with a change-log entry (version, date, status, summary, approval state). |
| DOC-002 | Approved releases are tagged (`prd-vX.Y`). Tags are immutable. Prior PDFs stay in `docs/prd/archive/` unchanged. |
| DOC-003 | Requirement IDs are stable and never reused. Withdrawn requirements remain, marked `Withdrawn`. |
| DOC-004 | Every design document (architecture, HLD, LLD, specifications, agentic operations, prototype notes) states version, status, owners, assumptions, dependencies, open decisions and the requirement IDs it implements. |
| DOC-005 | A requirement tagged `NEW` is a proposal until approved; approval changes its Src to `v5`. |
| DOC-006 | Filenames carry the same version as the document header. |
| DOC-007 | Prototype assets live under `prototype/` and are explicitly non-production and none of their code is reused; the production frontend is a separate application after approval. |
| DOC-008 | Private PRDs and architecture documents MUST NOT be exposed through public hosting (for example GitHub Pages) unintentionally. |
| DOC-009 | **This document is self-contained.** Every requirement, decision, rule, table, role, status and open question lives here in full. Supporting documents may illustrate or elaborate, but no requirement or decision may exist only in one. When a conversation or review produces a decision, it is written here in the same change that records it elsewhere. | NEW |
| DOC-010 | **Four-step review before every commit.** Before any commit, the change goes through four review steps and every comment is fixed before the commit is made: (1) **Requirements and documents**: the change matches this document; new behaviour has requirement IDs here; this document, the version, the change log, the role and notification appendices, and the prototype notes are updated in the same change; no document depends on another to be understood (DOC-009). (2) **Code correctness and security**: authorization is decided on the server; tenant isolation holds; no secret or credential is stored or logged; input is validated; errors say what to do; no sample data in the pushed repository. (3) **Tests and checks**: all tests pass; coverage meets the gate; typecheck and the requirement trace check pass; new behaviour has tests that would fail without it. (4) **Experience**: the prototype and any screen follow the usability rules (USE-001 to USE-012) and accessibility (NFR-004, NFR-008); every disabled action says why; the prototype is rebuilt and checked in a browser, and it, the Git repository and the project documents are in step. The results are listed in the commit message. | NEW (user-directed) |

### Change log

| Version | Date | Status | Summary |
|---|---|---|---|
| 3.0 | 1 Dec 2026 | Archived | Product and governance baseline |
| 4.0 | 1 Dec 2026 | Archived | Agent-driven discovery and continuous intelligence |
| 5.0-draft | 3 Dec 2026 | Draft | Consolidated master; stable IDs; conflicts resolved; usability requirements; decision register |
| 5.0-draft.2 | 7 Dec 2026 | Draft | Incremental discovery, rerun, logs and retry (JOB-011 to 025); data tables (USE-010 to 012); user-defined data types (DAT-004 to 010, UX-019, ACC-020, DEC-15) |
| 5.0-draft.3 | 7 Dec 2026 | Draft | Bulk upload from Excel and CSV for managed fields (DAT-029 to 037, ACC-028, DEC-18, authorization row) |
| 5.0-draft.4 | 7 Dec 2026 | Draft | Email by default; notifications for asset changes (L3+) and approvals (initiator and approver) (NTF-004 to 009, ACC-029); DEC-08 changed |
| 5.0-draft.5 | 7 Dec 2026 | Draft | Tenant super administrator and tenant administrators; per-tenant email settings (ROL-009 to 011, NTF-010, NTF-011, ACC-030, DEC-19) |
| 5.0-draft.6 | 7 Dec 2026 | Draft | MCP repository (MCP-001 to 010, UX-020, ACC-031); several roles per person (ROL-012, ROL-013, ACC-032); single L5 allowed with decision by another L5 or tenant administrator (GOV-004, DEC-05 changed); DEC-20 |
| 5.0-draft.7 | 7 Dec 2026 | Draft | Everyone is a viewer by default and people come from the organisation's directory (ROL-014, ROL-015); Bulk Uploads workspace with the approval flow (UX-024, DAT-039) and evidence for every run (DAT-038); quiet hours, digests, in-app only (NTF-012); Resend email provider (NTF-011); four-step review before every commit (DOC-010); decisions DEC-20 closed, DEC-21 to DEC-25; ACC-033 to ACC-035 |
| 5.0-draft.8 | 8 Dec 2026 | Draft | Service tiers, standards, runbooks and the cost-reduction program (TIR-001 to 010, PRG-001 to 008, EXE-001 to 003, UX-025 to 027, ACC-036 to 038); terms glossary (2.1); future releases recorded (FUT-001 to 013); DEC-26 to DEC-28 |
| 5.0-draft.9 | 8 Dec 2026 | Draft | Support group: About with nine tabs and Help with searchable FAQ, demo tour and help assistant; the OmniOps scorecard on the tool's own results over time (ABT-001 to 008, HLP-001 to 008, USG-001 to 012, UX-028 to 030, ACC-039 to 041) |
| 5.0-draft.10 | 8 Dec 2026 | Draft | Release 1.1: commitment coverage and cost recommendations (CMT), ownership and tagging (OWN), trends and team views (TRD), People and Teams (PPL, TEAM), weekly executive digest and board pack (DIG, BRD), help pack with guides, glossary, access explainer, feedback (HLP-009 on, GLS). Section 6D plans source of truth, manual overrides and correction at source (SRC); decisions DEC-29 to DEC-34; FUT-014 to FUT-018 |
| 5.0-draft.11 | 8 Dec 2026 | Draft | Dark mode and accessibility pass (NFR-010 to 014, Appendix O); sample tenant built through bulk upload and server-side scorecard (SMP-001 to 008); per-tenant SSO, SCIM and directory sync (IDN-001 to 014, DEC-35); data architecture for the platform and each tenant (ARC-013 to 028, section 14.1); PostgreSQL as system of record and the three-layer attribute model (DEC-36 to 38); SOC 2 chosen first (DEC-28) |
| 5.0-draft.12 | 8 Dec 2026 | Draft | Two audiences: Operator console for OmniOps staff with separate platform roles and sign-in (PLT-001 to 030, DEC-39); Commercial screens: plans, hosting choice priced, signups and requests, subscriptions, onboarding and offboarding, support, marketing content with claim rules (COM-001 to 040, DEC-41, DEC-42); database partitioned by tenant with a registry and router and an optional dedicated database (DBR-001 to 022, NFR-016, NFR-017, DEC-40); Licences and Renew or replace decision advisor with paid proof of concept and build offer (LIC-001 to 024, DEC-43); FUT-009 built |
| 5.0-draft.13 | 11 Dec 2026 | Draft | Release 1.2 step one, the PostgreSQL cutover: the API's request handlers and the identity, SCIM, sync, scorecard and sample-data code use the asynchronous storage interface obtained once per request from the router (DBR-004, DBR-007); `DATABASE_URL` selects PostgreSQL, `OMNIOPS_DB` keeps SQLite; refusals for unknown, suspended and offboarding tenants are plain 4xx answers (DBR-006, DBR-017); DBR-021 status, section 14.1, Appendix N and 6D.1 updated |
| 5.0-draft.14 | 23 Dec 2026 | Draft | The integrated, signed-in application: password sign-in with signed HttpOnly cookie sessions, CSRF, throttling and lockout, platform realm separation (SEC-009 to SEC-015); hosting of the web app and the offline prototype, test accounts, bootstrap administrator, tenant invitation, server-side sample data and the live tenant routes (APP-001 to APP-022, section 6J, section 15.2). |
| 5.0-draft.15 | 23 Dec 2026 | Draft | One-step Docker install for Linux, macOS and Windows (APP-023): `docker-compose.yml`, `install.sh`, `install.cmd`, `install.ps1`, `.env.example`, health check and unprivileged user in the Dockerfile, `docs/docker-install.md` |

## Appendix A — Proposed default schedule profile (JOB-002)

| Cadence | Work |
|---|---|
| Event-driven | Source webhooks or streams for resource changes, repository pushes and PRs, deployments, incidents |
| Every 1–4 hours | Incremental cloud and Kubernetes inventory, adjusted to quotas |
| Daily | Full inventory reconciliation; cost refresh on data arrival; AI engineering review baseline; executive digest; stale candidate refresh where new evidence exists |
| Weekly | Full stale reassessment; coverage and quality review; governance summary |
| On demand | Discovery, incident investigation, repository review, cost analysis, report generation |

Defaults only. Source freshness is measured and displayed independently of schedule.

## Appendix B — Key state boundaries

- Asset state and governance classification are separate.
- Potential savings is an opportunity measure; realized savings is a verified outcome after separate decommissioning.
- Recommendation, PR creation, merge and deployment are distinct events with separate human gates.
- An approval is valid only for the exact payload and evidence snapshot approved.
- Unknown evidence is not negative evidence.

## Appendix C — Repository layout

```
docs/                           every document; docs/prd/MASTER-PRD.md is the living master (this file)
docs/prd/archive/               PRD v3.0 and v4.0 PDFs, unchanged
docs/prd/reviews/               review records (their content is also in Appendices L and M)
docs/architecture, adr          architecture diagram and decision records
apps/prototype/                 non-production clickable prototype (single HTML file, sample data)
apps/api/                       development API
packages/domain, catalog, collector, notify, mcp    tested core logic
db/migrations/                  PostgreSQL schema with row-level security
apps/web/                       created after prototype approval
```

---

## Appendix D — Recommended discovery frequency by family (DAT-015)

These are starting points. The fastest safe interval is a floor for the scheduled read; event feeds should be used wherever the source offers them. The connector declares the real limits, and these values are reviewed against them (DEC-07).

| Family | Recommended | Fastest safe | Why |
|---|---|---|---|
| Git repositories | Every 15 minutes (plus webhooks) | 5 minutes | Source allows about 5,000 calls an hour per installation; events cover pushes and pull requests |
| Kubernetes | Event-driven watch, re-list every 15 minutes | 1 minute | Watching is cheap; the re-list repairs missed events |
| Compute | Every 15 minutes | 5 minutes | Cloud describe calls are throttled per account and region; prefer change events |
| Databases | Hourly | 15 minutes | Configuration changes rarely; metrics are collected separately |
| Object storage | Every 6 hours | 60 minutes | Listing large buckets is slow and billed per request; use the provider's daily inventory report |
| Kafka | Every 5 minutes for lag; hourly for layout | 1 minute | Lag is a metric; cluster layout changes slowly |
| Caches (for example Redis) | Every 15 minutes | 5 minutes | Settings change rarely; hit rate and evictions come from monitoring |
| Network and certificates | Hourly; certificate expiry daily | 15 minutes | Slow-changing |
| Jobs | Every 15 minutes, or on completion events | 5 minutes | Results arrive as runs finish |
| Costs | Daily | 6 hours | Billing exports are daily |
| Incidents | Event-driven | 1 minute | Time-critical; webhooks from the incident tool |
| Logs and metrics (user-defined) | Every 5 minutes, filtered at source | 1 minute | Volume and cost are the limit (DAT-008) |
| Other or user-defined assets | Hourly | 15 minutes | Start slow; speed up only with evidence |

Freshness mode (DAT-024) decides whether these are the polling speed (Scheduled), the polling floor under events (Real time), or the starting point that adapts to load (Balanced). Call budget: the default share is 1,500 calls an hour per connection and tenant until the connector declares otherwise. An estimate of calls an hour is: assets expected ÷ page size (100) × runs per hour.

## Appendix E — Facts captured by every run (JOB-026)

| Group | Fact |
|---|---|
| Identity | Run ID, data or asset type, schema version, collector and agent version, trigger (schedule, event, manual), actor or service identity, tenant, correlation ID, reason (for manual) |
| Window | Collection mode (full or incremental); watermark field and clock; read from; read up to; overlap window; new watermark (or "not advanced"); retry attempt number out of maximum |
| Time | Queued, started and finished times in source and collector clocks; duration; time waited for rate limits; time waited between attempts |
| Volume | Records read, new, changed, unchanged, repeats removed, removals detected (full reads only); late records re-read; data volume |
| Source load | Pages, calls, rate-limit responses, `Retry-After` values, throttle waits, call budget used for the hour |
| Quality | Clock skew measured; records rejected with reasons; unknown or missing fields; coverage and freshness result |
| Outcome | State (14 states), error class (access, rate limit, timeout, source error, data error), error detail with secrets redacted, whether retried, next scheduled run |
| Integrity | Batch check value; cursor or page token at the end; idempotency key |
| Schema | Schema version used and any records that did not fit it |

## Appendix F — Authorization matrix (DEC-02, ACC-014)

Y allowed. N denied server-side with a reason. Rule means the customer's own rule decides, not the L-level. Self-approval is always denied (GOV-003).

| Action | L1 | L2 | L3 | L4 | L5 | Other condition |
|---|---|---|---|---|---|---|
| View inventory, dashboards, incidents in scope | Y | Y | Y | Y | Y | Within scope (ROL-001) |
| Request evidence, comment, subscribe to reports | N | Y | Y | Y | Y | |
| Request a pull request (rec.request) | N | Y | Y | Y | Y | |
| Initiate stale classification | N | N | Y | Y | Y | Own scope for L3; all business units for L4 and L5 |
| Mark Not Stale / Protect | N | N | Y | Y | Y | Justification required |
| Approve or reject stale classification | N | N | N | N | Y | Never the initiator. An L5's request may also be decided by a tenant administrator (GOV-004) |
| Unlock a protected asset; revoke an approval | N | N | N | N | Y | Justification; audited |
| Approve a pull request | Rule | Rule | Rule | Rule | Rule | Repository reviewer rule; not the requester |
| Approve a deployment | Rule | Rule | Rule | Rule | Rule | CI/CD environment rule; not the requester |
| Pause, resume or run agents; manual rerun | N | N | N | N | N | Needs the agent operations administrator permission (any level) |
| Share a saved view | N | N | Y | Y | Y | |
| Approve a bulk upload | N | N | N | N | Y | A different L5 from the submitter |
| Hand out a cost-reduction initiative or a compliance gap | N | N | N | Y | Y | Or a tenant administrator at any level (PRG-002, TIR-006) |
| Confirm a verified saving | N | N | N | N | Y | Never the initiative's owner (PRG-004) |
| Change a tier or a tier's standard | N | N | N | Y | Y | Tier: L4 and above with a reason. Standard: tenant administrator (TIR-001, TIR-008) |
| Register or change an MCP | N | N | N | Y | Y | Or the mcp-dashboard-admin role at any level (MCP-005) |
| Approve, reject, block or deprecate an MCP | Role | Role | Role | Role | Role | mcp-dashboard-admin (tenant administrators included); never the submitter (MCP-006) |
| Submit a bulk upload | N | N | N | Y | Y | Or the data-import-admin role at any level (DAT-034) |
| Read the product (default for every person in the directory) | Y | Y | Y | Y | Y | Viewer by default (ROL-014); no grant needed |
| Read upload evidence | N | N | N | Y | Y | Submitters, approvers and the auditor role (DAT-038) |
| Give or remove a working role (mcp, data-import, agent, auditor, repo, deploy) | Admin | Admin | Admin | Admin | Admin | tenant-admin or above (ROL-012) |
| Define or change data types, asset types, discovery frequency | N | N | N | N | Y | Audited |
| Change schedules and retry policy | N | N | N | Y | Y | Audited |
| Change tenant settings (email delivery, integrations, notification rules) | Admin | Admin | Admin | Admin | Admin | Tenant administrator or super administrator role, at any level (ROL-009) |
| Give or remove administrator roles; transfer the super administrator role | Super | Super | Super | Super | Super | Tenant super administrator only; audited and emailed (ROL-010, NTF-010) |
| Auditor read and export of audit and decisions | Role | Role | Role | Role | Role | The Auditor role (ROL-005), read-only |
| Read or change sign-in and directory settings, the group table, test a connection, run a directory sync, create or rotate the SCIM token (`tenant.identity`) | Admin | Admin | Admin | Admin | Admin | Tenant administrator or super administrator role at any level (IDN-001); audited and emailed (NTF-010) |
| Add or remove a group-table row that gives the tenant administrator role | Super | Super | Super | Super | Super | Tenant super administrator only (IDN-003, ROL-012) |
| Add a group-table row that gives the super administrator role | N | N | N | N | N | Never by a group (ROL-010) |
| Sign in with single sign-on; call SCIM | n/a | n/a | n/a | n/a | n/a | Public routes. The sign-in is checked as in IDN-006; SCIM needs the tenant's own bearer token (IDN-007) |
| Read People and Teams (directory, teams, team data health) | Y | Y | Y | Y | Y | Viewer by default (ROL-014); work facts only (PPL-002) |
| Edit or merge a team record; approve a merged record; assign a lead; remove a member; add an on-call link (team.edit) | N | N | N | Y | Y | Or a tenant administrator at any level (TEAM-015); audited |
| Confirm or correct a team; confirm a problem as intended (team.confirm) | Lead | Lead | Lead | Y | Y | Level L1 to L3: only the team's own lead. Or a tenant administrator (TEAM-015); audited |

### Platform actions: Operator console (PLT-001 to PLT-030)

Y allowed. N refused with a reason. "2nd" needs a different person. These rows use platform roles, not L-levels; a tenant user is refused every row.

| Action | platform-super-admin | platform-admin | platform-support | Other condition |
|---|---|---|---|---|
| See tenants, plans, usage, health, registry entry, platform audit; export a console table | Y | Y | Y | Platform-level facts only (PLT-005) |
| Request time-boxed support access | Y | Y | Y | Reason, scope, 4 hours at most (PLT-021) |
| Approve support access | N | N | N | Only the tenant's own super administrator (PLT-022) |
| End a support grant early | Y | Y | Own grants only | Audited |
| Create a tenant | Y | Y | N | PLT-013 |
| Change a plan or a quota | Y | Y | N | Reason; not below current use (PLT-015) |
| Suspend or resume a tenant | Y | Y | N | Reason; acknowledgement (PLT-016) |
| Move a tenant to a dedicated database | Y | N | N | Enterprise, pooled, active (PLT-017) |
| Start offboarding (export or delete) | Y | N | N | Delete needs a suspended tenant; 2nd person (PLT-018) |
| Confirm an offboarding | Y (2nd) | Y (2nd) | N | Never the person who started it |
| Give or remove a platform role; transfer the platform super administrator role | Y | N | N | Outside the console, audited (PLT-003, PLT-004) |
| See assets, people, evidence, approvals or ledgers of a tenant | N | N | N | Only in a tenant-approved, time-boxed, scoped support session (PLT-006) |

### Platform actions: Commercial (COM-001 to COM-040)

Y allowed. N denied with a reason. 2nd means a second, different platform administrator is required. All platform roles; levels L1 to L5 do not apply (PLT-002). Tenant users: N for every row (PLT-007).

| Action | Platform support | Platform administrator | Platform super administrator | Other condition |
|---|---|---|---|---|
| View plans, signups, subscriptions, checklists, tickets, content | Y | Y | Y | Operators only |
| Build or save a quote | N | Y | Y | Discount rule COM-005 |
| Approve a discount above the threshold | N | 2nd | 2nd | Not the person who asked |
| Qualify, start a trial, convert, apply a change, decline, or move a service or build request | N | Y | Y | Decline needs a reason |
| Start or change an onboarding or offboarding step | N | Y | Y | |
| Confirm an erase (1 of 2, 2 of 2) | N | 2nd | 2nd | Two different people; export delivered and access removed first |
| Work a support ticket; ask for support access | Y | Y | Y | Tenant approves (ARC-010); disabled for Customer-hosted |
| Edit a content block, send for review | N | Y | Y | No placeholder, no flagged claim |
| Approve and publish a content block | N | 2nd | 2nd | A different person from the one who sent it for review |
| Download a quote or export a table as CSV | Y (CSV) | Y | Y | Quote download after approval |

## Appendix G — Test-data catalogue (ACC-025)

Every scenario has a synthetic data set and an expected result. Acceptance criteria cite scenarios by name.

| Scenario | Data to build | Expected result |
|---|---|---|
| Overlap duplicates | Records straddling the 5-minute overlap window | Each appears once |
| Clock skew | Source clock 30 s ahead and 30 s behind the collector | No gap, no duplicate; skew recorded; overlap grows beyond tolerance |
| Out-of-order delivery | Pages returned newest-first and shuffled | Watermark equals the newest time read; nothing skipped |
| Late data | A record arriving 20 min after its timestamp | Picked up by the next run; counted as late |
| Deleted between full reads | A resource removed between two reconciliations | Marked missing in the next full read; dependent approvals invalidated (DAT-022) |
| Failed run | Source returns 504 twice, then 401 | Two attempts retried, 401 not retried; watermark unchanged; next run resumes from the last good run |
| Rate limit | Source answers 429 with `Retry-After` | Run slows, shows the wait, completes; other tenants unaffected |
| Rerun no-op | Manual rerun returns identical data | Nothing invalidated |
| Rerun with change | Manual rerun changes a bound value | Pending approvals invalidated |
| Schema compatible | Add an optional field; widen a type | Old records readable; new version minor |
| Schema breaking | Remove a field; narrow a type | Impact preview; L5 approval; new major version; nothing deleted; dependents show "field deprecated" |
| Retention shorter than dual read | Type with 14-day retention and a breaking change | Dual read ends at 14 days |
| Tenant isolation | Two tenants with overlapping names and IDs | No cross-tenant read or write through any API, queue, cache, export or agent tool |
| Noisy neighbour | One tenant with a retry storm | Other tenants' runs start on time |
| Persistent failure | Three consecutive failed runs | Alert sent; dependent views stale with age |
| Restore | Restore from backup with newer evidence lost | Ledgers authoritative; unprovable pending approvals invalidated |
| Collector out of window | BYOC collector three versions behind, then silent | Shown in Integrations with next steps |
| Single-L5 tenant | Tenant with one L5 | L5-initiated request blocked with explanation and alert |
| Quiet asset run | A run that reads 500 assets and changes none | Added, updated and deleted all unchanged |
| Missing from one scan | An asset absent from one incomplete scan, present in the next full read | Not counted as deleted |
| Missed incident | An incident in the incident tool that OmniOps never raised | Counts as missed; coverage falls |
| Detected without runbook | An incident OmniOps raised with no matching runbook or automation | Detected, not covered |
| Funnel order | 10 recommendations, 6 approved, 5 implemented, 1 implemented with no approval | Implemented shows 5; the unapproved one is refused as a data error |
| PR before approval | A pull request created before approval | Not counted; flagged as a gate-integrity breach (MET-008) |
| Range switch | The same data for 30, 90 and 365 days | Totals for 30 are inside 90, inside 365; the previous-period comparison uses the equal earlier window |
| Search miss | FAQ search for a word in no entry | Empty state with a way out; count reads 0 |
| Assistant unknown | "How do I bake a cake" | Plain statement of no answer and suggested questions |
| Tour by keyboard | Start the tour, press Enter on Next ten times, then start again and press Escape | Tour finishes on Help; second run closes with focus on the page heading |
| Tier checklist | One Tier 0 system with every proof, and variants each missing one proof or older than its limit | Exactly the failing criterion fails; missing proof shows unknown; the all-proof system meets the standard |
| Recovery test missed time | A Tier 0 system tested 10 days ago that took longer than its recovery time | The disaster recovery criterion fails |
| Tier roll-up | Systems across all four tiers with a mix of meeting, failing and unproven | Counts and percentages by tier and by criterion match the systems |
| Own saving | The owner of a delivered initiative tries to verify it | Refused; an L5 who is not the owner can |
| Overdue initiative | An initiative past its due date, one verified late, one cancelled | Only the unverified past-due one is overdue; the cancelled one is excluded from the target |

| Spiky usage | Compute at 2,100 a day for 80 days with ten days at 3,400 | Steady spend is 63,000 a month (the minimum), not the 2,244-a-day average |
| Short history | A family with 10 days of samples | Confidence low; recommendation still shown with that reason, or refused when there are no samples |
| Already covered | Existing commitments equal to or above steady spend | No recommendation; reason "already covered" |
| Over-committed | 4,000 committed against 3,000 steady, 2,000 used | Coverage above 100%, flagged over-committed, uncovered zero, 2,000 wasted |
| Oversized candidate | A 5,000 purchase when 2,000 is uncovered | Sized to 2,000 and marked as cut back |
| Usage falls | A 3,000 commit at 10% discount, usage falls 20% | Risk high: net monthly result negative |
| Payment options | 12 months at 30% discount: none, partial and all upfront | Break-even 0, 6.5 and 8.4 months |
| Expiring renewals | Endings in 12 and 90 days, in 91 days, 7 days ago and an invalid date | Listed: 7 days ago (ended), 12, 90; the others excluded |
| Estimate not realized | Recommendations estimated at 450 a month and realized savings of 12,000 | Shown side by side; no total |
| Accept and hand out | L5 accepts a proposal then creates the initiative | Recommendation handed out; one initiative, proposed, unowned, target equal to the estimate; two log entries and audit entries |
| Reject without reason | Reject with an empty or blank reason | Refused with a message; status unchanged |
| Low role | An L3 accepts; then tries to create the initiative | Accept works; the initiative button is disabled with the reason |
| Expired | Decide a recommendation after its expiry date | Refused as expired |
| Digest default off | A tenant of six people, none of whom has touched notification preferences; a tenant administrator sends | Nobody is mailed; the response says sent 0 |
| Digest content | Scorecard figures for spend, saving, tiers and one overdue initiative; one person with a pending approval | Six items, each with a link; the figures match the scorecard; the pending approval appears only for the person who may decide it |
| Digest missing figures | A tenant with no spend, saving or tier figures reported | Each says it has not been reported; no zero or pass is shown (PRN-002) |
| Digest scope | A stale request started by an L3; an upload submitted by a tenant administrator; viewers at L1, L3, L4 (administrator) and L5 | Only L5s who did not start it see the request; the administrator never sees their own upload; L1 sees no changes; nobody sees another tenant's items |
| Digest send once a week | Three subscribers; send twice on Monday of week 50; send again on Monday of week 51 | First send mails three; second mails none and says already sent; week 51 mails three again |
| Digest weekday | A subscriber who chose Friday, a send on Monday; then an administrator sends to everyone | Skipped as not their day; mailed by the send to everyone, once |
| Digest ignores quiet hours | A subscriber whose quiet hours cover the whole day and who chose the daily digest | The digest is sent at once |
| Digest administrator only | Send called by an L1, L2, L3, an auditor and an agent administrator | 403 for each, nothing mailed |
| Digest failure | The email provider is down during a send, then recovers | The send answers 200; every digest is recorded as failed with the error; the next send mails each once and no one twice |
| Digest tenant isolation | Two tenants each with subscribers and their own figures; each administrator sends | Each tenant's people get only their own figures; neither send touches the other tenant |
| Digest year boundary | Sends on 28 December 2026, 3 January 2027 and 4 January 2027 | The first two are ISO week 2026-W53 (one digest between them); the third is 2027-W01 |
| Board pack export | Open the Executive scorecard as an L5 and choose Export board pack, in a browser that allows pop-ups and in one that blocks them | A new window shows the pack and a file is downloaded; with pop-ups blocked only the file is downloaded and the message says so |
| Board pack one page | Print the pack to PDF in A4 landscape with nine decisions pending | One page; five decisions are listed and the line says four more are in OmniOps |
| Board pack offline | Open the saved .html with the network disabled | It renders identically; no request is made |
| Board pack narrow screen | Open the pack and the scorecard at 390 px width | One column, no horizontal scroll |
| Access, viewer | Sign in as Aisha Khan (L1, no roles) and open Why can't I do this? | Heading says 0 allowed; every gated action is Not allowed with the "Needs L3 or above. You are L1." style reason, except withdraw, which reads Sometimes |
| Access, switch | Open the page as Elena Rossi (L5), then switch to Dara Mensah (L4, tenant administrator) from the page buttons | Heading and rows change; "Approve a stale request" changes from Allowed to Sometimes with the note "Only requests that an L5 started" |
| Access, own request | Open the page as an L5 | "Approve a stale request" is Allowed; the rule line states that nobody decides their own request |
| Access, administrator roles | Open the page as Dara (tenant administrator) and as Elena (super administrator) | "Give or remove a role" is Sometimes for Dara (working roles only) and Allowed for Elena |
| Glossary search | Type "rto", then "zzzq", then Clear | First shows the RTO entry (and any entry that mentions it); second shows the empty state and count 0; Clear restores all terms; focus never leaves the box |
| Glossary link | Press the "Where it appears" button on the Watermark entry | The Agent Operations Center opens with focus on its heading |
| Guide by role | Sign in as Dara, open Help; choose Executive; press step 1 | Administrator is preselected first; Executive guide shows five steps; the Executive scorecard opens |
| Feedback happy path | On the Tier compliance screen press the top-bar feedback button, choose Suggest a change, write a note, send | Screen field reads "Tier compliance"; toast shown; note appears in Help; audit has one new event |
| Feedback empty | Open the dialog and send with no text | The dialog stays open, the field shows an error and takes focus |
| Phone width | Open Help, Glossary and Why can't I do this? at 390 px | No horizontal page scroll; the table shows as cards |
| Unowned mix | 10 assets: 6 with an owner, 2 blank, 1 "Unassigned", 1 dash | Coverage 60.0%; the three placeholder values count as no owner |
| Empty register | No assets | Heading says ownership cannot be measured; no 0% shown |
| Orphaned Tier 0 | A Tier 0 system with no owner | Counted as orphaned; fails owner criterion; assigning an owner as L4 flips it to pass and logs one audit entry |
| Tag gaps | Assets missing only cost centre, missing team and cost centre, and untiered | Tag coverage excludes all three; missing-by-tag counts are 2 for cost centre, 1 for team, 1 for tier |
| L3 tries to assign | Signed in as L3 | Button disabled with the L4-or-above reason; no change, no audit entry |
| Zero base | Previous month 0, this month 3 | Absolute change 3, percentage null, direction up; words use the amount, not a percentage |
| Within tolerance | Compliance 50.0% then 50.3% with tolerance 0.5 | Shown as within normal movement, not as a trend |
| Better is lower | Overdue initiatives 1 then 3 | Up 2, worse; verified saving 1 then 3 is up, better |
| Range switch | Choose 3, 6, 12 months | Charts, table and CSV show exactly that many months and end on the same live value |
| No ranking | Open the team table | Alphabetical; no person named; statement that it is not a leaderboard |
| Team without lead | A team with lead null | One team-without-lead finding; Assign lead offers active members only |
| One member | A team with one member | One single-member finding; confirming as intended removes it from the open count and logs who and why |
| Leaver on a team | Member with status Left, and a lead with status Left | One member-left finding for each; removing the lead warns the team will have no lead |
| Unknown member | A member id not in the directory | A member-not-in-directory finding, not member-left |
| Duplicate teams | Teams with 5 shared members of 5, and 4 of 6 | The first pair is flagged once (100%); the second (67%) is not; a 3-member team inside a 30-member team is not |
| Over-counted person | One person on 3 teams, and one on 2 | Only the first is flagged, once, naming the 3 teams |
| On-call unknown | Team A: all systems on-call unknown. Team B: one system known without, none with. Team C: one with, one without | Only team B is flagged |
| No systems | A team with no systems | team-without-systems finding; a team with systems is never flagged for it |
| Missing in a source | Team in the directory and GitHub, absent from the service catalog; a fourth source returning no teams | Missing from the service catalog only; the empty source is not named |
| Disagreement | Lead differs in two sources; members the same set in a different order; one source omits cost centre | Lead disagreement only; no members finding; no cost-centre finding |
| Propose then approve | Analytics record has no lead; the directory says Raj, GitHub says Mei | Proposal lists three values, chooses Raj, changes the lead only; nothing changes until an L4 or above approves; one audit entry; as L3 the approval is refused with the reason |
| Nothing to merge | Sources agree with the record | The dialog says there is nothing to merge; approving applies nothing |
| Confirmation boundary | Last confirmed 18, 30, 37 days ago; never; "last week" | Not due; due not overdue; overdue by 7; due and overdue with no day count (twice) |
| Lead confirms own team | Sign in as the lead of Platform (L3) | Can confirm and correct Platform; Payments buttons are disabled with the reason; the correction is audited and applies the cost centre |
| Heading matches | 21 open findings over 8 teams | Heading reads "21 problems across 8 teams"; fixing one lowers the numbers and adds an audit entry |
| Sample tenant, full flow | Given an empty database, when the script runs | nine uploads are recorded (seven applied, two refused), each applied one has a submitter and a different approver, and the scorecard holds the imported figures. |
| Sample tenant, bad rows | Given a file with four bad rows, when it is submitted in stop mode | it is refused with a rejected-rows file; in apply-valid mode, ten rows apply and four are skipped; after correction, four rows are created and ten are unchanged. |
| Scorecard after approval | Given an upload waiting for approval, when it is submitted, the scorecard does not change; when it is approved, the scorecard is recomputed; when it is undone, it is recomputed again. | As stated |
| Scorecard tenant isolation | Given two tenants that both import initiatives, when either reads `/v1/scorecard` or previews the digest | it sees only its own figures. |
| Sample removal | Given a database that also holds another tenant's rows, when `pnpm sample false` runs | only the sample tenant's rows and the `.sample/` folder are gone. |
| Cross-tenant read | Tenants A and B each with approvals and ledgers; a session for A that asks for one of B's records by ID | Not found; nothing about B is revealed; attempt audited |
| Missing tenant context | A query run by the application role with no `app.tenant_id` | Zero rows, no error that names another tenant |
| Cross-tenant write | A session for A that inserts or updates a row with `tenant_id` = B | Refused by the policy |
| Audit tamper | An UPDATE and a DELETE on audit by the application role | Both refused |
| Cache key collision | The same logical key for tenants A and B | Separate entries; A never reads B's value |
| Restore order | A snapshot with approvals newer than the evidence store | Ledgers and approvals restored first; evidence replayed; unproven approvals invalidated |
| Crypto-erase | Tenant A's evidence files and its key; tenant B's files and key | After A's key is deleted, A's files cannot be read, B's can, the audit hash for A still verifies |
| Tenant export and delete | A tenant with records, uploads, evidence bundles and audit | Export is complete; delete removes or erases every store; deletion record remains |
| Noisy neighbour | Tenant A queues 10 times its budget of runs; tenant B queues normally | B's runs start on time; A is throttled with the reason shown (ARC-009) |
| Tier move | A tenant exported from the shared tier and loaded into a dedicated database | Counts, ledgers, approvals and audit hashes identical; the move is audited |
| Redis loss | Redis emptied during a multi-day approval and a scheduled run | Approval intact; run replayed; nothing lost |
| Settings refused | Given a tenant administrator, when the body has `clientSecret`, a client secret reference that is not `vault:...`, an `http` issuer, a `localhost` issuer or an IP address, a level that is not L1 to L5, a role that does not exist or the super administrator as a group row | the answer is 422 with the reason and nothing is saved. |
| Settings saved and announced | Given acme with two tenant administrators and a super administrator, when one saves valid settings | they are stored, audited without credentials, and each of the three is emailed once; globex's administrators are not. |
| Domain claimed twice | Given acme owns acme.example, when globex saves acme.example | 409 `DOMAIN_IN_USE`. |
| Administrator group needs super administrator | Given a table row giving `tenant-admin`, when a tenant administrator adds or removes it | 403 `NEEDS_SUPER_ADMIN`; when the super administrator does, it is saved, and a person in that group becomes a tenant administrator at sign-in. |
| SSO sign-in | Given valid settings and a fake provider that checks PKCE and the client secret, when a person starts with their email and returns with a code | a session is issued and it reads. |
| SSO bad signature / wrong audience / expired token / nonce from another attempt / wrong issuer | Given a token signed by another key, issued for another client id, expired an hour ago, carrying another attempt's nonce, or naming another issuer | each is refused with its own code and nobody is created. |
| SSO replayed state | Given a completed sign-in, when the same state and code are sent again | 400 `LOGIN_UNKNOWN`; a state older than 10 minutes is 400 `LOGIN_EXPIRED`. |
| SSO wrong domain / unverified email | Given a verified token for `mallory@other.example` | 403 `WRONG_DOMAIN`; given `email_verified: false`, then 401. |
| SSO secret missing | Given the vault has no entry for the client secret reference | 503 naming the reference, and nobody signs in. |
| Viewer on first sight | Given a person in no mapped group, when they first sign in | level L1, no roles; they can read and every change is 403. |
| Group table | Given rows eng to L3, auditors to auditor and platform-owners to L5 plus mcp-dashboard-admin, when a person is in all three | L5 with auditor and mcp-dashboard-admin. |
| Hand-given role survives | Given a person whose auditor role came from a group and whose administrator also gave auditor by hand, when the group no longer applies | auditor stays and the group-only roles go. |
| SCIM token shown once | Given a tenant on SCIM, when the token is created | it is returned once and only its hash is stored; when it is rotated the old one answers 401. |
| SCIM create find patch | Given the token, when a user is created | 201 and the person can read; a second create is 409; `filter=userName eq` finds them; `Replace active "False"` deactivates. |
| SCIM groups | Given two people and a group mapped to L3, when one is added and removed through patch | their level follows. |
| Leaver at once | Given a person with a live session and two roles, when SCIM sets them inactive | their next request is 401, both roles are gone, the audit keeps them, and the three administrators get one email. |
| Leaver super administrator | Given the super administrator is deactivated | access is removed, the role stays recorded, and the email says it needs a hand-over. |
| Leaver after sign-in | Given a person who signed in with OIDC and is | deactivated by SCIM, then their session fails at once and a new sign-in is 403 `ACCESS_REMOVED`. |
| SCIM tenant isolation | Given acme and globex each with a token and a person named dup | each token lists, reads and changes only its own people and groups; acme's person is a 404 to globex. |
| Settings tenant isolation | Given two tenants, when an administrator of one reads the people list | they see only their own. |
| Sync idempotent | Given eight people from Okta, when a sync runs twice | the first adds eight and the second changes nothing and writes no audit. |
| Sync changes and leavers | Given one title changed, one person gone and one switched off out of eight | two change, two leave, one email per administrator for the batch. |
| Sync failed read | Given the provider answers 500 | the run is failed, nobody leaves, administrators are emailed, and the next good run's watermark is the earlier good run's start. |
| Sync empty answer | Given the provider answers with nobody | the run is held and nothing changes. |
| Sync leaver brake | Given five of eight would leave | the run is held; confirmed again with `force`, five leave. |
| Sync overlap | Given a run in progress, when another starts for the same tenant | it is skipped with a reason. |
| Tenant user opens console route | Given each tenant user, when the console address is opened | "This page is not available to your role"; `platform.*` refused with a reason; no console text in navigation. |
| Operator sees no tenant data | Given each platform role and the sample tenant with assets and people | No asset name or tenant person on any console screen; tenant routes show "not available in the Operator console". |
| Platform role matrix | Given the three roles and the actions of Appendix F | Allowed and refused exactly as listed, each refusal with a reason; one super administrator. |
| Create tenant | Given a new name, unique slug, region, Enterprise plan, dedicated tier and an email | Registry entry, partition, keys, invitation and defaults appear in order; invitation stays waiting until accepted. |
| Create tenant refused | Given a duplicate slug, a bad email, or a dedicated tier on Starter | Refused with a plain reason; nothing created. |
| Quota below use | Given records use of 1,120,000, when a limit of 1,000,000 is set | Refused: a limit cannot be below current use. |
| Suspend keeps data | Given an active tenant, when suspended and then resumed | Sign-in refused while suspended; every record, approval and audit entry unchanged; collection resumes with no gap. |
| Move to dedicated database | Given a pooled Enterprise tenant | Copy and verify first; registry switches only on confirm; old copy removed only on a second confirm; cancel before the switch changes nothing. |
| Move refused | Given a Business tenant, or a tenant already dedicated, or a platform administrator | Refused with the reason. |
| Offboard needs two people | Given the super administrator starts a delete on a suspended tenant | Pending; the requester's Confirm is disabled with a reason; a different platform administrator confirms; key destroyed; deletion record and audit hash kept. |
| Delete refused while active | Given an active tenant | Refused: suspend first. |
| Support access pending | Given a support engineer requests 2 hours on a tenant | Pending; names the tenant super administrator; no operator can approve. |
| Support access expires | Given an active grant whose time ran out | State becomes expired, "Support access expired" is audited, nothing renews it. |
| Support duration cap | Given a request of 6 hours | Refused; the longest option is 4 hours. |
| Platform audit append-only | Given the audit with entries | No edit or delete control; every action in PLT-025 adds one entry; exports add one entry and touch no tenant audit. |
| Pooled isolation | Two tenants, one row in every table each | Tenant A's context reads only A's rows in every table; B's in none |
| Empty tenant context | A session with no `app.tenant_id`, then with an empty one | No rows in any table; an insert with an empty tenant id is refused |
| Appended history | An audit row and an attribute-history row | Update and delete are refused for the application role and for the owner |
| Unknown tenant | A request for a tenant id not in the registry | Refused: "Tenant x is not registered, so there is no database to reach." |
| Suspended tenant | Suspend a tenant with data, then resume | Refused with the reason while suspended; data intact after resume |
| Registry holds a connection string | An entry whose target is `postgres://u:p@host/db` | Refused: "looks like a connection string. Store it in the vault and give a reference" |
| Reference not set up | An entry whose vault reference the server cannot resolve | Refused when registering and when serving, naming the variable to set |
| Tenant move verified | A tenant with rows in all ten tables, moved from the shared database to a dedicated one | Same count and checksum per table; registry points at the new database; old copy kept |
| Tenant move mismatch | The destination drops one row while copying | "The copy does not match the source (types: 2 rows at the source, 1 at the destination). Nothing was switched."; partial copy removed |
| Source kept until confirmed | A completed move not yet confirmed | New database serves; the source still holds the rows; confirming removes them; a second move is refused until then |
| Move reverted | A move, then a change at the destination, then revert | Registry points back; the change is present at the source; the other copy is the one kept |
| Own partition for a large tenant | A tenant with 50 assets and audit rows over several months, isolated, then a second tenant in the same bucket | No row lost; rows are in the tenant's partition; month partitions can still be added |
| Offboard pooled tenant | A tenant in `offboarding` with a key reference | Rows gone in every table, platform audit holds digest and key reference, registry key reference empty, second offboarding refused |
| Tenant user opens a Commercial screen | Sign in as a tenant user; open each of the six addresses | "Not available to your role"; no figures; not in search (ACC-094) |
| Starter with Customer-hosted | Calculator: Starter, Customer-hosted | No price; message names the choices Starter offers (ACC-095) |
| Price differs by hosting | Same plan, assets and seats under all three choices | Three different prices; each shows its own shared-responsibility column (COM-003, COM-004) |
| Discount 15% | Enterprise, Dedicated database, discount 15%, saved by a platform administrator | Pending; asker cannot approve; a second administrator approves; downloads open (ACC-096) |
| Discount 35% | Any quote with 35% | Refused above the cap |
| Funnel recomputed | Change one request from new to qualified | Counts and shares change by one; service and build requests do not change them (ACC-097) |
| Build request lifecycle | A build request in `D.serviceRequests` | New, qualified, proposal prepared, won; never in MRR (COM-011) |
| Convert a qualified trial | Qualify, then Convert to tenant, submit Create tenant | Request Converted; tenant in the list; onboarding checklist started (ACC-098) |
| Subscriptions tiles | The sample subscriptions | MRR, ARR, renewals in 90 days and overdue count equal the computed values; a Customer-hosted row shows Not measured (ACC-099) |
| Two-person erase | Offboarding with export and access done | First confirmation recorded; the same person is refused; a different administrator completes (ACC-100) |
| Erase too early | Export not delivered | Confirm disabled, with the step to finish first |
| Support clock | An urgent Enterprise ticket 50 minutes old; a low Starter ticket 50 hours old | Due soon; breached (ACC-101) |
| Support access for Customer-hosted | A ticket from a Customer-hosted tenant that needs data | Button disabled with the reason |
| Claim checker | Text with "certified", "99.9% uptime", "trusted by" | Each flagged; review and publishing refused (ACC-102) |
| SOC 2 wording | "A SOC 2 report is planned and has not been done" | Not flagged; "SOC 2 certified" is flagged |
| Empty case-study slot | Open a slot | Placeholder marker found; cannot be sent for review or published |
| Publish own block | Author presses Approve and publish | Refused: a different platform administrator must publish |
| Licence expiry flags | Licences with renewal in -9, 12, 24, 33, 51, 78 and 140 days, auto-renew on and off, notice 7 to 90 days | Flags Expired, Past cancel-by, Due within 30, 60, 90 and Not due; headline counts only 0 to 90 days |
| Renewal link rules | One https link, one http link, one empty, and the OmniOps row | New-tab plain link; two disabled with reasons; in-app request |
| Licence actions | Mark renewed with start today, 12 months, a higher cost; not renewing with and without reason; add to program twice | Dates and history updated; reason required; one initiative only |
| Licence suggestions | Use under 80%; a 9% price rise; usage down 18%; two licences in one category; one unused good-fit capability | Right-size, renegotiate, consolidate, replace and build suggestions with estimates from the records only |
| Renew or replace comparison | Each decision type with defaults, then with a replacement quote above the current cost | With a higher quote, renewing or staying is named cheapest and the action to raise a recommendation is disabled |
| Proof of concept request | Each effort band; blank and filled forms; past and future dates | Range equals day range times rate times uplift; blank and past-date refused; one `poc` record |
| Build request | Each decision type | Three phases, total range, run cost after handover, not-included list; one `build` record with `salesLead` |
| Requests visible to the operator | Records of each kind in `D.serviceRequests` | All appear in the operator queue; the tenant sees status only |
---

## Appendix H — Role and permission model in full (ROL-012, ROL-013, DEC-20)

Section 3.3 lists the roles and counts. This appendix states the rules that decide who may do what.

| Rule | Statement |
|---|---|
| One level, many roles | Exactly one of L1 to L5 per person, plus zero or more named roles. A person can be, for example, an L3 who is also mcp-dashboard-admin and data-import-admin. |
| Roles never raise the level | Holding a role gives its functions only. Approving a stale request still needs L5, or tenant-admin for an L5's request (GOV-004). |
| Inclusion | tenant-super-admin includes tenant-admin. tenant-admin includes mcp-dashboard-admin and data-import-admin. Nothing else includes anything. |
| Who gives roles | tenant-super-admin gives and removes tenant-admin. tenant-admin (and so the super administrator) gives and removes mcp-dashboard-admin, data-import-admin, agent-admin, auditor, repo-reviewer and deploy-approver. The super administrator role is moved, not added. |
| Exactly one super administrator | The role is transferred to another member of the tenant in one step; the previous holder keeps tenant-admin. A tenant never has none or two. Removing the role without a transfer is refused. |
| Membership | A role can be given only to a member of the same tenant. A role in one tenant gives nothing in another (ARC-007). |
| Separation of duties | A person never approves their own request in any workflow (GOV-003): stale classification, MCP review, bulk upload. A role does not change this. |
| Default access | Every person in the organisation's directory is a viewer: L1, no named roles, read access (ROL-014). People are read from the identity platform (ROL-015); a person who leaves it loses access at the next sync. |
| Seeding | A new tenant is provisioned with its super administrator and administrators. After that the stored grants decide; the identity provider's groups may feed them (ROL-002). |
| Audit and notice | Every grant, removal and transfer is audited and emailed to all tenant administrators and the super administrator (ROL-011, NTF-010). |
| Server-side | Every decision is made by the policy service on the server. Hiding a control in the UI is never authorization (ROL-008). |

**Who decides a stale request (GOV-004)**

| Request started by | May decide | May never decide |
|---|---|---|
| L3 or L4 | An L5 | A tenant administrator who is not L5; the initiator |
| L5 | Another L5, or a tenant administrator (tenant-admin or tenant-super-admin at any level) | The initiator, even if they also hold an administrator role |

If nobody else qualifies, the request is blocked with an explanation and an administrator alert. A tenant with a single L5 is therefore allowed, provided a tenant administrator exists.

## Appendix I — Notification matrix (NTF-004 to NTF-011)

Email is the default channel. A person who qualifies for several reasons for one event gets one email, with the most urgent topic (approval needed, then decision recorded, then tenant settings changed, then asset changed). People without an email address are skipped and the in-app list still shows the item. Another tenant's members are never included. A repeated event never sends twice.

| Event | Who is emailed | Topic | Can be switched off |
|---|---|---|---|
| An asset changes: stale approved, protected, unlocked or revoked; bulk upload applied or undone; managed field edited | Every member of the tenant at L3 or above, who may see the asset | Asset changed | Informational: the person may choose in-app only |
| A stale request is started | The initiator, and every other L5 and tenant administrator who may decide it | Approval needed | No |
| A bulk upload is submitted | The submitter, and every L5 and tenant administrator other than the submitter | Approval needed | No |
| An MCP is submitted | The submitter, and every MCP administrator other than the submitter | Approval needed | No |
| A stale request, bulk upload or MCP is approved or rejected | The initiator and the person who decided | Decision recorded | No |
| Tenant settings, email delivery, role grants, role removals or a super administrator transfer change | Every tenant administrator and the super administrator | Tenant settings changed | No |
| Quiet hours, daily digest or in-app only (personal choice) | Asset-change email only is held and sent as one digest, or kept in the app. Approval and tenant-settings email is never held (NTF-012) | Asset changed | Yes, by the recipient |
| An email fails to send | Recorded as failed with the error; shown to tenant administrators; retried | (Delivery record) | No |
| The weekly executive digest is sent (a schedule or a tenant administrator, DIG-004) | Every member of the tenant who turned the digest on, has an email address and whose chosen weekday it is. One email per person per ISO week; decisions and changes are limited to what that person may decide or see | Executive digest | Yes, off by default; the recipient turns it on. Quiet hours and the daily digest do not hold it |
| A weekly executive digest fails to send | Recorded as failed with the error against that person and week; shown to tenant administrators; retried by the next send, which mails only the failed ones. The send action itself never fails | (Delivery record) | No |
| Sign-in or directory settings change (`tenant.identity-config`) | Every tenant administrator and the super administrator |
| SCIM token created or rotated (`tenant.scim-token`) | Every tenant administrator and the super administrator |
| People removed by SCIM or a sync (`identity.leavers`, one per batch) | Every tenant administrator and the super administrator |
| A directory sync failed (`identity.sync-failed`) | Every tenant administrator and the super administrator |

Message content (NTF-007): subject starts with the topic; body says what happened, who did it, when, on which item, the reason or detail, and links to the record. Delivery goes through the tenant's provider (NTF-011): SMTP, a cloud email service, a webhook relay, or the test outbox. Credentials are vault references only.

## Appendix J — MCP repository lifecycle (MCP-001 to MCP-010)

| State | Meaning | Visible to | Agents get |
|---|---|---|---|
| draft | Started, not submitted | MCP administrators | Nothing |
| pending-review | Submitted, waiting for a different MCP administrator | MCP administrators | Nothing |
| approved | Allowed | Everyone in the tenant | The read tools only |
| rejected | Refused, with a reason | MCP administrators | Nothing |
| deprecated | Being phased out | MCP administrators | Nothing |
| blocked | Withdrawn at once, with a reason | MCP administrators | Nothing |

| Move | From | To | Who | Reason required |
|---|---|---|---|---|
| Submit | draft, rejected, approved (after a reviewed change) | pending-review | L4 or above, or mcp-dashboard-admin | No |
| Approve | pending-review | approved | mcp-dashboard-admin who is not the submitter | No |
| Reject | pending-review | rejected | mcp-dashboard-admin who is not the submitter | Yes |
| Block | any except blocked | blocked | mcp-dashboard-admin | Yes |
| Deprecate | approved | deprecated | mcp-dashboard-admin | No |
| Restore | blocked, deprecated | pending-review | mcp-dashboard-admin | No |

**What a review looks at, and what sends an approved entry back to review (MCP-007):** transport; remote address or local command and arguments; the tool list with each tool's read or write mark; the kinds of data reachable; the version; the credential reference. Changing the description or owner does not.

**Entry rules (MCP-002).** Name: 3 to 40 lowercase letters, digits or dashes, starting with a letter, unique in the tenant. Origin: org-built or third-party. Transport: a remote server needs an https address; a local server needs a command. Version: three numbers such as 1.2.0. Owner required. An org-built entry needs the https address of its repository. At least one tool; each marked read or write, names unique. Credential: only a vault reference of the form vault:path/name; any field that looks like a secret (password, token, key, secret, credential, bearer) is refused.

**Copyable setting (MCP-008).** For a remote server: type http, the address, and an Authorization header carrying the vault placeholder. For a local server: the command, arguments, and the credential as an environment variable carrying the vault placeholder. The setting is offered only for approved entries.

**Agents (MCP-004).** An agent can be granted only tools of approved entries and only those marked read. Write tools are listed so people can see them but are never given to agents (PRN-005, SAF-005). When an entry leaves approved, agents lose its tools at once.

## Appendix K — Bulk upload rules (DAT-029 to DAT-037)

**File.** Excel (.xlsx) or CSV, one asset type per file, at most 10,000 rows and 10 MB. Row 1 is the header; the first data row is reported as row 2, matching what the user sees in Excel. A byte-order mark, quoted cells, doubled quotes and either kind of line break are accepted.

**Columns.** The identity column comes first (the identity key of the type, DAT-017). The rest are managed fields only (DAT-030). The template lists exactly these. Column names match field names ignoring case. A column that is unknown, deprecated, repeated, or belongs to a discovered field refuses the whole file with a reason; a missing identity column does too.

**Cells.**

| Cell | Meaning |
|---|---|
| Blank | Leave the value unchanged |
| `[clear]` | Empty a managed field; refused for a required field |
| Number, Money | Must be a number |
| Time | Must be a date, for example 2026-12-31 |
| Yes or no | yes, no, true, false, y, n, 1 or 0, stored as yes or no |
| Choice | One of the field's choices, matched ignoring case, stored in the field's own spelling |
| Text | Any text, trimmed |
| Sensitive field | Needs L5 to submit; refused with a reason otherwise |

**Rows.** Each row ends as one of: create (key not found; makes a manually registered asset, requires every required field), update (key found and at least one value differs), unchanged (key found, nothing differs), rejected (with row, column and reason). A repeated key is rejected on the repeated rows. Creation can be turned off, in which case unknown keys are rejected. Uploading the same file twice changes nothing the second time.

**Modes (DAT-033).** *Stop if any row is rejected* (default): nothing can be submitted until all rows pass. *Apply the valid rows*: rejected rows are skipped and reported.

**Preview (DAT-032).** Counts of create, update, unchanged and rejected; for each create and update the before and after values; for each rejected row the row number, column and reason. The rejected rows download as a file with the original columns and a Reason column.

**Upload states.** refused (the submission was not accepted; nothing is waiting; kept as evidence), pending (waiting for approval), approved (applied), rejected (nothing changed), undone (values restored; assets changed since are skipped and listed). Submit: L4, L5 or data-import-admin. Approve or reject: an L5 or a tenant administrator who is not the submitter. Approval is bound to the file hash and preview; if target assets change before approval, the preview is rebuilt and approval asked again (DAT-022, DAT-034).

**Evidence (DAT-038).** For every run, refused ones included: the original file byte for byte, its SHA-256, the options, the preview, the rejected-rows file, the step log with level and time, the decision and reason, the before and after values, and the audit events. One bundle can be downloaded.

**After applying.** One batch record with who, when, file name and hash, counts and per-row before and after values; the asset-changed email (Appendix I); a manually registered asset shows its origin and merges with a discovered one by identity key, the source winning for discovered fields and the upload for managed fields (DAT-036).

## Appendix L — Conflicts found and how they were resolved

Found when v3.0 and v4.0 were consolidated, and since.

| # | Conflict | Resolution | Decision |
|---|---|---|---|
| 1 | Deployment approval in OmniOps versus CI/CD protection rules | Deployment approval is a recorded gate only; it never replaces CI/CD rules (ENG-006) | DEC-04 |
| 2 | Run states differ between versions and the agentic spec | One reconciled set of 14 states, including PARTIAL and SKIPPED (JOB-005) | None |
| 3 | "Savings" used for estimates and for verified results | Split into SavingsOpportunity (estimate, L5-approved assets only) and RealizedSavingsLedgerEntry (billing-verified) (FIN-005, DAT-003) | DEC-06 |
| 4 | Stale state model mixes decision state with evidence completeness | Five decision states plus a separate coverage attribute (section 5.2, EVD-008) | NEW |
| 5 | An L5 may initiate and approve | An L5 never decides their own request. **Changed 7 Dec:** a single L5 is allowed; another L5 or a tenant administrator decides an L5's request (GOV-004, Appendix H) | DEC-05 |
| 6 | Who can unlock a protected asset is undefined | L5 only (GOV-006) | DEC-01 |
| 7 | L3 and L4 identical; L1 and L2 differ only in visibility | Kept five tiers with the matrix in Appendix F | DEC-02 |
| 8 | No reassessment cadence for approved-stale assets | Weekly reassessment job (JOB-009) | NEW |
| 9 | Prototype data could be mistaken for real | Persistent SAMPLE label (PRN-012) | None |
| 10 | DEC-14: user-defined data early versus log volume needing quota and storage work | User-defined asset types in release 1; user-defined data types (logs and similar) in release 2. Confirmed by the product owner 7 Dec | DEC-14 |
| 11 | DEC-17: event-driven discovery versus outbound-only BYOC collectors | Collectors pull from a customer-side event feed or relay; balance of real time and near real time is adaptive (DAT-024 to DAT-028). Confirmed 7 Dec | DEC-17 |
| 12 | Dual read for schema changes (30 days) versus short log retention | Dual read lasts the shorter of 30 days and the type's retention (DAT-018) | None |
| 13 | "Change tenant settings" given to L4 and L5 by level | Now needs the tenant administrator role at any level; schedules stay with L4 and L5 (ROL-009, DEC-19) | DEC-19 |
| 14 | Notifications opt-in (earlier default) | Email by default; approval emails cannot be switched off (NTF-004, DEC-08) | DEC-08 |
| 15 | ARC-004 listed FastAPI as the API candidate while the build used TypeScript (ADR-0002) | TypeScript on Node decided; FastAPI dropped (DEC-21) | DEC-21 |
| 16 | Proposed extra roles versus a simple model | No extra roles; one master role per page (DEC-20) | DEC-20 |

**Gaps closed during consolidation.** Approvals bind to exact payload and evidence hashes and expire; "unknown is not negative"; freshness measured from the source timestamp, not the schedule; accessibility criteria and measurable usability targets; agent identities that do not inherit a user's permissions.

**Traceability.** The requirement IDs are checked by script on every change: all IDs unique, none cited in code or tests without a definition here. A formal per-requirement matrix from the archived v3 and v4 PDFs is not needed (DEC-25): this document states every requirement in full. Content that existed only in v3 (dashboards, notifications, charts) is kept in section 12.

## Appendix M — Review findings and their status

Multi-role review (UI/UX, solution architect, DevOps, development lead, QA), 7 Dec 2026. Findings about the prototype describe the prototype only; it is non-production (DOC-007).

| ID | Sev | Finding | Status |
|---|---|---|---|
| UX-R1 | Med | Sort-arrow glyph under the minimum text size (NFR-008) | Fixed |
| UX-R2 | Med | Row links and stacked health bar below the 24px minimum target | Fixed |
| UX-R3 | Low | Charts reused one hatch pattern ID | Fixed |
| UX-R4 | Med | Header plus a filter box under every column pushes the first row to the fold; collapse filters behind a toggle | Open |
| UX-R5 | Med | Long Source values make the catalog table uneven; truncate with a tooltip | Fixed |
| UX-R6 | Med | The Define a data type dialog is one long scroll; split into steps | Open |
| UX-R7 | Low | Fonts load from Google Fonts; production should self-host | Open |
| UX-R8 | Low | The prototype loses state on reload; persist with a Reset demo action | Open |
| UX-R9 | Low | Long left navigation; collapsible groups and promoted workspaces | Open |
| UX-R10 | Med | Keep as named design rules: answer-first headlines, unknown drawn as hatching, disabled actions that say why, tables becoming cards on mobile | Open |
| ARCH-1 | High | Where user-defined records live | Partly addressed: one catalog (ARC-008, DAT-011 to DAT-014, DEC-16); engine per kind still to confirm |
| ARCH-2 | High | Tenancy isolation | Decided: multi-tenant (ARC-007, ARC-009 to ARC-011, DEC-11); dedicated-tier scope open |
| ARCH-3 | Med | Schema versioning without compatibility rules | Addressed (DAT-017 to DAT-021, ACC-023) |
| ARCH-4 | Med | Watermark and run facts | Addressed (JOB-026 to JOB-028, Appendix E, ACC-024) |
| ARCH-5 | Med | Evidence invalidation beyond reruns | Addressed (DAT-022, DAT-020) |
| ARCH-6 | Med | Log sources missing from connector priority | Addressed (DEC-07: release 2) |
| ARCH-7 | Low | Catalog missing from the six planes | Addressed (ARC-008) |
| OPS-1 | High | Alerting after repeated failure | Addressed (JOB-029) |
| OPS-2 | High | Backpressure and read-rate caps for logs | Partly addressed (DAT-015, DAT-016, ARC-009, Appendix D); per-source caps and auto-pause open |
| OPS-3 | Med | Full versus incremental run concurrency | Addressed (JOB-030) |
| OPS-4 | Med | BYOC collector heartbeat and version window | Addressed (ARC-012) |
| OPS-5 | Med | Restore order | Addressed (NFR-009) |
| OPS-6 | Low | Definitions as code | Addressed (DAT-023) |
| DEV-1 | High | Open decisions block build | Addressed: DEC-01 to DEC-20 decided or proposed; conflicts flagged and confirmed |
| DEV-2 | High | No authorization matrix | Addressed (Appendix F, Appendix H) |
| DEV-3 | Med | Prototype code is not a base | Addressed (DOC-007) |
| DEV-4 | Med | Field editor specification | Addressed (UX-019) |
| DEV-5 | Med | Phase mapping for the catalog | Addressed (DEC-14) |
| DEV-6 | Low | Requirements tagged NEW need sign-off | Open (DOC-005) |
| QA-1 | High | ACC criteria lack measurable thresholds | Partly addressed (ACC-025); per-criterion table still to write |
| QA-2 | High | No test data for catalog and retry features | Addressed (Appendix G) |
| QA-3 | Med | No v3/v4 to Master matrix or omissions list | Closed: not needed (DEC-25) |
| QA-4 | Med | Prototype checks exist only as local scripts | Open |
| QA-5 | Med | Accessibility checked by script only; manual keyboard and screen reader pass needed (NFR-004) | Open |
| QA-6 | Low | Table filter gives no matching hint | Open |

DEC-10 values (scale, SLOs, retention, RPO, RTO) are assumptions to validate with design partners.

## Appendix N — Build status (7 December 2026)

Facts about what exists, so this document needs no other to say where the work stands.

| Area | State |
|---|---|
| Prototype | Single-file clickable prototype with sample data in memory: tenant app screens including Licences and Renew or replace, an Operator console with 8 console screens and 6 Commercial screens (38 tenant screens in all, including Support access, where a tenant super administrator answers OmniOps support requests) for OmniOps staff, and the earlier workspaces including MCP repository, Bulk Uploads, Executive Scorecard, Cost Program, Tier Compliance, About, Help and How OmniOps is doing (sample), people and roles, email delivery settings. Non-production |
| Core logic | Tested packages: domain (authorization, stale governance, approvals, savings, service tiers and standards, cost-reduction initiatives), catalog (types, schema changes, frequency guidance, freshness, bulk upload planning), collector (incremental runs, retries, rate limits, leases, failure tracking), notify (who is emailed, delivery, per-tenant email settings, quiet hours and digests), mcp (entries, lifecycle, agent tool rules) |
| API | Development API: types and schema changes, runs, stale governance, audit, notifications with personal quiet hours, digests and in-app only, tenant roles and email settings, MCP repository, bulk upload (template, preview, submit, approve, reject, undo, evidence; CSV and .xlsx), default viewer access for people vouched for by an identity source. Development-only login by header; production uses single sign-on |
| Tests | About 340 automated tests; every line covered and about 98% of branches; run on every push |
| Data | SQLite for development. The PostgreSQL schema (four migrations, every table partitioned by tenant with row-level security, control-plane tables, lifecycle procedures), a storage interface with SQLite and PostgreSQL implementations and a tenant registry and router are written; the migrations and SQL checks were run against PostgreSQL 16, and the adapter with the real driver runs in CI only. The API serves from PostgreSQL when `DATABASE_URL` is set, and from SQLite otherwise; the real `pg` driver is exercised by CI only. Collected records and watermarks are held in memory |
| Not built | Web application beyond the prototype; real connectors; the single sign-on and directory sync itself (the hook for it exists); SMTP and Amazon SES sending (Resend, webhook relay and test outbox work); a scheduled daily digest run (the digest operation exists); collected records and watermarks in the database (held in memory); the API's use of PostgreSQL (SQLite today); reading .xlsx in the prototype (the API reads it) |
| Technology | TypeScript on Node for packages and API (DEC-21) |
| Hosting | The prototype is published on GitHub Pages. The API has deployment files for Railway (DEC-24); whether a Railway service is running is not confirmed from the repository |

## Appendix O — Accessibility, dark mode and phone review record (release 1.1)

Checked by script and by keyboard in one browser (Chrome). This is not a claim of WCAG conformance; the manual pass in QA-5 is still owed.

### What was checked, and how

Everything ran in headless Chrome driven by Playwright against the built file, with the network blocked. No axe or other external checker was used; the checks are small scripts written for this prototype (kept in the session scratchpad, not in the repository).

| Check | Scope | Result |
|---|---|---|
| Structure, names, labels, tables, ids, aria references, tab order, focus ring, touch target, text size, off-screen and clipped content, chart label overlap, contrast of every text node | 36 screens x 2 widths (1280, 390) x 2 themes = 144 views, plus 124 more views for every tab on every screen | 0 findings after the fixes (see below) |
| Token contrast | 68 pairs per theme, 136 in all, read from the live computed styles; the System theme was also checked to equal the explicit one under each device setting | All text pairs at 4.5:1 or more. Two non-text pairs stay under 3:1 by design: the fixed amber and serious status fills on white (1.82 and 2.46), which have a darker edge, an icon and words |
| Palette validator (dataviz skill), series | Light on white and on the page ground, dark on the dark panel and page | Pass on every check, light and dark (worst adjacent colour-blind difference 9.7 light, 11.1 dark; contrast 3:1 or more) |
| Palette validator, green and red meter fills | Light and dark, on the meter track | Pass after the change |
| Keyboard walkthrough | 42 checks: theme menu, asset drawer, approve dialog, Hand out, search palette, table filter, tour, chat | 42 of 42 pass |
| Accessibility tree | Chrome's full tree for every screen (no unnamed interactive node); readable dumps of 6 screens (shell, dashboard, approvals, inventory, topology, help) | Reads sensibly after the fixes |
| Phone screenshots | 390 px, device scale 1, all 36 screens, light and dark, saved under `/tmp/shots` and `/tmp/montage` (not in the repository) | Looked at 23 of the 33 side-by-side sheets by eye (about 26 of 36 screens; imports, ownership, progress, reports, security, stale, team health, teams and most of tiers were not looked at). Some were looked at before the last layout fixes; those fixes were re-checked by the scans and by re-viewing the tiers and topology sheets |

### What was found and fixed

Counts are findings before the fix, summed over the views above.

- **Dark mode did not exist.** All colours were literals in CSS and in the chart code. They are now tokens; about 80 lines of script code that held colour literals were changed with `var(--...)` so charts, meters and swatches follow the theme. A System/Light/Dark menu was added to the top bar.
- **Heading order.** The sidebar group titles were h2 and came before the h1 (144 views); 32 screens went from h1 straight to h3 (128 views). The sidebar titles are no longer headings and the outline is made gap-free when each screen is drawn.
- **Names and roles.** `aria-label` on plain div and span (navigation container, four badge kinds, 576 findings) did nothing for screen readers; the navigation is now a `nav`, badges carry hidden text and the items are real links. The user button had no name on a phone (its text is hidden there). About 100 repeated row buttons ("Open", "Review", "Confirm", "Assign owner") on 12 screens now carry the row name. The search palette had no field label, a list with no name and no count announcement; it has all three. Table sort buttons for a column without a heading had no name (12), empty column headings (28) and filter-row headings without scope (308) were fixed. FAQ buttons pointed `aria-controls` at panels that did not exist when closed (192).
- **Charts.** The dependency map and the clickable stacked bars sat inside `role="img"`, which hides their buttons from assistive technology. The map is now a named group in a labelled scroll region; the bar segments are mouse-only and the legend buttons are the keyboard path.
- **Keyboard and focus.** On a phone the closed navigation drawer was still tabbable while off screen; it is now hidden until opened, the menu button reports expanded, Escape closes it and returns focus. The two small menus (theme, user) gained arrow-key movement. The search palette's field had no focus indicator.
- **Announcements.** Toasts were created on first use (often not announced); there is now one polite live region created at start, and the toast pauses while hovered or focused.
- **Legibility and targets.** Badge text 11.5 px raised to 12 (144 views); row links, sort buttons and map-edge hit areas raised to 24 px; the sort glyph (4.49:1) and step numbers (white on white, a bug that predates dark mode) fixed; placeholder text now uses the muted ink in both themes.
- **Colour.** Three of four series colours in light mode were under 3:1; they were deepened and re-validated. The green and red meter fills were hard to tell apart for red-green colour blindness (difference 4.5 in light, 3.7 in dark); both were re-stepped. Graph edges and the neutral fill were darkened to 3:1.
- **Phone layout (seen in screenshots).** Line chart date labels ran into each other on narrow charts; bar chart labels overlapped on the cost screens; a chart mark label ran off the edge; the Tier filter buttons were clipped; panel titles were squeezed beside a status pill; a long pill ran off the screen on the Admin autonomy tab; two-column summary tiles were indented wrongly when there were five (and on desktop); the topology map gave no hint that it scrolls. All fixed.
- **Printing.** Printing from a dark theme switches to the light tokens for the print and back afterwards. The board pack is a separate page with its own styles and was not changed.

### Known limits and not verified (read before relying on this)

- **No real screen reader.** Nothing was heard in NVDA, JAWS, VoiceOver or TalkBack. "Reads sensibly" means the accessibility tree and the Playwright snapshot look right, not that speech was tested. Playwright's text snapshot shows an h3 as level 3 even where the page sets `aria-level` 2; Chrome's own tree shows the corrected level.
- **No real device.** No phone or tablet was used. Touch behaviour, pinch zoom, on-screen keyboard, iOS Safari and Android Chrome were not tested. "Phone width" means a 390 px desktop viewport.
- **One browser engine.** Chrome only. Firefox and Safari were not run (focus rings, `color-scheme` form controls and `:focus-visible` can differ).
- **Not tested at all:** forced-colours or high-contrast mode, 200% and 400% zoom, large OS text size, reduced-transparency, right-to-left, a real colour-blind observer (only the validator's simulation), voice control.
- **Screenshots.** About 26 of 36 screens were looked at; the rest only through the automated overflow, clipping and overlap scans.
- **Rows that act as buttons.** In tables that open a record, the whole row is focusable and also holds a "Open" button, so a keyboard user meets two tab stops per row. Both work; it is noisy. Not changed.
- **Stacked-bar segments** under 24 px are mouse-only by design; their legend rows are the equivalent control.
- **Amber and orange fills** stay under 3:1 on white (fixed status palette); they rely on the darker edge, icon and words. A person with low vision may still find a lone amber dot faint.
- **Architecture tab on the About screen** was not edited (another agent owns it). Its diagrams were scanned like every other screen and passed, including the name check.
- **Contrast scan limits.** It reads the computed colours of text over solid backgrounds; text drawn over a gradient or a hatch would be reported separately and none was found, but text over images or in the tooltip while visible was not exercised on every chart.
- The manual keyboard and screen reader pass called for by QA-5 is still owed before this can be called WCAG 2.2 AA conformant. This record supports a claim of "checked by script and by keyboard in one browser", not conformance.
