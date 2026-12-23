# OmniOps API contract (signed-in web app)

Single contract between the API (`apps/api`) and the front end (`apps/web`). The API owner updates this file; the front end only reads it.
Requirement IDs refer to `docs/prd/MASTER-PRD.md` (APP-001 and following, SEC-04x, section 15.2). Status: **draft, being implemented**; a route marked (planned) is not live yet.

## Conventions

- JSON in, JSON out, `content-type: application/json`. All paths are under `/v1` (the front end itself is served at `/`, the offline prototype at `/prototype/`).
- Errors always: `{ "error": { "code": "UPPER_SNAKE", "message": "Plain sentence for a person." } }`. The front end shows `message`.
- Status codes: 400 bad JSON or malformed body (`BAD_JSON`, `BAD_REQUEST`), 401 not signed in (`UNAUTHENTICATED`), 403 signed in but not allowed (`ROLE_TOO_LOW`, `NEEDS_TENANT_ADMIN`, `SELF_APPROVAL`, `REALM_MISMATCH`, `CSRF`, ...), 404 `NOT_FOUND`, 409 state conflict (`BAD_STATE`...), 422 invalid input (`*_REQUIRED`, `*_INVALID`), 429 sign-in throttled (`TOO_MANY_ATTEMPTS`, with `Retry-After` seconds).
- Money is a number in US dollars per month. Dates are `YYYY-MM-DD`, timestamps are ISO 8601 UTC.
- Every tenant list response carries `"sample": true|false`. `true` means the tenant holds the labelled SAMPLE demo data (Acme Demo); the screen must show a "SAMPLE DATA" label. A tenant created fresh in production has `"sample": false` and empty lists.

## Authentication model

- Browser: `POST /v1/auth/login` sets two cookies. `omniops_session` is HttpOnly, SameSite=Lax, Path=/, `Secure` when the request came over https, signed, expires in 8 hours; every login issues a new session id (rotation). `omniops_csrf` is readable by script (same flags except HttpOnly).
- **CSRF.** Every `POST`, `PUT`, `PATCH`, `DELETE` that is authenticated by the cookie must send the header `x-csrf-token: <value of the omniops_csrf cookie>` (the login and `/v1/me` responses also return it as `csrfToken`). A missing or wrong token, or an `Origin` header that is not this site, gives `403 CSRF`. `GET` needs nothing. `fetch` calls must use `credentials: 'same-origin'`.
- **Realms.** `realm: "tenant"` sessions use tenant routes only; `realm: "platform"` sessions (OmniOps staff) use `/v1/platform/*` and `/v1/me`, `/v1/auth/*` only. The wrong realm gets `403 REALM_MISMATCH`.
- A request with no valid session gets `401 UNAUTHENTICATED`; the front end then shows the sign-in page. A session that was revoked or expired is the same 401.
- The development `x-principal` header and the OIDC / SCIM routes keep working unchanged and are not used by the web app.

## Auth routes

### POST /v1/auth/login  (public)
Request `{ "email": "string", "password": "string", "realm": "tenant" | "platform" }`.
200 `{ "csrfToken": "string", "expiresAt": "ISO", "me": <Me> }` and the cookies above.
401 `INVALID_CREDENTIALS` "Email or password is not right." (identical for an unknown email, wrong password or wrong realm). 429 `TOO_MANY_ATTEMPTS` "Too many attempts. Try again in N minutes." after 5 failures for the same email and address in 15 minutes (lockout 15 minutes), with `Retry-After`. 400 `BAD_REQUEST` for a missing field.

### POST /v1/auth/logout  (cookie, CSRF)
Revokes the session and clears both cookies. 200 `{ "ok": true }`. Without a session also 200 (idempotent).

### GET /v1/me  (any signed-in session)
```
Me = {
  id, name, email,
  realm: "tenant" | "platform",
  tenant: { id, name, sample: boolean } | null,      // null for platform
  level: "L1".."L5" | null,                           // null for platform
  roles: string[],                                    // tenant: tenant-super-admin, tenant-admin, mcp-dashboard-admin, data-import-admin, agent-admin, auditor, repo-reviewer, deploy-approver (implied roles included); platform: platform-super-admin | platform-admin | platform-support
  permissions: { [action: string]: boolean },         // tenant: view, program.delegate, program.confirm, team.edit, team.confirm, tenant.config, tenant.identity, tenant.admins, roles.grant, audit.read, import.submit, import.approve, stale.initiate, ...; platform: platform.tenants.read, platform.tenants.create
  csrfToken: string | null,                           // present for cookie sessions
  session: { expiresAt: "ISO" } | null
}
```
The permissions object is a convenience for hiding controls; the server decides every request.

### GET /v1/auth/sessions  (cookie)
200 `[{ "id": "short id", "createdAt", "expiresAt", "current": boolean, "userAgent": "string" }]` for the signed-in person's active sessions.

### DELETE /v1/auth/sessions/:id  (cookie, CSRF)
Revokes one of your own sessions. 200 `{ "ok": true }`, 404 `NOT_FOUND`.

### POST /v1/auth/accept-invitation  (public)
Request `{ "token": "string", "name": "string", "password": "string (12+ characters)" }`. Creates the first tenant super administrator of a new tenant. 201 `{ "ok": true, "email": "string", "tenant": { "id", "name" } }`. 422 `INVITATION_INVALID` (unknown, used or expired), 422 `PASSWORD_WEAK`.

## Platform routes (realm platform only)

### GET /v1/platform/tenants  (any platform role)
200 `[{ "id", "name", "status": "active"|"suspended"|"offboarding", "createdAt", "sample": boolean }]`.

### POST /v1/platform/tenants  (platform-admin or platform-super-admin)
Request `{ "id": "slug [a-z0-9-]{3,40}", "name": "string", "superAdminEmail": "string" }`. 201 `{ "tenant": { "id", "name" }, "invitation": { "email", "token": "shown once", "expiresAt" } }`. The new tenant has no sample data. 409 `TENANT_EXISTS`, 422 `INVALID_TENANT`. Platform-support gets 403 `ROLE_TOO_LOW`.

## Tenant routes (realm tenant)

All need a signed-in tenant session. "Needs" names the check in `packages/domain` (`authorize`) or the team rule (TEAM-015: `team.edit` = L4 or above or tenant administrator; `team.confirm` = the team's lead, or L4 or above, or tenant administrator). Every change writes an audit entry (`GET /v1/audit`, auditors only).

### GET /v1/scorecard  Needs: view.
200 `{ spend: { total, budget } | null, saving: { verified, target } | null, tiers: [{ tier: 0|1, systems, meeting }], overdue: [{ id, title, dueDate, owner? }], detail: { asOf, systems, tiers: [TierRollup], program: <program rollup> | null } | null }`.
Computed from the tenant's imported data where it has any, otherwise from the live records (systems, initiatives) below. `spend` is `null` (unknown) unless cost lines were imported; it is never estimated.

### GET /v1/systems
Needs: view. 200
```
{ sample, dataLabel: "SAMPLE DATA" | null,
  systems: [System], rollup: [TierRollup], runbookCoverage: [{ tier, systems, withRunbook, inDate }] }
System = { id, name, tier: 0|1|2|3, tierName: "Tier 0", team, teamId: string|null, owner: string, cost: number, runbook: string,
           facts: { ownerAssigned, onCall, monitoring, runbookReviewedDays, sloTarget, sloActual, drTestedDays, drMetRto,
                    restoreTestedDays, criticalOverdue, securityReviewDays },     // SystemFacts of packages/domain; null = not known
           checks: [{ id, label, status: "pass"|"fail"|"unknown", detail }],
           verdict: "meets" | "fails" | "unproven" }
TierRollup = { tier, systems, meeting, pct, failing, unproven, gaps: { [criterionId]: number } }
```
### GET /v1/systems/:id
Needs: view. 200 `System`, 404.

### GET /v1/tiers/standard
Needs: view. 200 `{ tiers: [{ tier, name, meaning, criteria: [{ id, label, maxDays: number | null }] }] }` (`maxDays` null means a yes/no criterion).

### Initiatives
`Initiative = { id, title, kind: "stale"|"rightsize"|"commitment"|"other", team, ownerId: string|null, dueDate: string|null, targetMonthly, verifiedMonthly: number|null, status: "proposed"|"assigned"|"in-progress"|"delivered"|"verified"|"cancelled", billingSource?, note?, verifiedAt?, overdue: boolean }`
- `GET /v1/initiatives` view. 200 `{ sample, initiatives: [Initiative] }`.
- `POST /v1/initiatives` Needs program.delegate. Body `{ title, kind, team, targetMonthly (>0), note? }`. 201 `Initiative` (status proposed). 422 `INITIATIVE_INVALID`.
- `POST /v1/initiatives/:id/delegate` Needs program.delegate. Body `{ ownerId, dueDate }`. 200 `Initiative`. Domain errors: 422 `OWNER_REQUIRED` `DATE_REQUIRED`, 409 `BAD_STATE`.
- `POST /v1/initiatives/:id/advance` Needs: the owner of the initiative, or program.delegate. Body `{ to: "in-progress"|"delivered"|"cancelled" }`. 200 `Initiative`. 409 `BAD_STATE`, `OWNER_REQUIRED`.
- `POST /v1/initiatives/:id/verify` Needs program.confirm (L5, not the owner). Body `{ billingSource, measuredMonthly }`. 200 `Initiative` with `verifiedMonthly`. 403 `SELF_APPROVAL`, 409 `BAD_STATE`, 422 `SOURCE_REQUIRED` `AMOUNT_INVALID`.
- `GET /v1/program/rollup` view. 200 `{ sample, target, verified, inFlight, open, overdue, byTeam: [{ team, initiatives, target, verified, overdue }] }`.

### Teams and people
```
Team = { id, name, leadId: string|null, memberIds: string[], costCentre: string|null, parentTeamId: string|null,
         sources: { [field]: { source, observedAt } },
         systems: number, monthlyCost: number,
         confirmation: { due, overdue, daysSince: number|null, daysOverdue, last: { by, at, result: "confirmed"|"corrected", note } | null } }
```
- `GET /v1/teams` view. 200 `{ sample, teams: [Team], findings: [TeamFinding], summary: { problems, teams, byKind }, sources: [{ source, observedAt }] }` (`TeamFinding` as in `packages/domain/src/teams.ts`).
- `POST /v1/teams` Needs team.edit. Body `{ teamId, fields: { name?, leadId?, memberIds?, costCentre?, parentTeamId? } }` edits; or `{ teamId, merge: true, preview?: boolean }` proposes the merged record from the stored source snapshots (`proposeTeam`); with `preview: true` it applies nothing and returns `{ proposal }`, otherwise it applies and returns the `Team`. 200 `Team`. 404 `NOT_FOUND`, 422 `TEAM_INVALID`.
- `POST /v1/teams/:id/confirm` Needs team.confirm. Body `{ result: "confirmed" | "corrected", note?: string, fields?: {...} }`; "corrected" needs a `note` (422 `NOTE_REQUIRED`). 200 `Team`.
- `GET /v1/people` view. 200 `{ sample, people: [{ id, name, email, title: string|null, managerId: string|null, team: string|null, city: string|null, status: "active"|"on-leave"|"left", level: "L1".."L5"|null }] }`. Work facts only (PPL-002).

### Ownership
- `GET /v1/ownership` view. 200 `{ sample, items: [{ id, name, tier, team, owner, ownerStatus: "confirmed"|"unconfirmed"|"unowned", confirmedBy: string|null, confirmedAt: string|null, cost }], coverage: { total, covered, pct }, unownedSpend: { amount, count, total, pct }, orphanedCritical: [systemId], tags: { total, covered, pct, missingByTag } }`.
- `POST /v1/ownership/:systemId/confirm` Needs team.confirm for the system's team. Body `{}`. 200 item. 409 `NOT_OWNED` when nobody owns it (assign first).
- `POST /v1/ownership/:systemId/assign` Needs team.edit. Body `{ owner: "display name" }`. 200 item. 422 `OWNER_REQUIRED`.

### Commitments and cost recommendations
- `GET /v1/commitments` view. 200 `{ sample, summary: CoverageSummary, families: [FamilyCoverage], commitments: [Commitment], expiring: [ExpiringCommitment], note }` (types in `packages/domain/src/commitments.ts`; advisory only, SCP-001).
- `GET /v1/cost-recommendations` view. 200 `{ sample, recommendations: [CostRecommendation & { expired: boolean }], estimatedMonthly, label }`.
- `POST /v1/cost-recommendations` Needs L3 or above. Body `{ family, kind: "reservation"|"savings-plan"|"committed-use", termMonths: 12|36, payment: "no-upfront"|"partial-upfront"|"all-upfront", monthlyCommit, discountPct, why? }`. 201 recommendation (with `calc: CommitmentRecommendation`). 422 `NO_USAGE` `ALREADY_COVERED` `COMMIT_INVALID`.
- `POST /v1/cost-recommendations/:id/accept` Needs L3. Body `{ reason? }`. 200 recommendation. 403 `LEVEL_REQUIRED`, 409 `BAD_STATE` `EXPIRED`.
- `POST /v1/cost-recommendations/:id/defer` Body `{ until: "YYYY-MM-DD", reason? }`. 422 `DATE_REQUIRED` `DATE_INVALID`.
- `POST /v1/cost-recommendations/:id/reject` Body `{ reason }`. 422 `REASON_REQUIRED`.
- `POST /v1/cost-recommendations/:id/create-initiative` Needs program.delegate and an accepted recommendation. Body `{ team }`. 201 `{ recommendation, initiative }`. 409 `BAD_STATE`, 403 `ROLE_TOO_LOW`.

### GET /v1/trends
Needs: view. 200 `{ sample, series: [{ id, label, unit: "usd-month"|"count", goodWhen: "up"|"down", points: [{ month: "YYYY-MM", value }], direction: "up"|"down"|"flat" }], note }`. Computed from the tenant's own records (verified savings by month, initiatives created, audited changes). With no history, `series` is `[]` and `note` says so plainly.

### Other existing routes
`/v1/types`, `/v1/uploads`, `/v1/stale`, `/v1/tenant/*`, `/v1/mcp`, `/v1/notifications`, `/v1/digests/*`, `/v1/audit`, `/v1/tenant/identity/*` are unchanged; they accept the cookie session as well as the development header.

## Static hosting (not JSON)
- `GET /` and any other path that does not start with `/v1/`, `/scim/` or `/prototype/` serves `apps/web/dist/index.html` (single-page fallback); `GET /<asset>` serves files from `apps/web/dist` (`/assets/...`). Assets: `cache-control: public, max-age=31536000, immutable` when the name has a content hash, else `no-cache`; `index.html` is `no-cache`.
- `GET /prototype/` serves the offline sample prototype (`apps/prototype/index.html`) unchanged; it makes no API calls.
- Security headers on pages: `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` (the web app must use separate script and style files, no inline script or style attributes in HTML it controls; the prototype page gets a looser policy allowing its inline script and style by hash), `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `strict-transport-security` on https.

## Test accounts document (stable format)
`docs/test-accounts.md` (or the file named by `OMNIOPS_TEST_ACCOUNTS_FILE`) is written by the API at first start with seeding on, and by `node tools/test-accounts.ts`. Format: a banner line `> **Test accounts only; never enable in production; rotate with ...**`, then two markdown tables with the header `| Email | Password | Role | Level | Realm |`; each row is `` | `email` | `password` | label | level | realm | `` with email and password in backticks. Tenant realm rows come first (Acme Demo: aisha, chen, hugo, lena, ruth, dara, elena, gita, omar @acme.example), then platform rows (`platform-super-admin|platform-admin|platform-support@omniops.example`). Passwords never contain a backtick or a pipe.
