# Sample tenant: "Acme Demo"

A dummy customer for exercising the product (requirements SMP-001 to SMP-008, fragment in `docs/prd/_fragment-sample-tenant.md`).
It is loaded only through the real bulk upload flow. No sample data is committed: the script generates it, the database holds it, the CSV files go to the git-ignored folder `.sample/`.

## Run it

```sh
pnpm sample true      # or just: pnpm sample    (builds the tenant, replaces it if it exists)
pnpm sample false     # removes it and the .sample/ folder
pnpm api              # then sign in as any person below (needs OMNIOPS_DEV_LOGIN=true)
```

It uses `OMNIOPS_DB` (default `data/omniops.sqlite`), the same database as `pnpm api`. `OMNIOPS_SAMPLE_DIR` changes the output folder. `true` also loads the small three-type sample in the `acme` tenant, as before. Everything is labelled SAMPLE: the tenant ID `sample-acme-demo`, type names "SAMPLE Acme Demo - ...", person IDs `demo-...`, names "[SAMPLE] ...", and a "Data label" field on every record.

## Who is in it

24 people, sent as `x-principal: <id>` to the dev API:

| Person | Level | Why |
|---|---|---|
| `demo-sasha` | L5 | the one tenant super administrator; defines the types |
| `demo-lena` | L5 | submits every upload |
| `demo-ravi` | L5 | approves every upload (not the submitter) |
| `demo-dana` | L4 | tenant administrator |
| `demo-theo` | L3 | tenant administrator |
| `demo-audrey` | L2 | auditor (can read upload evidence) |
| `demo-vic` | L1 | read-only viewer |
| others | L2 to L4 | team leads and engineers; owners of systems and initiatives |

Sasha and Ravi have the weekly executive digest turned on (Monday).

## What it contains

| Type (family) | Records | Notes |
|---|---|---|
| Teams (`teams`) | 8 | lead, cost center, on-call channel |
| People (`people`) | 24 | level, team, title |
| Systems (`systems`) | 48 | Tier 0: 6, Tier 1: 12, Tier 2: 16, Tier 3: 14. Criticality sets the tier. Some meet the standard, some fail, some are unproven |
| Monthly cost per system (`costs`) | 96 | two months, with budget; cost fields are sensitive (L5 only) |
| Cost-reduction initiatives (`initiatives`) | 14 | every status, 3 past due, verified savings only on verified ones |

Field definitions are user-defined types made the way the app does it, with managed fields marked. The systems type also has one discovered field, "Cloud account", which an upload may not set.

## The uploads (nine runs, evidence kept for each)

| Step | File | Result |
|---|---|---|
| 1, 2 | `01-teams.csv`, `02-people.csv` | applied |
| 3a | `03a-systems-REFUSED-discovered-column.csv` | refused: names a discovered column |
| 3 | `03-systems.csv` | applied, 48 created |
| 4 | `04-costs.csv` | applied, 96 created |
| 5a | `05a-initiatives-with-errors.csv` | refused in stop-on-error mode: 4 rejected rows, with a rejected-rows file |
| 5b | `05b-...-apply-valid.csv` | same rows, apply-valid mode: 10 applied, 4 skipped |
| 5c | `05c-initiatives-corrected.csv` | 4 created, 10 unchanged |
| 6 | `06-systems-quarterly-update.csv` | applied, 6 updated (before and after kept for undo) |

Each applied one went: preview, submit by `demo-lena`, approve by `demo-ravi`. Read any of it with `GET /v1/uploads` and `GET /v1/uploads/<id>/evidence` as lena, ravi or audrey. `.sample/acme-demo/summary.json` lists the runs.

## The scorecard and the digest

After each applied upload (and each undo) the server recomputes the scorecard from the imported rows, using the domain functions `rollup` (tiers) and `programRollup` (cost program), and stores it for the executive digest. Types are recognised by family (`systems`, `costs`, `initiatives`) and columns by name. Any signed-in member reads it at `GET /v1/scorecard` (own tenant only). `pnpm sample true` prints the digest preview for `demo-sasha`.

## Tests

`apps/api/test/sample-tenant.test.ts` runs the whole seed against an in-memory store; `apps/api/test/scorecard.test.ts` covers the scorecard, tenant isolation and removal.
