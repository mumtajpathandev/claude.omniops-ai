#!/usr/bin/env bash
# One-step install of OmniOps AI with Docker (Linux, macOS). Safe to run again: it keeps your .env and data.
#   ./install.sh                 real use: creates the first OmniOps administrator, no sample data
#   ./install.sh --demo          also loads labelled SAMPLE data and test accounts (evaluation only)
#   ./install.sh --port 9090 --email you@example.com
#   ./install.sh --down          stop it (data kept)      ./install.sh --reset   stop and DELETE all data
set -euo pipefail
cd "$(dirname "$0")"
PORT=8080; EMAIL=""; DEMO=false; ACTION=up
while [ $# -gt 0 ]; do
  case "$1" in
    --demo) DEMO=true ;;
    --port) PORT="${2:?--port needs a number}"; shift ;;
    --email) EMAIL="${2:?--email needs an address}"; shift ;;
    --down) ACTION=down ;;
    --reset) ACTION=reset ;;
    -h|--help) sed -n 2,7p "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 2 ;;
  esac; shift
done
say() { printf '%s\n' "$*"; }
die() { printf 'Problem: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || die "Docker is not installed. Install Docker Desktop (https://www.docker.com/products/docker-desktop) or Docker Engine, then run this again."
docker info >/dev/null 2>&1 || die "Docker is installed but not running. Start Docker Desktop (or the docker service) and run this again."
if docker compose version >/dev/null 2>&1; then DC="docker compose"; elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"; else die "Docker Compose is missing. Update Docker Desktop, or install the Compose plugin."; fi

if [ "$ACTION" = down ]; then $DC down; say "Stopped. Your data is kept. Start again with ./install.sh"; exit 0; fi
if [ "$ACTION" = reset ]; then
  printf 'This stops OmniOps and DELETES all its data and sign-ins. Type "delete" to continue: '; read -r a
  [ "$a" = delete ] || die "Cancelled. Nothing was deleted."
  $DC down -v; rm -f .env omniops-admin-credentials.txt test-accounts.md; say "Everything was removed."; exit 0
fi

rand() { if command -v openssl >/dev/null 2>&1; then openssl rand -hex "$1"; else head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; fi; }
if [ -f .env ]; then
  say "Keeping your existing .env (delete it to start with new settings)."
  [ -z "${EMAIL}${DEMO#false}" ] || say "Note: --email and --demo only apply when .env is first created; edit .env to change them."
else
  [ -n "$EMAIL" ] || EMAIL="admin@omniops.local"
  PASS="$(rand 16)Aa1"   # 35 characters, letters and digits only (safe in .env)
  umask 077
  cat > .env <<ENVEOF
OMNIOPS_PORT=$PORT
OMNIOPS_APP_URL=http://localhost:$PORT
OMNIOPS_SESSION_SECRET=$(rand 32)
OMNIOPS_BOOTSTRAP_ADMIN_EMAIL=$EMAIL
OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD=$PASS
OMNIOPS_SEED_TEST_ACCOUNTS=$DEMO
ENVEOF
  cat > omniops-admin-credentials.txt <<CREDEOF
OmniOps AI first administrator (OmniOps staff / platform sign-in)
Address:  http://localhost:$PORT
Email:    $EMAIL
Password: $PASS
Keep this file private. Change the password after signing in, then delete this file.
CREDEOF
  say "Created .env and omniops-admin-credentials.txt with random secrets."
fi
PORT="$(sed -n 's/^OMNIOPS_PORT=//p' .env | head -1)"; PORT="${PORT:-8080}"

say "Building and starting OmniOps AI (the first build takes a few minutes)..."
$DC up -d --build
say "Waiting for it to be ready..."
ok=false
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:$PORT/v1/health" >/dev/null 2>&1; then ok=true; break; fi
  s="$(docker inspect -f '{{.State.Status}}' omniops-ai 2>/dev/null || echo missing)"
  [ "$s" = exited ] && break
  sleep 3
done
if [ "$ok" != true ]; then $DC logs --tail 40 omniops 2>&1 || true; die "It did not become ready. The last log lines are above."; fi
if grep -q '^OMNIOPS_SEED_TEST_ACCOUNTS=true' .env; then
  $DC cp omniops:/data/test-accounts.md ./test-accounts.md >/dev/null 2>&1 && chmod 600 test-accounts.md 2>/dev/null || true
fi
say ""
say "OmniOps AI is running:  http://localhost:$PORT"
say "  OmniOps staff sign-in:  the 'OmniOps staff' link on the sign-in page. Credentials: omniops-admin-credentials.txt"
[ -f test-accounts.md ] && say "  Sample tenant test sign-ins: test-accounts.md (evaluation only)"
say "  Stop: ./install.sh --down      Logs: $DC logs -f omniops"
