# NEXUS — First-time setup script
# Run once from the repo root on Windows:
#   PowerShell -ExecutionPolicy Bypass -File setup.ps1

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  NEXUS — First-time Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ── 1. Create C:\ProgramData\NEXUS ───────────────────────────────────────────
Write-Host "[1/5] Creating data directory..." -ForegroundColor Yellow
$dataDir = "C:\ProgramData\NEXUS"
if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
    Write-Host "      Created $dataDir" -ForegroundColor Green
} else {
    Write-Host "      $dataDir already exists" -ForegroundColor Gray
}

# ── 2. Create nexus-server/.env ───────────────────────────────────────────────
Write-Host "[2/5] Creating nexus-server\.env..." -ForegroundColor Yellow
$serverEnv = "nexus-server\.env"
if (-not (Test-Path $serverEnv)) {
    $secret = -join ((48..57) + (97..102) | Get-Random -Count 64 | ForEach-Object { [char]$_ })
    @"
# NEXUS SERVER — local configuration (never commit this file)

# Dev mode: bypasses Firebase, uses dev@nexus.local admin user
NEXUS_DEV_MODE=true

# Session secret
NEXUS_SESSION_SECRET=$secret

# Database
DATABASE_URL=file:C:/ProgramData/NEXUS/nexus.db

# Engine URLs
NEXUS_LEONIDAS_URL=http://127.0.0.1:8700
NEXUS_ENGINE_SECRET_LEONIDAS=

# Log level
LOG_LEVEL=info
"@ | Set-Content $serverEnv -Encoding UTF8
    Write-Host "      Created $serverEnv" -ForegroundColor Green
} else {
    Write-Host "      $serverEnv already exists — skipped" -ForegroundColor Gray
}

# ── 3. Create nexus-desktop/renderer/.env ────────────────────────────────────
Write-Host "[3/5] Creating nexus-desktop\renderer\.env..." -ForegroundColor Yellow
$rendererDir = "nexus-desktop\renderer"
if (-not (Test-Path $rendererDir)) { New-Item -ItemType Directory -Path $rendererDir | Out-Null }
$rendererEnv = "$rendererDir\.env"
if (-not (Test-Path $rendererEnv)) {
    @"
# NEXUS DESKTOP renderer — local configuration (never commit this file)

# Dev mode: bypasses Firebase client auth
VITE_DEV_MODE=true

# Firebase Web SDK (fill in for production)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=nexus-2f4bc.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=nexus-2f4bc
VITE_FIREBASE_STORAGE_BUCKET=nexus-2f4bc.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=405385224321
VITE_FIREBASE_APP_ID=
"@ | Set-Content $rendererEnv -Encoding UTF8
    Write-Host "      Created $rendererEnv" -ForegroundColor Green
} else {
    Write-Host "      $rendererEnv already exists — skipped" -ForegroundColor Gray
}

# ── 4. Install dependencies ───────────────────────────────────────────────────
Write-Host "[4/5] Installing dependencies (pnpm install)..." -ForegroundColor Yellow
pnpm install
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: pnpm install failed" -ForegroundColor Red; exit 1 }

# ── 5. Database: generate + migrate + seed ────────────────────────────────────
Write-Host "[5/5] Setting up database..." -ForegroundColor Yellow
Push-Location nexus-server
    pnpm db:generate
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:generate failed" -ForegroundColor Red; Pop-Location; exit 1 }

    pnpm db:migrate
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:migrate failed" -ForegroundColor Red; Pop-Location; exit 1 }

    pnpm db:seed
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:seed failed" -ForegroundColor Red; Pop-Location; exit 1 }
Pop-Location

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Setup complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "To start NEXUS:" -ForegroundColor Cyan
Write-Host "  Terminal 1:  cd nexus-server  &&  pnpm dev" -ForegroundColor White
Write-Host "  Terminal 2:  cd nexus-desktop  &&  pnpm dev" -ForegroundColor White
Write-Host ""
Write-Host "Health check:  http://127.0.0.1:7700/api/v1/health" -ForegroundColor Gray
Write-Host ""
