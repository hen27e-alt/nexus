# start-all.ps1 — Run from C:\Users\Admin\nexus with: .\start-all.ps1
# Starts NEXUS (7700) + LEONIDAS (8700) + ZULA (4100) in separate windows
# Then opens http://localhost:7700/studio

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

Write-Host ""
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host "  NEXUS ECOSYSTEM - Full Startup" -ForegroundColor Cyan
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host ""

# -- Load shared token from .env
$TOKEN = $null
if (Test-Path "$Root\.env") {
    $TOKEN = (Get-Content "$Root\.env" | Where-Object { $_ -match "^NEXUS_AUTH_TOKEN=" }) -replace "NEXUS_AUTH_TOKEN=",""
    $TOKEN = $TOKEN.Trim()
}
if (-not $TOKEN) {
    Write-Host "[ERROR] NEXUS_AUTH_TOKEN not found in $Root\.env" -ForegroundColor Red
    Write-Host "  Add it manually: NEXUS_AUTH_TOKEN=<your_token>" -ForegroundColor Yellow
    exit 1
}
Write-Host "[TOKEN] Loaded from .env" -ForegroundColor Green

# -- Kill anything already on these ports
foreach ($port in @(7700, 8700, 4100)) {
    netstat -ano 2>$null | findstr ":$port " | ForEach-Object {
        $pid_ = ($_ -split '\s+')[-1]
        if ($pid_ -match '^\d+$' -and $pid_ -ne '0') {
            Stop-Process -Id ([int]$pid_) -Force -ErrorAction SilentlyContinue
        }
    }
}
Start-Sleep 1

# -- 1. LEONIDAS (8700)
Write-Host "[1/3] Starting LEONIDAS..." -ForegroundColor Yellow
$LEONIDAS_DIR = "C:\Users\Admin\leonidas"
if (Test-Path $LEONIDAS_DIR) {
    $leonidasCmd = "Set-Location '$LEONIDAS_DIR'; `$env:NEXUS_AUTH_TOKEN='$TOKEN'; leonidas serve"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $leonidasCmd
    Write-Host "  -> http://localhost:8700" -ForegroundColor DarkGray
} else {
    Write-Host "  [SKIP] $LEONIDAS_DIR not found" -ForegroundColor DarkYellow
}

# -- 2. ALPHA (8101)
Write-Host "[2/4] Starting ALPHA..." -ForegroundColor Yellow
$ALPHA_DIR = "C:\Users\Admin\alpha"
if (Test-Path $ALPHA_DIR) {
    $alphaCmd = "Set-Location '$ALPHA_DIR'; "
    $alphaCmd += "if (Test-Path '.venv\Scripts\activate.ps1') { & '.venv\Scripts\activate.ps1' }; "
    $alphaCmd += "`$env:NEXUS_AUTH_TOKEN='$TOKEN'; "
    $alphaCmd += "uvicorn alpha_engine.main:app --host 127.0.0.1 --port 8101"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $alphaCmd
    Write-Host "  -> http://localhost:8101" -ForegroundColor DarkGray
} else {
    Write-Host "  [SKIP] $ALPHA_DIR not found" -ForegroundColor DarkYellow
}

# -- 3. ZULA API (4100)
Write-Host "[3/4] Starting ZULA..." -ForegroundColor Yellow
$ZULA_DIR = "C:\Users\Admin\zula"
if (Test-Path "$ZULA_DIR\apps\api\dist\server.js") {
    $zulaCmd = "Set-Location '$ZULA_DIR\apps\api'; node dist/server.js"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $zulaCmd
    Write-Host "  -> http://localhost:4100" -ForegroundColor DarkGray
} elseif (Test-Path $ZULA_DIR) {
    # Build first if dist missing
    $zulaBuildCmd = "Set-Location '$ZULA_DIR'; pnpm --filter @zula/api build; Set-Location 'apps\api'; node dist/server.js"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $zulaBuildCmd
    Write-Host "  -> Building ZULA API first, then starting on http://localhost:4100" -ForegroundColor DarkGray
} else {
    Write-Host "  [SKIP] $ZULA_DIR not found" -ForegroundColor DarkYellow
}

# -- 4. NEXUS (7700)
Write-Host "[4/4] Starting NEXUS..." -ForegroundColor Yellow
$nexusCmd  = "Set-Location '$Root'; "
$nexusCmd += "`$env:NEXUS_AUTH_TOKEN='$TOKEN'; "
$nexusCmd += "`$env:NEXUS_HOST='127.0.0.1'; "
$nexusCmd += "`$env:NEXUS_PORT='7700'; "
$nexusCmd += "`$env:LEONIDAS_BASE_URL='http://127.0.0.1:8700'; "
$nexusCmd += "`$env:ZULA_BASE_URL='http://127.0.0.1:4100'; "
$nexusCmd += "`$env:ALPHA_BASE_URL='http://127.0.0.1:8101'; "
$nexusCmd += "uvicorn nexus.backend.app:app --host 127.0.0.1 --port 7700"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $nexusCmd
Write-Host "  -> http://localhost:7700" -ForegroundColor Green

# -- Wait and health check
Write-Host ""
Write-Host "Waiting 15 seconds for all services..." -ForegroundColor DarkCyan
Start-Sleep 15

Write-Host ""
Write-Host "===== Health Check =====" -ForegroundColor Cyan
$headers = @{ Authorization = "Bearer $TOKEN" }
@(
    @{ Name = "LEONIDAS"; URL = "http://localhost:8700/health" },
    @{ Name = "ALPHA   "; URL = "http://localhost:8101/health" },
    @{ Name = "ZULA    "; URL = "http://localhost:4100/health" },
    @{ Name = "NEXUS   "; URL = "http://localhost:7700/health" }
) | ForEach-Object {
    try {
        $resp = Invoke-WebRequest $_.URL -Headers $headers -UseBasicParsing -TimeoutSec 5
        Write-Host "  $($_.Name)  OK" -ForegroundColor Green
    } catch {
        Write-Host "  $($_.Name)  FAIL - $_" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  NEXUS Studio: http://localhost:7700/studio" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor Cyan
Start-Process "http://localhost:7700/studio"
