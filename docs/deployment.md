# Deploying the API test environment on Railway

The full rules are in the Master PRD (DEC-24, DEC-23). These are the steps.

1. In Railway choose New Project, Deploy from GitHub repo, and pick this repository. Railway reads `railway.json` and the `Dockerfile`.
2. Add a Volume mounted at `/data`. (Needed while the API serves from SQLite, which is today. Once the API is cut over to PostgreSQL the volume is no longer needed: see "Moving to managed PostgreSQL" below.)
3. Set these variables on the service:
   - `OMNIOPS_DB` = `/data/omniops.sqlite`
   - `OMNIOPS_DEV_LOGIN` = `true`. The development login trusts a request header, so use it only for a private test and do not share the address. Production uses single sign-on instead.
   - `VAULT_MAIL_RESEND` = your Resend API key (create a free account at resend.com and verify a sender address). The tenant's email setting then points at `vault:mail/resend`.
   - `OMNIOPS_APP_URL` (optional) = the address of the app with no trailing slash. Links in the weekly executive digest start with it; left empty they are relative.
4. Generate a domain under Settings, Networking. The health check is `/v1/health`.
5. The database starts empty. To load sample data open a Railway shell and run `pnpm sample`; `pnpm sample false` removes it.
6. Choose Resend in Admin, Notifications, with the sender address you verified and the reference `vault:mail/resend`.

The prototype stays on GitHub Pages.

## Moving to managed PostgreSQL (DEC-40)

The database layer is ready; the API's request handlers still use SQLite directly, so **this section prepares the database, it does not cut the API over yet**. A start with `DATABASE_URL` set loads the `pg` driver and then stops with a message saying the handlers are not moved. Details: `docs/database.md`.

1. In the Railway project choose New, Database, Add PostgreSQL (version 16). Railway creates `DATABASE_URL` on that service.
2. Apply every migration, in order, from a Railway shell or your machine: `for f in db/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done`
3. Create login roles that belong to the two groups the migration made (do not let the API use the owner or a superuser, which skip row-level security):
   ```sql
   CREATE ROLE omniops_app_login LOGIN PASSWORD '...' IN ROLE omniops_app;
   CREATE ROLE omniops_platform_login LOGIN PASSWORD '...' IN ROLE omniops_platform;
   ```
4. On the API service set `DATABASE_URL` to the `omniops_app_login` connection string and `PLATFORM_DATABASE_URL` to the `omniops_platform_login` one. A tenant on its own database gets its own variable, for example `VAULT_DB_ACME` for the reference `vault:db/acme`.
5. Install the driver: `pnpm add pg` in `apps/api` (and commit the lockfile). The Dockerfile installs from the lockfile.
6. After the cutover: remove the Volume and `OMNIOPS_DB`, keep the SQLite file until you have checked the data, and register each tenant in the tenant registry with a database target (all pooled tenants use `vault:db/pooled`, which is `DATABASE_URL`).

Backups: use the PostgreSQL service's backups for the shared database. A dedicated tenant's database has its own.
