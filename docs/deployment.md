# Deploying the API test environment on Railway

The full rules are in the Master PRD (DEC-24, DEC-23). These are the steps.

1. In Railway choose New Project, Deploy from GitHub repo, and pick this repository. Railway reads `railway.json` and the `Dockerfile`.
2. Add a Volume mounted at `/data`. (Needed while the API serves from SQLite, the default when `DATABASE_URL` is not set. With PostgreSQL the volume is not needed: see "Moving to managed PostgreSQL" below.)
3. Set these variables on the service:
   - `OMNIOPS_DB` = `/data/omniops.sqlite`
   - `OMNIOPS_DEV_LOGIN` = `true`. The development login trusts a request header, so use it only for a private test and do not share the address. Production uses single sign-on instead.
   - `VAULT_MAIL_RESEND` = your Resend API key (create a free account at resend.com and verify a sender address). The tenant's email setting then points at `vault:mail/resend`.
   - `OMNIOPS_APP_URL` (optional) = the address of the app with no trailing slash. Links in the weekly executive digest start with it; left empty they are relative.
4. Generate a domain under Settings, Networking. The health check is `/v1/health`.
5. The database starts empty. To load sample data open a Railway shell and run `pnpm sample`; `pnpm sample false` removes it.
6. Choose Resend in Admin, Notifications, with the sender address you verified and the reference `vault:mail/resend`.

The prototype stays on GitHub Pages.

## Moving to managed PostgreSQL (DEC-40, release 1.2)

**With `DATABASE_URL` set the API serves every request from PostgreSQL.** Without it the API serves from SQLite (`OMNIOPS_DB`), with the same behaviour and the same answers as before, so you can move when you are ready and go back by unsetting the variable. Details: `docs/database.md`.

1. In the Railway project choose New, Database, Add PostgreSQL (version 16). Railway creates `DATABASE_URL` on that service.
2. Apply every migration, in order, from a Railway shell or your machine: `for f in db/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done`
3. Create login roles that belong to the two groups the migration made (do not let the API use the owner or a superuser, which skip row-level security):
   ```sql
   CREATE ROLE omniops_app_login LOGIN PASSWORD '...' IN ROLE omniops_app;
   CREATE ROLE omniops_platform_login LOGIN PASSWORD '...' IN ROLE omniops_platform;
   ```
4. Install the driver: run `pnpm add pg` in `apps/api` and commit `package.json` and `pnpm-lock.yaml`. `pg` is deliberately not in `package.json` until then (the SQLite run and CI do not need it), so the Dockerfile's `pnpm install --frozen-lockfile` installs it only once you have committed it. If `DATABASE_URL` is set and `pg` is missing, the API prints `... "pg" package is not installed. Run "pnpm add pg" ...` and exits with status 1.
5. Railway variables on the API service:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | The connection string of `omniops_app_login`. Selects PostgreSQL. It is also the shared database, `vault:db/pooled` |
   | `PLATFORM_DATABASE_URL` | The connection string of `omniops_platform_login` (tenant registry and platform audit). Default: `DATABASE_URL`, which only works if that role may read the registry, so set it |
   | `VAULT_DB_<NAME>` | One per dedicated tenant database, for example `VAULT_DB_ACME` for the reference `vault:db/acme` |
   | `OMNIOPS_DEV_LOGIN` | `true` only for a private test deployment. With it the dev tenants (`acme`, `globex`) are registered as pooled on first use. In production leave it unset and use single sign-on (`OMNIOPS_SESSION_SECRET`) |
   | `OMNIOPS_SESSION_SECRET`, `OMNIOPS_APP_URL`, `VAULT_MAIL_RESEND` | As above |
   | `OMNIOPS_DB`, `OMNIOPS_REGISTRY` | Ignored while `DATABASE_URL` is set. Remove them after the move |

6. Create each tenant by inserting its registry entry, as the platform role (without one the tenant is answered `404 UNKNOWN_TENANT`; with `status = 'suspended'` it is answered `403 TENANT_SUSPENDED`, which is how you stop a tenant without deleting anything):
   ```sql
   INSERT INTO tenant_registry (tenant_id, tier, database_target, region, partition_key, status, encryption_key_ref)
   VALUES ('acme', 'pooled', 'vault:db/pooled', 'eu-west', 'acme', 'active', 'kms:keys/acme');
   ```
7. Move existing SQLite data tenant by tenant with the router's move procedure (`docs/database.md`, "Moving a tenant between databases"): export from the SQLite file, import into PostgreSQL, compare counts and checksums. Keep the SQLite file and the Volume until you have checked the data, then remove them and `OMNIOPS_DB`.

Backups: use the PostgreSQL service's backups for the shared database. A dedicated tenant's database has its own.

## Signing in with email and password (APP-001 to APP-012, SEC-009 to SEC-015)

The API serves the web app at `/` (built by `node apps/web/build.mjs`, run by the Dockerfile together with `node apps/prototype/build.cjs`) and the offline sample prototype at `/prototype/`. People sign in with an email and a password; sessions are signed HttpOnly cookies.

| Variable | Meaning |
|---|---|
| `OMNIOPS_SESSION_SECRET` | 32+ characters. Signs the session cookies. Required in production; without it sessions end on every restart |
| `OMNIOPS_BOOTSTRAP_ADMIN_EMAIL`, `OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD` | Creates the first platform super administrator when there is none (read from the secret store; never printed). That person signs in with the *platform* realm and creates tenants; each new tenant gets a single-use invitation for its super administrator and starts with no sample data |
| `OMNIOPS_SEED_TEST_ACCOUNTS` | `true` creates the test accounts and loads the labelled SAMPLE data into the tenant `acme` ("Acme Demo"). Default: on only with `OMNIOPS_DEV_LOGIN=true`, or when the database holds no accounts and `NODE_ENV` is not `production`. **Never enable in production.** Passwords are written once to `docs/test-accounts.md` (`OMNIOPS_TEST_ACCOUNTS_FILE` changes the path) and stored only as hashes. On a hosted test deployment the file is inside the container: run `node tools/test-accounts.ts` against its database (with `DATABASE_URL` or `OMNIOPS_DB`) to get a document you can read |
| `OMNIOPS_TRUST_PROXY` | `true` behind a proxy that sets `X-Forwarded-For` and `X-Forwarded-Proto` (set automatically on Railway) so the client address and https are seen correctly |
| `OMNIOPS_APP_URL` | With an `https://` address cookies are always marked Secure, and it is an allowed origin for sign-in |

Sign-in throttling (5 failures per account and address in 15 minutes, 15 minute lockout) is held in memory per server process. The reserved tenant `omniops-platform` holds the platform accounts; on PostgreSQL register it in `tenant_registry` like any tenant before the bootstrap runs.
