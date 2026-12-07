# OmniOps AI PRD review: v3.02 and v4.02 consolidated into the Master PRD

Status: for sign-off. Date: 2026-12-03. Output: `docs/prd/MASTER-PRD.md` (v5.0-draft).

## 1. What was done

- v3.02 and v4.02 were read side by side and against the architecture baseline, HLD, LLD, agentic-operations spec and ADRs.
- One living Master PRD replaces both. Every requirement has a stable ID, and a **Src** column shows its origin: `v3`, `v4`, or `NEW`.
- `NEW` means a proposal added in this consolidation. It is not agreed scope until signed off.
- The v3 and v4 PDFs are archived unchanged in `docs/prd/archive/`. Release snapshots are git tags `prd-vX.Y`.

## 2. Conflicts found and how the Master PRD resolves them

| # | Conflict | Resolution in Master PRD | Needs sign-off |
|---|---|---|---|
| 1 | Deployment approval in OmniOps vs. CI/CD protection rules | Deployment approval is a recorded gate only. It never replaces CI/CD rules (ENG-006) | DEC-04 |
| 2 | Run states differ between versions and the agentic spec | One reconciled set of 14 states, including PARTIAL and SKIPPED | No |
| 3 | "Savings" used for estimates and for verified results | Split into SavingsOpportunity (estimate, L5-approved assets only) and RealizedSavingsLedgerEntry (billing-verified) | DEC-06 |
| 4 | Stale state model mixes decision state with evidence completeness | Five decision states plus a separate coverage attribute (COMPLETE, PARTIAL, UNKNOWN) | Yes (NEW) |
| 5 | An L5 may initiate and approve | An L5 initiator needs a different L5. Tenants with fewer than two L5 approvers are blocked (GOV-004) | DEC-03 |
| 6 | Who can unlock a protected asset is undefined | Proposed: L5 only | DEC-01 |
| 7 | L3 and L4 have identical permissions; L1 and L2 differ only in visibility | Flagged, not resolved. Real difference or merge the tiers | DEC-02 |
| 8 | No reassessment cadence for approved-stale assets | Scheduled reassessment job (JOB-009) | Yes (NEW) |
| 9 | Prototype data could be mistaken for real | Persistent SAMPLE label required (UX rule) | No |

## 3. Gaps closed (all marked NEW unless noted)

- Approvals bind to exact payload and evidence hashes and expire (SEC, GOV).
- "Unknown is not negative": missing evidence is never counted as healthy or as supporting stale.
- Freshness is measured from the source timestamp, not the schedule.
- Accessibility acceptance criteria (ACC) and measurable usability targets (MET, USE).
- Agent identity: service identities that do not inherit the user's permissions.

## 4. Traceability summary

- 229 requirement IDs defined, 229 referenced, none missing, none duplicated (checked by script).
- Section-level mapping was checked by reading; a formal per-ID matrix v3/v4 to Master is not yet generated. v3-only content (dashboards, notifications, charts) is retained under section 12.
- A line-by-line omissions list (anything in v3 or v4 deliberately left out) has not been produced. Treat that as an open review item before sign-off.

## 5. Downstream impact

| Document | Change needed |
|---|---|
| Architecture baseline, HLD | Add the coverage attribute, SavingsOpportunity vs. RealizedSavingsLedgerEntry split, 14 run states |
| LLD | Approval payload and evidence hash binding; separation-of-duties check in the policy service; expiry handling |
| Agentic-operations spec | Align run states; service identities; reassessment job |
| ADRs | New ADR for DEC-04 (deployment gate) and DEC-06 (decommissioning ownership) once decided |
| Prototype | Rebuilt against the Master PRD (see `prototype/UI_DESIGN_NOTES.md`) |

## 6. Decisions needed (DEC register)

Proposed defaults are in the Master PRD section 19. The ones that block design or build: DEC-01 (unlock authority), DEC-02 (L3/L4 difference), DEC-03 (single-L5 tenants), DEC-04 (deployment approval role), DEC-06 (who runs decommissioning).

## 7. Limits of this review

- It is a document review. No product owner, security or legal sign-off has happened.
- Every `NEW` item and every proposed default needs a person to accept or change it.
