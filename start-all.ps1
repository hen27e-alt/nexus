# start-all.ps1 - Run from C:\nexus with: .\start-all.ps1
# NEXUS הוא שער יחיד — http://localhost:7700/studio
$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# ── יצירת טוקן משותף אוטומטית ───────────────────────────────────────────────
$Bytes = New-Object byte[] 48
$Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
$TOKEN = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
$ZULA_SECRET = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 42 | % {[char]$_})

# כתוב .env ל-NEXUS (כולל כל הסרוויסים)
@(
    "NEXUS_AUTH_TOKEN=$TOKEN",
    "NEXUS_HOST=127.0.0.1",
    "NEXUS_PORT=7700",
    "LEONIDAS_BASE_URL=http://127.0.0.1:8700",
    "ZULA_BASE_URL=http://127.0.0.1:4100",
    "ALPHA_BASE_URL=http://127.0.0.1:8101",
    "NEXUS_ENGINE_SECRET_ZOULA=$ZULA_SECRET",
    "NEXUS_JOBS_DB_PATH=./data/nexus-jobs.sqlite3",
    "NEXUS_ALLOW_PAID_ZULA_JOBS=false"
) | Set-Content -Encoding UTF8 "$Root\.env"
Write-Host "[TOKEN] טוקן חדש נוצר ונשמר ב-.env" -ForegroundColor Green

Write-Host "" 
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host " NEXUS ECOSYSTEM - Full Startup" -ForegroundColor Cyan
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host ""

# 1. LEONIDAS (Docker)
Write-Host "[1/4] LEONIDAS..." -ForegroundColor Yellow
if (Test-Path "C:\leonidas\docker-compose.yml") {
    Push-Location C:\leonidas
    git pull origin main --quiet 2>$null
    # העבר את הטוקן ל-LEONIDAS
    @("NEXUS_AUTH_TOKEN=$TOKEN") | Set-Content -Encoding UTF8 "C:\leonidas\.env"
    docker compose up -d 2>&1 | Select-String "Started|Running|Healthy|Error|failed" | Write-Host
    Pop-Location
    Write-Host "  -> LEONIDAS (פנימי): http://localhost:8700/health" -ForegroundColor DarkGray
} else { Write-Host "  [SKIP] C:\leonidas not found" -ForegroundColor DarkYellow }

# 2. ZULA (Docker)
Write-Host "[2/4] ZULA..." -ForegroundColor Yellow
if (Test-Path "C:\zula\docker-compose.yml") {
    Push-Location C:\zula
    git pull origin main --quiet 2>$null
    # עדכן את הסוד ב-ZULA .env
    if (Test-Path "C:\zula\.env") {
        $zulaContent = Get-Content "C:\zula\.env"
        if ($zulaContent -match "NEXUS_ENGINE_SECRET_ZOULA") {
            $zulaContent -replace "^NEXUS_ENGINE_SECRET_ZOULA=.*","NEXUS_ENGINE_SECRET_ZOULA=$ZULA_SECRET" | Set-Content "C:\zula\.env"
        } else {
            Add-Content "C:\zula\.env" "NEXUS_ENGINE_SECRET_ZOULA=$ZULA_SECRET"
        }
    }
    docker compose up -d 2>&1 | Select-String "Started|Running|Healthy|Error|failed" | Write-Host
    Pop-Location
    Write-Host "  -> ZULA (פנימי): http://localhost:4100/health" -ForegroundColor DarkGray
} else { Write-Host "  [SKIP] C:\zula not found" -ForegroundColor DarkYellow }

# 3. ALPHA (native uvicorn via start-alpha.cmd)
Write-Host "[3/4] ALPHA..." -ForegroundColor Yellow
$ALPHA_DIR = if (Test-Path "C:\Users\Admin\alpha\start-alpha.cmd") { "C:\Users\Admin\alpha" } elseif (Test-Path "C:\alpha\start-alpha.cmd") { "C:\alpha" } else { $null }
if ($ALPHA_DIR) {
    Push-Location $ALPHA_DIR
    git pull origin work/alpha-foundation-audit --quiet 2>$null
    # Kill old ALPHA if running
    netstat -ano 2>$null | findstr ":8101 " | ForEach-Object {
        $p = ($_ -split '\s+')[-1]
        if ($p -match '^\d+$' -and $p -ne '0') { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }
    }
    $alphaEnv = if ($env:OPENAI_API_KEY) { "`$env:OPENAI_API_KEY='$env:OPENAI_API_KEY'; " } else { "" }
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "${alphaEnv}Set-Location '$ALPHA_DIR'; .\start-alpha.cmd"
    Pop-Location
    Write-Host "  -> http://localhost:8101/health" -ForegroundColor Green
} else { Write-Host "  [SKIP] ALPHA not found at C:\Users\Admin\alpha or C:\alpha" -ForegroundColor DarkYellow }

# 4. NEXUS (uvicorn)
Write-Host "[4/4] NEXUS..." -ForegroundColor Yellow
netstat -ano 2>$null | findstr ":7700 " | ForEach-Object {
    $p = ($_ -split '\s+')[-1]
    if ($p -match '^\d+$' -and $p -ne '0') { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }
}
Push-Location $PSScriptRoot
git pull origin main --quiet 2>$null
pip install -e ".[dev]" -q 2>$null
Pop-Location
$nexusEnv  = "`$env:NEXUS_AUTH_TOKEN='$TOKEN'; "
$nexusEnv += "`$env:NEXUS_HOST='127.0.0.1'; "
$nexusEnv += "`$env:NEXUS_PORT='7700'; "
$nexusEnv += "`$env:LEONIDAS_BASE_URL='http://127.0.0.1:8700'; "
$nexusEnv += "`$env:ZULA_BASE_URL='http://127.0.0.1:4100'; "
$nexusEnv += "`$env:ALPHA_BASE_URL='http://127.0.0.1:8101'; "
$nexusEnv += "`$env:NEXUS_ENGINE_SECRET_ZOULA='$ZULA_SECRET'; "
$nexusEnv += "`$env:NEXUS_JOBS_DB_PATH='./data/nexus-jobs.sqlite3'; "
$nexusEnv += "`$env:NEXUS_ALLOW_PAID_ZULA_JOBS='false'; "
$nexusCmd = "Set-Location '$Root'; $nexusEnv uvicorn nexus.backend.app:app --host 127.0.0.1 --port 7700"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $nexusCmd
Write-Host "  -> NEXUS השער היחיד: http://localhost:7700" -ForegroundColor Green

# Health check
Write-Host ""
Write-Host "Waiting 20 seconds..." -ForegroundColor DarkCyan
Start-Sleep 20

Write-Host ""
Write-Host "===== בדיקת חיים =====" -ForegroundColor Cyan
$headers = @{Authorization = "Bearer $TOKEN"}
@(
    @{Name="LEONIDAS"; URL="http://localhost:8700/health"},
    @{Name="ALPHA    "; URL="http://localhost:8101/health"},
    @{Name="ZULA     "; URL="http://localhost:4100/health"},
    @{Name="NEXUS    "; URL="http://localhost:7700/health"}
) | ForEach-Object {
    try {
        $s = ((Invoke-WebRequest $_.URL -Headers $headers -UseBasicParsing -TimeoutSec 5).Content | ConvertFrom-Json).status
        Write-Host "  $($_.Name)  OK  [$s]" -ForegroundColor Green
    } catch {
        Write-Host "  $($_.Name)  לא מגיב" -ForegroundColor Red
    }
}
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  כניסה: http://localhost:7700/studio" -ForegroundColor Green
Write-Host "  (טוקן חדש הועתק ללוח)" -ForegroundColor Yellow
Write-Host "============================================" -ForegroundColor Cyan
try { Set-Clipboard -Value $TOKEN } catch {}
Start-Process "http://localhost:7700/studio"
