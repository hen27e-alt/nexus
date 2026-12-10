# NEXUS - First-time setup script
# Run from repo root: PowerShell -ExecutionPolicy Bypass -File setup.ps1

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "NEXUS - First-time Setup" -ForegroundColor Cyan
Write-Host "========================" -ForegroundColor Cyan
Write-Host ""

# 1. Create data directory
Write-Host "[1/5] Creating C:\ProgramData\NEXUS ..." -ForegroundColor Yellow
if (-not (Test-Path "C:\ProgramData\NEXUS")) {
    New-Item -ItemType Directory -Path "C:\ProgramData\NEXUS" | Out-Null
}
Write-Host "      OK" -ForegroundColor Green

# 2. Create nexus-server/.env
Write-Host "[2/5] Creating nexus-server\.env ..." -ForegroundColor Yellow
$serverEnvPath = "nexus-server\.env"
if (-not (Test-Path $serverEnvPath)) {
    $chars = "abcdef0123456789".ToCharArray()
    $secret = -join (1..64 | ForEach-Object { $chars | Get-Random })
    $lines = @(
        "# NEXUS SERVER - local configuration (never commit this file)",
        "",
        "NEXUS_DEV_MODE=true",
        "NEXUS_SESSION_SECRET=$secret",
        "DATABASE_URL=file:C:/ProgramData/NEXUS/nexus.db",
        "NEXUS_LEONIDAS_URL=http://127.0.0.1:8700",
        "NEXUS_ENGINE_SECRET_LEONIDAS=",
        "LOG_LEVEL=info"
    )
    $lines | Set-Content $serverEnvPath -Encoding UTF8
    Write-Host "      Created" -ForegroundColor Green
} else {
    Write-Host "      Already exists - skipped" -ForegroundColor Gray
}

# 3. Create nexus-desktop/renderer/.env
Write-Host "[3/5] Creating nexus-desktop\renderer\.env ..." -ForegroundColor Yellow
$rendererDir = "nexus-desktop\renderer"
if (-not (Test-Path $rendererDir)) {
    New-Item -ItemType Directory -Path $rendererDir | Out-Null
}
$rendererEnvPath = "$rendererDir\.env"
if (-not (Test-Path $rendererEnvPath)) {
    $rlines = @(
        "# NEXUS DESKTOP renderer - local configuration (never commit this file)",
        "",
        "VITE_DEV_MODE=true",
        "VITE_FIREBASE_API_KEY=",
        "VITE_FIREBASE_AUTH_DOMAIN=nexus-2f4bc.firebaseapp.com",
        "VITE_FIREBASE_PROJECT_ID=nexus-2f4bc",
        "VITE_FIREBASE_STORAGE_BUCKET=nexus-2f4bc.appspot.com",
        "VITE_FIREBASE_MESSAGING_SENDER_ID=405385224321",
        "VITE_FIREBASE_APP_ID="
    )
    $rlines | Set-Content $rendererEnvPath -Encoding UTF8
    Write-Host "      Created" -ForegroundColor Green
} else {
    Write-Host "      Already exists - skipped" -ForegroundColor Gray
}

# 4. Install dependencies
Write-Host "[4/5] Installing dependencies ..." -ForegroundColor Yellow
pnpm install
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: pnpm install failed" -ForegroundColor Red; exit 1 }
Write-Host "      OK" -ForegroundColor Green

# 5. Database setup
Write-Host "[5/5] Setting up database ..." -ForegroundColor Yellow
Push-Location nexus-server
pnpm db:generate
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:generate failed" -ForegroundColor Red; Pop-Location; exit 1 }
pnpm db:migrate
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:migrate failed" -ForegroundColor Red; Pop-Location; exit 1 }
pnpm db:seed
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: db:seed failed" -ForegroundColor Red; Pop-Location; exit 1 }
Pop-Location
Write-Host "      OK" -ForegroundColor Green

# Done
Write-Host ""
Write-Host "========================" -ForegroundColor Green
Write-Host "Setup complete!" -ForegroundColor Green
Write-Host "========================" -ForegroundColor Green
Write-Host ""
Write-Host "To start NEXUS open two terminals:" -ForegroundColor Cyan
Write-Host "  Terminal 1:  cd nexus-server   then  pnpm dev" -ForegroundColor White
Write-Host "  Terminal 2:  cd nexus-desktop  then  pnpm dev" -ForegroundColor White
Write-Host ""
