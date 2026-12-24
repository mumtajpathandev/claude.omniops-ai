# One-step install of OmniOps AI with Docker on Windows. Safe to run again: it keeps your .env and data.
#   install.cmd                       real use (no sample data)
#   install.cmd -Demo                 also loads labelled SAMPLE data and test accounts (evaluation only)
#   install.cmd -Port 9090 -Email you@example.com
#   install.cmd -Down | -Reset        stop (data kept) | stop and DELETE all data
param([switch]$Demo, [int]$Port = 8080, [string]$Email = "", [switch]$Down, [switch]$Reset,
      [Parameter(ValueFromRemainingArguments = $true)] [string[]]$Rest)
$ErrorActionPreference = "Continue"   # docker writes progress to stderr; failures are checked through exit codes below
# Also accept the Linux-style spellings: --demo, --port 9090, --email x, --down, --reset
for ($i = 0; $i -lt $Rest.Count; $i++) {
  switch ($Rest[$i]) {
    "--demo" { $Demo = [switch]$true }
    "--down" { $Down = [switch]$true }
    "--reset" { $Reset = [switch]$true }
    "--port" { $i++; $Port = [int]$Rest[$i] }
    "--email" { $i++; $Email = $Rest[$i] }
    default { Write-Host "Unknown option: $($Rest[$i])" -ForegroundColor Red; exit 2 }
  }
}
# Run a docker command quietly and report only whether it worked (docker writes errors to stderr, which must not stop the script).
function DockerOk([string[]]$a) { $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"; & docker @a *> $null; $ok = ($LASTEXITCODE -eq 0); $ErrorActionPreference = $old; return $ok }
Set-Location -Path $PSScriptRoot
function Fail($m) { Write-Host "Problem: $m" -ForegroundColor Red; exit 1 }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fail "Docker is not installed. Install Docker Desktop (https://www.docker.com/products/docker-desktop), then run this again." }
if (-not (DockerOk @("info"))) { Fail "Docker is installed but not running. Start Docker Desktop, wait until it says 'Engine running', then run this again." }
if (-not (DockerOk @("compose", "version"))) { Fail "Docker Compose is missing. Update Docker Desktop." }

if ($Down) { docker compose down; Write-Host "Stopped. Your data is kept. Start again with install.cmd"; exit 0 }
if ($Reset) {
  $a = Read-Host 'This stops OmniOps and DELETES all its data and sign-ins. Type "delete" to continue'
  if ($a -ne "delete") { Fail "Cancelled. Nothing was deleted." }
  docker compose down -v
  Remove-Item -Force -ErrorAction SilentlyContinue .env, omniops-admin-credentials.txt, test-accounts.md
  Write-Host "Everything was removed."; exit 0
}

function RandHex([int]$bytes) { $b = New-Object byte[] $bytes; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString("x2") }) }
if (Test-Path .env) {
  Write-Host "Keeping your existing .env (delete it to start with new settings)."
} else {
  if (-not $Email) { $Email = "admin@omniops.local" }
  $pass = (RandHex 16) + "Aa1"
  $demo = if ($Demo) { "true" } else { "false" }
  $lines = @("OMNIOPS_PORT=$Port", "OMNIOPS_APP_URL=http://localhost:$Port", "OMNIOPS_SESSION_SECRET=$(RandHex 32)",
             "OMNIOPS_BOOTSTRAP_ADMIN_EMAIL=$Email", "OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD=$pass", "OMNIOPS_SEED_TEST_ACCOUNTS=$demo")
  [System.IO.File]::WriteAllLines((Join-Path $PSScriptRoot ".env"), $lines)
  $cred = @("OmniOps AI first administrator (OmniOps staff / platform sign-in)", "Address:  http://localhost:$Port", "Email:    $Email", "Password: $pass",
            "Keep this file private. Change the password after signing in, then delete this file.")
  [System.IO.File]::WriteAllLines((Join-Path $PSScriptRoot "omniops-admin-credentials.txt"), $cred)
  Write-Host "Created .env and omniops-admin-credentials.txt with random secrets."
}
$Port = [int]((Select-String -Path .env -Pattern '^OMNIOPS_PORT=(\d+)').Matches[0].Groups[1].Value)

Write-Host "Building and starting OmniOps AI (the first build takes a few minutes)..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Fail "The build or start failed. See the messages above." }
Write-Host "Waiting for it to be ready..."
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$Port/v1/health" -TimeoutSec 3 | Out-Null; $ok = $true; break } catch { }
  if ((docker inspect -f '{{.State.Status}}' omniops-ai 2>$null) -eq "exited") { break }
  Start-Sleep -Seconds 3
}
if (-not $ok) { docker compose logs --tail 40 omniops; Fail "It did not become ready. The last log lines are above." }
if (Select-String -Path .env -Pattern '^OMNIOPS_SEED_TEST_ACCOUNTS=true' -Quiet) { docker compose cp omniops:/data/test-accounts.md ./test-accounts.md 2>$null | Out-Null }
Write-Host ""
Write-Host "OmniOps AI is running:  http://localhost:$Port"
Write-Host "  OmniOps staff sign-in: the 'OmniOps staff' link on the sign-in page. Credentials: omniops-admin-credentials.txt"
if (Test-Path test-accounts.md) { Write-Host "  Sample tenant test sign-ins: test-accounts.md (evaluation only)" }
Write-Host "  Stop: install.cmd -Down     Logs: docker compose logs -f omniops"
