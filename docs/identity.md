# Sign-in and directory, per organisation

Each organisation (tenant) sets up its own single sign-on, its own directory sync and its own SCIM connection. Nothing is shared between organisations, and no password is ever stored. This page is for the tenant administrator. Requirements: IDN-001 to IDN-014 in `docs/prd/_fragment-identity.md`, ROL-014 and ROL-015 in the Master PRD.

Everyone the directory vouches for can **read** the product the first time they appear: level L1, no roles. Groups can give more (see "Groups to access"). Nobody the directory does not know has access.

## Before you start

1. **Put each secret in the vault.** OmniOps stores only references such as `vault:identity/acme`. On the Railway deployment a reference `vault:identity/acme` is read from the variable `VAULT_IDENTITY_ACME` (letters and digits only, upper case, everything else becomes an underscore). A setting that contains a password, secret, token or key itself is refused.
2. **Set the session secret** once for the API: `OMNIOPS_SESSION_SECRET`, 32 characters or more. It signs the sign-in sessions. With it set, the API can run with `OMNIOPS_DEV_LOGIN` off; the header login then stops working.
3. **Set the app address** `OMNIOPS_APP_URL`. The return address you register with your identity provider is `<app address>/auth/callback`.
4. Sign in as a tenant administrator and open **Admin, Identity and directory** (or call `PUT /v1/tenant/identity`).

## How sign-in works

1. The sign-in page asks the API `POST /v1/auth/oidc/start` with the person's email address (or `{"tenant": "<tenant id>"}`). The API picks the organisation from the email domain and answers with the address to send the person to.
2. The identity provider signs the person in and sends them back to `/auth/callback?code=...&state=...`.
3. The sign-in page passes `code` and `state` to `POST /v1/auth/oidc/callback`. The API checks everything (below) and answers with a session `token`.
4. The app sends `Authorization: Bearer <token>` on every call. A token lasts 8 hours and is checked against the directory on every call, so a person who has left is refused at once.

What the API checks: the state is known, unused and under 10 minutes old (so a replayed attempt fails); the code is exchanged with the PKCE verifier; the ID token is signed by a key the issuer publishes (RS256 or ES256 only); the issuer, audience (your client id), expiry and nonce match; the email is present and verified; the email domain is one this organisation allows.

## Groups to access

A table of directory group names. Each row gives a level (L1 to L5), a named role, or both. A person gets the highest level any of their groups gives and every role any of their groups gives. A person in no listed group is a viewer.

- Groups come from the sign-in token (`groups` claim), from SCIM groups, or from a pull sync. All three add up.
- A role a group gave is taken back when the group no longer applies. **A role a tenant administrator gave by hand is never taken back by a group.**
- The super administrator role is never given by a group. A row that gives `tenant-admin` can only be added or removed by the super administrator.

## Microsoft Entra ID

**Sign-in (OIDC)**

1. In Entra ID, register an application (single tenant). Add a **Web** redirect URI: the return address above.
2. Under Certificates and secrets, create a client secret. Put it in the vault, for example as `vault:identity/acme`.
3. Under Token configuration, add the optional claims `email` and, if you want groups from the token, the `groups` claim (security groups). Entra sends group **ids**, not names, for most tenants: either set the claim to emit the group names (cloud-only groups) or use the directory sync below, which reads names.
4. In OmniOps: sign-in method OpenID Connect, issuer `https://login.microsoftonline.com/<directory id>/v2.0`, client id = the application (client) id, client secret reference, allowed email domains.

**Directory sync (Microsoft Graph)**

1. On the same or another application, add **application** permissions to Microsoft Graph: `User.Read.All` and `GroupMember.Read.All`. Grant admin consent.
2. In OmniOps: directory source Microsoft Entra ID, the directory (tenant) id, the client id, and the vault reference of that application's client secret. Pick an interval (15 to 1440 minutes).
3. Guests (userType Guest) are left out: only the organisation's own people are read.

## Google Workspace

Google's ID tokens carry no groups, so use OIDC for sign-in and the directory sync for groups.

**Sign-in (OIDC)**

1. In Google Cloud, create an OAuth client of type Web application. Add the return address as an authorised redirect URI.
2. Put the client secret in the vault.
3. In OmniOps: issuer `https://accounts.google.com`, the client id, the secret reference and your Workspace domain as the allowed domain.

**Directory sync**

1. Create a service account and enable **domain-wide delegation** for it. In the Workspace admin console, authorise its client id for these scopes: `admin.directory.user.readonly`, `admin.directory.group.readonly`, `admin.directory.group.member.readonly`.
2. Put the service account's JSON key in the vault as a reference such as `vault:identity/google`.
3. In OmniOps: directory source Google Workspace, the email of a Workspace administrator the service account acts for, and the key reference. The customer id defaults to `my_customer`.
4. Suspended and archived users are treated as having left.

## Okta

**Sign-in (OIDC)**

1. In Okta, create an OIDC web app. Add the return address as the sign-in redirect URI. Assign the people or groups who should sign in.
2. Add a `groups` claim to the ID token (Security, API, authorization server, Claims) filtered to the groups you map.
3. Put the client secret in the vault.
4. In OmniOps: issuer = your Okta authorization server, for example `https://acme.okta.com/oauth2/default`, client id, secret reference, allowed domains.

**Directory sync**

1. Create an API token under a read-only administrator and put it in the vault, for example `vault:identity/okta`.
2. In OmniOps: directory source Okta, the organisation address (`https://acme.okta.com`) and the token reference.
3. People with status ACTIVE, PROVISIONED, RECOVERY, PASSWORD_EXPIRED or LOCKED_OUT are active. DEPROVISIONED, SUSPENDED and STAGED people have no access.

## SCIM (any provider that can push)

Use SCIM when you want people and group changes pushed to OmniOps as they happen, in Okta, Entra ID provisioning or any other provider.

1. In OmniOps choose directory source **SCIM** and save.
2. Choose **Create token**. The token is shown **once**. Only its hash is stored. Copy it into your identity provider.
3. In the provider's provisioning settings use the base address `<API address>/scim/v2` and the token as a bearer token. The unique identifier is `userName`. Turn on create, update and deactivate for users, and push groups if you want groups to give access.
4. Rotate the token at any time with **Rotate token**: the old one stops working at once. Rotating is audited and emailed to every tenant administrator.

Supported: `GET/POST /Users`, `GET/PUT/PATCH/DELETE /Users/{id}`, the same for `/Groups`, `GET /ServiceProviderConfig` and `/ResourceTypes`, and the filter `userName eq "x"` (also `emails.value`, `externalId`, `id`, and `displayName` for groups). Delete **deactivates** a person and never erases them, so the audit trail keeps its subject. OmniOps keeps only work facts: name, email, title, manager, department, groups, status. Phone numbers and anything else a provider sends are ignored.

## When someone leaves

Whatever the source (SCIM `active: false` or delete, a pull sync that no longer finds them or finds them switched off):

- their access stops at once, even on a session that has not expired;
- every named role is removed;
- the audit trail keeps them, and every tenant administrator and the super administrator gets one email naming who left and which roles were removed;
- if the person was the super administrator, access is still removed but the role stays recorded (a tenant never has none), the email says so, and platform support must hand the role over.

## Pull sync: what it does and how it stays safe

A sync reads the whole directory and compares it with what OmniOps holds: new people are added as viewers, changed facts and groups are updated, people missing or switched off lose access. Running it twice on the same data changes nothing the second time. Each run is recorded (counts, errors, who left) and shows the **watermark**, the start of the last good run. A failed run changes nothing and does not move the watermark.

Two brakes protect you from a broken filter or an outage: an empty answer is held, and a run that would remove more than 25% of the people it brought in is held until an administrator runs it again with confirmation. Tenant administrators are emailed about leavers and about failed runs.

## Test connection

**Test connection** checks, with plain reasons: the discovery document is reachable and names the same issuer; the signing keys are published and usable; PKCE S256 is available; the vault reference resolves (the value is never shown); and, for a directory source, that the credential works and one page of people can be read.

## If something fails

| What you see | Usually means |
|---|---|
| "discovery document answered 404" | The issuer address is wrong. It must be the address that serves `/.well-known/openid-configuration`. |
| "names a different issuer" | The issuer must match the provider's own value exactly, including any trailing path such as `/v2.0`. |
| "client secret ... is not available in the vault" | The variable named by the reference is not set on the host. |
| "signature does not match" | The ID token was not signed by the issuer's published keys, or the keys rotated and the provider's key set is stale. |
| "different application (audience)" | The client id in OmniOps is not the application that was signed in to. |
| "nonce mismatch" or "unknown or already used" | The sign-in was replayed, took more than 10 minutes, or was started twice. Start again. |
| "not at a domain this organisation allows" | Add the domain, or the person belongs to another organisation. |
| "Your organisation has removed your access" | The person left the directory. Re-activate them there. |
| Sync "held" | The directory returned nobody or would remove most people. Check the connection, then run again and confirm. |

## Not built yet

SAML sign-in. A SAML setting (metadata address) can be stored and is shown as **cannot sign in yet**. Use OpenID Connect today.
