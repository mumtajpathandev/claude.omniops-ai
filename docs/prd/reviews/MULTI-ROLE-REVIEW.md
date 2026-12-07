# Multi-role review: Master PRD 5.0-draft.2 and prototype v4

Reviewed 7 Dec 2026 by role. Each finding has an ID, severity (High, Medium, Low), a recommendation, and a status: **Fixed** (trivial, done in this pass) or **Open** (needs a decision or real work). Findings about the prototype describe the prototype only; it is non-production (DOC-007).

## What was checked
- Master PRD read end to end for ID integrity: 262 IDs defined, none duplicated, none referenced but undefined (script).
- Prototype: every workspace loaded at desktop and 390px width with no console errors; automated checks for unnamed controls, unlabelled inputs, text under 12px, touch targets under 24px, horizontal scroll and duplicate element IDs; regression runs of the table, rerun, retry-log, chart and catalog flows; load inside a sandboxed frame.
- Not checked: screen reader behaviour by ear, real performance at scale, colour contrast by measurement across every state, anything needing a real backend.

## 1. UI/UX expert

| ID | Sev | Finding | Recommendation | Status |
|---|---|---|---|---|
| UX-R1 | Med | Sort-arrow glyph in table headers was 10px, under NFR-008. | Raise to 12px. | Fixed |
| UX-R2 | Med | Row-name links were 21px tall and the stacked health bar was 16px tall, under the 24px minimum target. | Raise both to 24px. | Fixed |
| UX-R3 | Low | Several charts drew the "unknown" hatch pattern with the same element ID, which is invalid HTML and can paint the wrong chart. | One ID per chart. | Fixed |
| UX-R4 | Med | Table header plus a filter box under every column takes about 90px before the first row. On a 900px laptop the first row of the catalog sits at the fold. | Collapse column filters behind a "Filters" toggle, open by default only when a filter is active. | Open |
| UX-R5 | Med | Long Source values (the assets row lists 14 sources) wrap to three lines and make the catalog table uneven. | Truncate to one line with the full text in a tooltip and the drawer. | Fixed 7 Dec. |
| UX-R6 | Med | The Define a data type dialog is one long scroll with 11 fields. | Split into three steps (what, how often, who) or group with headings. Keep one primary action. | Open |
| UX-R7 | Low | Fonts load from Google Fonts. Offline or behind a proxy the prototype silently falls back, so what a reviewer sees differs by network. | Inline a subset or specify the fallback stack deliberately; the production app should self-host. | Open |
| UX-R8 | Low | The prototype keeps state in memory. A new data type, a rerun or a dashboard change vanishes on reload. This is stated in notes but a first-time reviewer will lose work. | Persist demo state in the safe localStorage wrapper with a visible "Reset demo" action. | Open |
| UX-R9 | Low | The 18 workspaces make a long left navigation. | Keep groups collapsible and remember the open groups; promote the five most used per role. | Open |
| UX-R10 | Med | Strong: the answer-first headline per page, unknown drawn as hatching, disabled actions that say why, and tables turning into cards on mobile. These match the usability-as-USP goal and should be kept as design rules. | Add them to the design system as named patterns. | Open |

## 2. Senior solution architect

| ID | Sev | Finding | Recommendation | Status |
|---|---|---|---|---|
| ARCH-1 | High | A user-defined data type (DAT-004) implies a generic ingestion and storage path. The PRD names PostgreSQL, ClickHouse and Neo4j but does not say where user-defined records live. Assets suit relational plus graph; logs and metrics do not belong in PostgreSQL. | Add an architecture decision: storage class per data kind (relational for assets and records, columnar or object storage for logs and metrics), with the catalog as the metadata layer. Needs a new DEC. | Partly addressed (7 Dec): ARC-008 and DAT-011 to DAT-014 put assets, incidents and user-defined data and asset types under one catalog, so users can view and process them together; the engine per kind is still to be decided. |
| ARCH-2 | High | Tenancy isolation (DEC-11) is still undecided, and it now also governs per-tenant schemas, quotas and field-level redaction for custom types. | Decide before any schema work; the data catalog makes the decision more expensive to defer. | Decided 7 Dec: multi-tenant (ARC-007, ARC-009 to 011, DEC-11). Dedicated-tier scope still open. |
| ARCH-3 | Med | Schema versioning (DAT-006) said "new version per field change" without compatibility rules. | Done in the PRD: change classes, dual read, field IDs, impact preview, audit (DAT-017 to DAT-021, ACC-023). | Addressed 7 Dec |
| ARCH-4 | Med | Incremental collection depends on a reliable watermark; the connector contract did not declare it, and runs did not record enough to explain gaps. | Done in the PRD: watermark declaration, clock and skew handling, the full list of facts every run captures (JOB-026 to JOB-028, Appendix E, ACC-024). | Addressed 7 Dec |
| ARCH-5 | Med | Derived data (savings, stale state, approvals) is bound to evidence hashes. If a rerun or schema change rewrites evidence, dependent approvals must invalidate. ACC-017 covers rerun; schema change and reconciliation deletions are not covered. | Extend the invalidation rule to any change of evidence for a bound payload. | Addressed 7 Dec: DAT-022 (any evidence change invalidates dependents), DAT-020. |
| ARCH-6 | Med | Sources for custom data types (for example Splunk) are listed in the prototype but not in connector priority (DEC-07). | Add log and metric sources to DEC-07 or mark them out of the first release. | Addressed 7 Dec: DEC-07 puts log sources in release 2. |
| ARCH-7 | Low | The "6 planes" model has no place for the catalog. | Place it in the Control plane (definitions) with execution in the Data plane. | Addressed 7 Dec: ARC-008 places the catalog in Control, execution in Data. |

## 3. DevOps architect

| ID | Sev | Finding | Recommendation | Status |
|---|---|---|---|---|
| OPS-1 | High | Retry, backoff, resume and "do not retry 401/403" are specified, but there is no requirement for **dead-lettering and alerting** when a job exhausts its attempts for several days in a row. A silently stale source is the main operational risk of this product. | Add a requirement: after N consecutive failed scheduled runs, raise an alert to the owner and mark the source's dependent views as stale. | Addressed 7 Dec: JOB-029. |
| OPS-2 | High | (Partly addressed 7 Dec: DAT-015, DAT-016, ARC-009, Appendix D.) No requirement for **backpressure and cost limits on logs**. One badly scoped log type can exhaust quota or the customer's SIEM license. DAT-008 covers quota; it does not cover read-rate limits at the source. | Per-source read-rate caps, estimated volume at definition time, and an automatic pause. | Open |
| OPS-3 | Med | The weekly full reconciliation (JOB-015) can be heavy on large estates and overlap with incremental runs. | Define concurrency and priority between full and incremental runs per source, and an off-peak window. | Addressed 7 Dec: JOB-030, Appendix D. |
| OPS-4 | Med | BYOC collectors are mentioned (ARC-006) with no upgrade, version-skew or heartbeat requirements. | Add collector heartbeat, supported version window, and what the UI shows when a collector is out of date. | Addressed 7 Dec: ARC-012. |
| OPS-5 | Med | Backup and restore (NFR-007) has no stated order for restoring the approvals and ledger stores relative to evidence. | Document restore consistency: approvals and ledger are authoritative and restored first. | Addressed 7 Dec: NFR-009. |
| OPS-6 | Low | No requirement for configuration-as-code export of schedules, retry policies and data type definitions. | Add export and import of definitions as versioned files, audited on import. | Addressed 7 Dec: DAT-023. |

## 4. Development team lead

| ID | Sev | Finding | Recommendation | Status |
|---|---|---|---|---|
| DEV-1 | High | Open decisions block build (DEC-01 to 06 and DEC-11 among them). Phase 1 cannot start sensibly without DEC-02, DEC-10, DEC-11. | Hold a decision session and record owners and dates in the register. | Addressed 7 Dec: DEC-01 to DEC-17 decided provisionally; three conflicts flagged. |
| DEV-2 | High | The prototype's permission function `can(action, ctx)` is a good seed for the policy contract, but the PRD has no authorization matrix. ACC-014 requires tests for one that does not exist yet. | Produce the role by action matrix as a table in the PRD or a linked file; derive prototype and tests from it. | Addressed 7 Dec: Appendix F. |
| DEV-3 | Med | The prototype is global-scope JavaScript with shared mutable state (`S`, `DATASETS`). It is fine as a prototype and wrong as a base. | State clearly in the repo README that none of the prototype code is reused; keep it as a behavioural reference only. | Addressed 7 Dec: DOC-007. |
| DEV-4 | Med | The custom field definition (`name: Type`, one per line) is a prototype shortcut. A real form needs per-field rows, a sensitive flag (DAT-007) and a preview of parsed fields. | Specify the field editor in the UX-019 spec. | Addressed 7 Dec: UX-019. |
| DEV-5 | Med | No sizing or phase mapping for the data catalog. It touches ingestion, storage, permissions and UI. | Put DAT-004 to 010 into a named phase; minimum first release should be the built-in types behind the same model, with custom types later. | Addressed 7 Dec: DEC-14 sets release 1 scope. |
| DEV-6 | Low | At least 29 requirements are tagged NEW and need sign-off before they count as scope (DOC-005). | Review them in the same session as the decisions. | Open |

## 5. QA team lead

| ID | Sev | Finding | Recommendation | Status |
|---|---|---|---|---|
| QA-1 | High | ACC criteria are testable in intent, but several have no measurable threshold (for example ACC-016 "no gap and no duplicate" has no sampling or volume, ACC-010 "every chart" has no list). | Attach a test method and data volume to each ACC; list the charts. | Partly addressed 7 Dec: ACC-025 requires a test method and data set per criterion; the per-criterion table is still to write. |
| QA-2 | High | The data-catalog and retry features need test data for: duplicate rows from the overlap window, clock skew, a source that returns data out of order, a deleted record between full reads, a field type change. None are described. | Add a test-data catalogue as an appendix and make it part of ACC-014. | Addressed 7 Dec: Appendix G. |
| QA-3 | Med | The v3/v4 to Master per-requirement traceability matrix and the omissions list were never produced. Claims of "nothing lost" cannot yet be proved. | Generate the matrix from the archived PDFs before sign-off. | Open |
| QA-4 | Med | Prototype automated checks exist only as local scripts. | Move them into `prototype/tests/` with a README so reviewers can rerun them. | Open |
| QA-5 | Med | Accessibility has been checked by script only. WCAG 2.2 AA (NFR-004) needs manual keyboard and screen reader passes on tables, dialogs and charts. | Schedule a manual pass and add results to the review folder. | Open |
| QA-6 | Low | Prototype `dt` filter box accepts any text with no hint on matching rules (case, partial). | Add a placeholder or help line that says "contains, ignores case". | Open |

## Conflicts (all three confirmed by the product owner on 7 Dec)
1. **DEC-05, single-L5 tenants.** GOV-004 blocks an L5-initiated request unless a second L5 exists, with no bypass. This is the safe rule but blocks very small tenants. Decision taken: keep the rule and require an alternate L5 at onboarding. **Confirmed.**
2. **DEC-14, release scope.** You want user-defined data early; the default sequence puts user-defined asset types in release 1 and user-defined data types (logs and similar) in release 2, because log volume needs the quota and storage work first. **Confirmed.**
3. **DEC-17, event-driven discovery in BYOC.** Appendix D prefers change events, but BYOC collectors are outbound-only and cannot receive webhooks. Decision taken: they pull from a customer-side event feed or relay. This adds a component for customers to run; **Confirmed**, with the balance between real time and near real time set adaptively from performance and resource use (DAT-024 to DAT-028).

Also resolved in text: dual-read for schema changes (30 days) conflicted with short log retention; it now lasts the shorter of the two (DAT-018).

## Still open, not a conflict
QA-3 (traceability matrix from the v3 and v4 PDFs), QA-4 and QA-5 (move test scripts into the repo; manual accessibility pass), QA-1 (per-criterion test table), and prototype polish UX-R4, R6, R7, R8, R9. DEC-10 values are assumptions to validate with design partners.

## Fixed in this pass
UX-R1, UX-R2, UX-R3 (prototype). PRD: added DAT-004 to DAT-010, UX-019, USE-012, ACC-020, DEC-15 and a change-log row. ID check passes after the edits.
