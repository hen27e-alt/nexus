# NEXUS + LEONIDAS — One-click startup
# Run from PowerShell: .\start-all.ps1
# Press Ctrl+C in either window to stop

$ErrorActionPreference = "Stop"

# ── Shared token (edit once here) ──────────────────────────────────────────
$TOKEN = $env:NEXUS_AUTH_TOKEN
if (-not $TOKEN) {
    Write-Error "Set NEXUS_AUTH_TOKEN as a Windows system environment variable first."
    exit 1
}

# ── Paths ──────────────────────────────────────────────────────────────────
$LEONIDAS_DIR = "$HOME\leonidas"
$NEXUS_DIR    = "$HOME\nexus"

if (-not (Test-Path $LEONIDAS_DIR)) { Write-Error "LEONIDAS not found at $LEONIDAS_DIR"; exit 1 }
if (-not (Test-Path $NEXUS_DIR))    { Write-Error "NEXUS not found at $NEXUS_DIR"; exit 1 }

# ── Pull latest code ───────────────────────────────────────────────────────
Write-Host "`n[1/4] Pulling latest LEONIDAS..." -ForegroundColor Cyan
Push-Location $LEONIDAS_DIR
git pull origin main
Pop-Location

Write-Host "[2/4] Pulling latest NEXUS..." -ForegroundColor Cyan
Push-Location $NEXUS_DIR
git pull origin main
pip install -e ".[dev]" -q
Pop-Location

# ── Start LEONIDAS in a new window ─────────────────────────────────────────
Write-Host "[3/4] Starting LEONIDAS on port 8700..." -ForegroundColor Cyan
$leonidas = Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "cd '$LEONIDAS_DIR'; `$env:NEXUS_AUTH_TOKEN='$TOKEN'; leonidas serve"
) -PassThru

Start-Sleep -Seconds 3

# ── Start NEXUS in a new window ────────────────────────────────────────────
Write-Host "[4/4] Starting NEXUS on port 7700..." -ForegroundColor Cyan
$nexus = Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "cd '$NEXUS_DIR'; `$env:NEXUS_AUTH_TOKEN='$TOKEN'; `$env:LEONIDAS_BASE_URL='http://127.0.0.1:8700'; uvicorn nexus.backend.app:app --port 7700 --reload"
) -PassThru

Start-Sleep -Seconds 4

# ── Open Studio ────────────────────────────────────────────────────────────
Write-Host "`n✓ Both services started." -ForegroundColor Green
Write-Host "  LEONIDAS : http://127.0.0.1:8700/docs" -ForegroundColor White
Write-Host "  NEXUS    : http://127.0.0.1:7700/docs" -ForegroundColor White
Write-Host "  Studio   : http://127.0.0.1:7700/studio" -ForegroundColor Yellow

Start-Process "http://127.0.0.1:7700/studio"
