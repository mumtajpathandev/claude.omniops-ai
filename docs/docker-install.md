# One-step install with Docker

Requirement: **Docker** (Docker Desktop on Windows or macOS, Docker Engine on Linux). On Windows or macOS start Docker Desktop first and wait until it says the engine is running. Nothing else: no Node, no pnpm.

| System | Run |
|---|---|
| Windows | Double-click `install.cmd` (or run it in a terminal) |
| Linux, macOS | `./install.sh` |

It checks Docker, creates `.env` with random secrets, builds the image, starts OmniOps AI, waits until it answers, and prints the address (default `http://localhost:8080`).

## What you get

- **Real use (default).** An empty OmniOps with one first OmniOps administrator. The email and a random password are in `omniops-admin-credentials.txt` (the password is never printed on screen). On the sign-in page choose **OmniOps staff**, sign in, then create a tenant in the Operator console; creating a tenant gives a single-use invitation for that organisation's first super administrator.
- **Evaluation: `./install.sh --demo` or `install.cmd -Demo`.** Also loads the clearly labelled SAMPLE tenant "Acme Demo" and test accounts for every role. Their credentials are copied to `test-accounts.md`. Never use `--demo` for real data.

## Options

| Linux, macOS | Windows | Meaning |
|---|---|---|
| `--demo` | `-Demo` | Sample tenant and test accounts (only when `.env` is first created) |
| `--port 9090` | `-Port 9090` | Address port (default 8080) |
| `--email you@example.com` | `-Email you@example.com` | Email of the first OmniOps administrator |
| `--down` | `-Down` | Stop. Data is kept |
| `--reset` | `-Reset` | Stop and **delete all data**, after you type `delete` |

Windows accepts both `-Demo` and `--demo`. Run it again at any time: it keeps your `.env` and data and rebuilds the image from the current code. To update, pull or copy the new code, then run it again.

## Where things are

- Data (SQLite) lives in the Docker volume `omniops-data`, mounted at `/data`. Back it up with `docker run --rm -v omniops-data:/data -v "$PWD":/backup alpine tar czf /backup/omniops-data.tgz /data`.
- Settings are in `.env` (see `.env.example`). Edit it and run the install again to apply. Keep `.env` and `omniops-admin-credentials.txt` private; both are git-ignored and excluded from the image.
- Logs: `docker compose logs -f omniops`. Health: `http://localhost:8080/v1/health`.
- The container runs as an unprivileged user and has a health check.

## Limits (today)

- One container with SQLite. PostgreSQL (`docs/database.md`) needs the `pg` package added and the migrations applied; it is not part of this installer yet.
- HTTP on localhost. For a shared server put a reverse proxy with HTTPS in front, set `OMNIOPS_APP_URL` to the `https://` address and `OMNIOPS_TRUST_PROXY=true` in `.env`.
- Single sign-in lockout counts are in memory and reset on restart. Email delivery (Resend) is optional and set up in the app.
- The installer scripts were checked for syntax and the container start was reproduced without Docker; the Docker build itself has not been run in the environment where this was written.
