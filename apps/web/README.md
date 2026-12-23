# @omniops/web

The signed-in OmniOps AI web app. Plain ES modules, HTML and CSS. No packages, no network at build time, nothing imported from `apps/prototype` (the design tokens and a few helpers were copied).

## Build

```
node apps/web/build.mjs        # src/ -> dist/ (asset URLs get a content hash)
```

The API serves `apps/web/dist` at `/` (see `docs/api-contract.md`, "Static hosting"). Under that page policy there is no inline script or style: dynamic widths and colours travel in `data-w`, `data-bg` and `data-ind` attributes and are applied with the style API by `paintDyn()` in `src/js/util.js`.

## What is wired (live, from the API)

| Screen | Endpoints |
|---|---|
| Executive scorecard | `/v1/scorecard`, `/v1/systems`, `/v1/program/rollup` |
| Trends | `/v1/trends` |
| Cost program (create, hand out, start, deliver, cancel, confirm saving) | `/v1/initiatives*`, `/v1/program/rollup`, `/v1/people`, `/v1/teams` |
| Tier compliance | `/v1/systems`, `/v1/tiers/standard` |
| Ownership and tagging (confirm, assign) | `/v1/ownership*`, `/v1/people` |
| Commitment coverage | `/v1/commitments` |
| Cost recommendations (propose, accept, defer, reject, hand out) | `/v1/cost-recommendations*`, `/v1/teams` |
| People directory (read only) | `/v1/people`, `/v1/teams` |
| Teams and team data health (confirm, edit) | `/v1/teams*`, `/v1/people` |
| Your account (sessions) | `/v1/me`, `/v1/auth/sessions` |
| Operator console: Tenants (platform realm only) | `/v1/platform/tenants` |

Sign-in, sign-out, CSRF and the 401/403/429/network handling live in `src/js/api.js` and `src/js/main.js`.

## Not connected yet

Asset inventory, Approval Centre, Stale assets, Bulk uploads, Admin control center and Licences (tenant), and Platform health, Platform audit and Plans and billing (operator) show a labelled "Coming soon (not connected yet)" page with no figures. The offline sample prototype is at `/prototype/`.

## Check

`python3 tools/check-live.py` starts the API on a temporary SQLite database, signs in through the real form, and exercises the wired screens (see the file header).
