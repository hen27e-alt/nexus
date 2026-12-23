# ============================================================
# start-all.ps1 — הפעל את כל המערכות בלחיצה אחת
# הרץ מ: C:\nexus\  עם:  .\start-all.ps1
# ============================================================
$ErrorActionPreference = "Continue"

# ── 1. קרא טוקנים מ-.env ─────────────────────────────────
$TOKEN = $null; $ZULA_SECRET = $null
if (Test-Path "$PSScriptRoot\.env") {
    Get-Content "$PSScriptRoot\.env" | ForEach-Object {
        if ($_ -match "^NEXUS_AUTH_TOKEN=(.+)$")           { $TOKEN       = $Matches[1].Trim() }
        if ($_ -match "^NEXUS_ENGINE_SECRET_ZOULA=(.+)$")  { $ZULA_SECRET = $Matches[1].Trim() }
    }
}
if (-not $TOKEN) { Write-Host "[ERROR] NEXUS_AUTH_TOKEN חסר ב-.env" -ForegroundColor Red; exit 1 }
if (-not $ZULA_SECRET) { Write-Host "[WARN] NEXUS_ENGINE_SECRET_ZOULA חסר ב-.env — הוסף אותו" -ForegroundColor Red; exit 1 }

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " NEXUS ECOSYSTEM — הפעלה מלאה" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# ── 2. LEONIDAS (Docker) ──────────────────────────────────
Write-Host "[1/4] LEONIDAS..." -ForegroundColor Yellow
if (Test-Path "C:\leonidas\docker-compose.yml") {
    Push-Location C:\leonidas
    git pull origin main --quiet 2>$null
    docker compose up -d 2>&1 | Select-String "Started|Running|Healthy|Error|failed" | Write-Host
    Pop-Location
    Write-Host "  -> http://localhost:8701/health" -ForegroundColor Green
} else { Write-Host "  [SKIP] C:\leonidas לא נמצא" -ForegroundColor DarkYellow }

# ── 3. ZULA (Docker) ──────────────────────────────────────
Write-Host "[2/4] ZULA..." -ForegroundColor Yellow
if (Test-Path "C:\zula\docker-compose.yml") {
    Push-Location C:\zula
    git pull origin main --quiet 2>$null
    docker compose up -d 2>&1 | Select-String "Started|Running|Healthy|Error|failed" | Write-Host
    Pop-Location
    Write-Host "  -> API: http://localhost:4100  |  Web: http://localhost:5200" -ForegroundColor Green
} else { Write-Host "  [SKIP] C:\zula לא נמצא" -ForegroundColor DarkYellow }

# ── 4. ALPHA (Docker) ─────────────────────────────────────
Write-Host "[3/4] ALPHA..." -ForegroundColor Yellow
if (Test-Path "C:\alpha\docker-compose.yml") {
    Push-Location C:\alpha
    git pull origin main --quiet 2>$null
    docker compose up -d 2>&1 | Select-String "Started|Running|Healthy|Error|failed" | Write-Host
    Pop-Location
    Write-Host "  -> http://localhost:8101/health" -ForegroundColor Green
} else { Write-Host "  [SKIP] C:\alpha לא נמצא" -ForegroundColor DarkYellow }

# ── 5. NEXUS (uvicorn) ────────────────────────────────────
Write-Host "[4/4] NEXUS..." -ForegroundColor Yellow
netstat -ano 2>$null | findstr ":7700 " | ForEach-Object {
    $p = ($_ -split '\s+')[-1]
    if ($p -match '^\d+$' -and $p -ne '0') { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }
}
Push-Location $PSScriptRoot
git pull origin main --quiet 2>$null
pip install -e ".[dev]" -q 2>$null
Pop-Location
Start-Process powershell -ArgumentList "-NoExit", "-Command",
    "Set-Location '$PSScriptRoot'; `$env:NEXUS_AUTH_TOKEN='$TOKEN'; `$env:NEXUS_ENGINE_SECRET_ZOULA='$ZULA_SECRET'; uvicorn nexus.backend.app:app --port 7700"
Write-Host "  -> http://localhost:7700/health" -ForegroundColor Green

# ── 6. בדיקת בריאות ──────────────────────────────────────
Write-Host "`nמחכה 20 שניות..." -ForegroundColor DarkCyan
Start-Sleep 20
Write-Host "`n========= תוצאות =========" -ForegroundColor Cyan
$headers = @{Authorization = "Bearer $TOKEN"}
@(
    @{Name="LEONIDAS"; URL="http://localhost:8701/health"},
    @{Name="ALPHA    "; URL="http://localhost:8101/health"},
    @{Name="ZULA     "; URL="http://localhost:4100/health"},
    @{Name="NEXUS    "; URL="http://localhost:7700/health"}
) | ForEach-Object {
    try {
        $s = ((Invoke-WebRequest $_.URL -Headers $headers -UseBasicParsing -TimeoutSec 5).Content | ConvertFrom-Json).status
        Write-Host "  $($_.Name)  OK  [$s]" -ForegroundColor Green
    } catch {
        Write-Host "  $($_.Name)  FAIL" -ForegroundColor Red
    }
}
Write-Host "`n  Studio: http://localhost:7700/studio" -ForegroundColor Cyan
Start-Process "http://localhost:7700/studio"
