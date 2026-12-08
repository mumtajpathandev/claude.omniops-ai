# Deploying the API test environment on Railway

The full rules are in the Master PRD (DEC-24, DEC-23). These are the steps.

1. In Railway choose New Project, Deploy from GitHub repo, and pick this repository. Railway reads `railway.json` and the `Dockerfile`.
2. Add a Volume mounted at `/data`.
3. Set these variables on the service:
   - `OMNIOPS_DB` = `/data/omniops.sqlite`
   - `OMNIOPS_DEV_LOGIN` = `true`. The development login trusts a request header, so use it only for a private test and do not share the address. Production uses single sign-on instead.
   - `VAULT_MAIL_RESEND` = your Resend API key (create a free account at resend.com and verify a sender address). The tenant's email setting then points at `vault:mail/resend`.
   - `OMNIOPS_APP_URL` (optional) = the address of the app with no trailing slash. Links in the weekly executive digest start with it; left empty they are relative.
4. Generate a domain under Settings, Networking. The health check is `/v1/health`.
5. The database starts empty. To load sample data open a Railway shell and run `pnpm sample`; `pnpm sample false` removes it.
6. Choose Resend in Admin, Notifications, with the sender address you verified and the reference `vault:mail/resend`.

The prototype stays on GitHub Pages.
