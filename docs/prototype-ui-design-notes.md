# Prototype design notes

Goal: usability is the differentiator. Every page opens with the answer, then the evidence, then the action.

## Principles
- **Answer first.** Each page headline is a sentence computed from the data ("2 decisions need you, 1 expires today").
- **Every number drills somewhere.** Stat tiles, bars and chart marks filter or navigate.
- **Never hide what is unknown.** Hatched fill and "Unknown" labels; unknown is never counted as healthy.
- **Disabled actions explain themselves.** A blocked button shows the reason, and the reason is also printed beside the action.
- **SAMPLE is always visible.** All data is invented.
- **Governance is visible, not buried.** Separation of duties, expiry and "what this does not do" appear in the dialog where the decision is made.

## Tokens
Ground `#eef1f0`, panel `#fff`, ink `#14171a`, accent `#1757ac`; status colors good/warn/serious/crit always with icon and text; series blue `#257de0`. Font: Instrument Sans with system fallback. Minimum text 13px. Sentence-case labels, no all-caps.

## Layout
Left navigation in five groups, a top bar (search, SAMPLE chip, decisions, demo user), page, and an optional right rail "Needs you" (open by default only on wide screens). Breakpoints 1380 / 1100 / 920 / 700 px. Tables become cards on mobile.

## Interaction
Command palette (Ctrl or Cmd K, or `/`), hash routing, dialogs and drawers with focus trap and Escape, keyboard-navigable charts, "View as table" on every chart, drag or Earlier/Later to arrange dashboard widgets, Undo on widget removal. Storage failures are tolerated.

## Deliberately avoided
Identical card grids for everything, color-only status, dual-axis charts, tracked all-caps labels, fake precision, and fake "AI confidence" without evidence.

## Screens added 7 December 2026
- **MCP repository**: table of allowed and org-built MCPs with status, origin and tools; a drawer shows read and write tools, the copyable setting with a vault placeholder, and submit, approve, reject and block actions. The submitter cannot approve their own entry; disabled buttons say why.
- **People and roles** (Admin): a person holds one level plus any number of named roles; super administrator is transferred, not added.
- **Email delivery** (Admin): provider, sender and vault reference; secrets are refused.
- **Bulk Uploads** (Governance workspace, UX-024): a heading that says how many uploads wait for you, a how-it-works strip, a three-step guided dialog (choose file, check preview, submit), a list of uploads, and a drawer per upload with a progress strip, Approve, Reject and Undo (disabled with the reason for the submitter), the reviewed preview, and the evidence: check value, original file, rejected rows, run log, evidence bundle. Refused submissions are listed too.
- Everyone in the directory is a viewer by default; the People and roles panel says so.
- **Single L5**: approving an L5's request is allowed for another L5 or a tenant administrator; the Approve button explains who can act.
- Email notifications default to on.

## Executive screens (release 1, PRD UX-025 to UX-027)
- **Executive scorecard** (Command, first): answer sentence, six tiles (spend against budget, verified saving, Tier 0 and Tier 1 compliance, overdue initiatives, runbooks in date), compliance by tier, systems needing attention, cost program by team. Each tile opens its screen.
- **Cost program** (Governance): initiatives with status, hand out (L4+ or tenant administrator), progress by owner, confirm saving (L5 who is not the owner, names the billing report). Verified and target savings never added together. Team view shows facts only, no ranking of people.
- **Tier compliance** (Governance): the standard per tier on the page, roll-up with meters (green meets, hatched unproven, red fails), runbook coverage, systems table filtered by tier, team and gap, drawer checklist with "Hand to owner". Missing proof is Unknown, never Pass.

## Support and self-reporting (PRD UX-028 to UX-030)
- **About**: nine tabs (Objective, Screens, Architecture, Tech specs, AI policy, Security, Run & test, Limits, Roadmap) as a keyboard tablist.
- **Help**: searchable FAQ (48 questions with source IDs), a 10-step demo tour that moves between real screens, and a rule-based help assistant (no AI call, no network; says when it has no answer).
- **How OmniOps is doing**: sample series over 30, 90 or 365 days: assets added/updated/deleted, incidents covered, automated fixes funnel, files reviewed and recommendations given, approved and implemented. Table view and CSV beside each chart; definitions printed on the page.

## Known limits
No dark mode. Fonts load from Google Fonts (falls back offline). Sample data only. Not a production build.

## Build
`node prototype/build.js` inlines `src/*.js` and `src/styles.css` into `prototype/index.html`.

## Release 1.1 screens (PRD section 6C)
Commitment coverage (Intelligence; its own cost recommendations queue, advisory only), Ownership and tagging (Governance), Trends (Command), People, Teams and Team data health (People group), Glossary and Why can't I do this? (Support), weekly executive digest preview and board pack export (from the Executive scorecard). Wide data tables scroll inside their panel. Rule for every fact: show its source, when it was last confirmed, and any disagreement (planned in 6D).

## Release 1.2 prototype additions (draft.12)

- **Operator console** (PLT-001 to 030): a separate audience with an orange top edge, a "Operator console" badge and its own navigation. Screens: Tenants, Tenant detail, Create and provision, Platform health, Support access, Platform audit, Operators and roles, Open tenant app. Tenant users get "This page is not available to your role".
- **Commercial group** (COM-001 to 040): Plans and pricing, Signups and requests, Subscriptions and billing, Onboarding and offboarding, Support, Marketing content. Every price and customer is invented; claim checker blocks fabricated proof.
- **Licences** and **Renew or replace** (LIC-001 to 024), Governance group: expiry flags, renewal link, suggestions as cost recommendations, a decision advisor for licences, cloud provider and buy vs build AI, a paid proof of concept and a build-with-OmniOps request. Requests land in the console queue.
- **Support access** (tenant app, Platform group): where the tenant super administrator approves or declines OmniOps support requests (UX-065).
