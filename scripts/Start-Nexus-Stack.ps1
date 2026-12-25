#requires -Version 5.1
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root      = Split-Path -Parent $ScriptDir
$Venv      = Join-Path $Root ".venv"
$Python    = Join-Path $Venv "Scripts\python.exe"

Write-Host "NEXUS launcher" -ForegroundColor Cyan
Write-Host "Root: $Root" -ForegroundColor DarkGray

# ── Prerequisites ─────────────────────────────────────────────────────────────
if (-not (Get-Command git -ErrorAction SilentlyContinue))  { throw "Git is required. Install Git for Windows." }
if (-not (Get-Command py  -ErrorAction SilentlyContinue))  { throw "Python 3.11+ launcher (py) is required." }

# ── Pull latest ───────────────────────────────────────────────────────────────
git -C $Root fetch origin
if ($LASTEXITCODE -ne 0) { throw "NEXUS fetch failed." }
git -C $Root checkout main
git -C $Root pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw "NEXUS pull failed." }

# ── Virtual environment + dependencies ───────────────────────────────────────
if (-not (Test-Path $Venv)) {
    py -3 -m venv $Venv
    if ($LASTEXITCODE -ne 0) { throw "venv creation failed." }
}
if (-not (Test-Path $Python)) { throw "Could not create Python venv at $Venv." }

& $Python -m pip install --quiet --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "pip upgrade failed." }

# Install NEXUS (always). Install engines if their dirs exist.
$InstallTargets = @("-e", $Root)
$LeonidasDir = "C:\Users\Admin\leonidas"
$AlphaDir    = "C:\Users\Admin\alpha"
if (Test-Path $LeonidasDir) { $InstallTargets += "-e"; $InstallTargets += "$LeonidasDir[api]" }
if (Test-Path $AlphaDir)    { $InstallTargets += "-e"; $InstallTargets += $AlphaDir }

& $Python -m pip install --quiet @InstallTargets
if ($LASTEXITCODE -ne 0) { throw "Dependency install failed — see pip output above." }

# ── Rotate auth token ─────────────────────────────────────────────────────────
$Bytes = New-Object byte[] 48
$Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
$Token = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
$env:NEXUS_AUTH_TOKEN = $Token

# ── Write .env ────────────────────────────────────────────────────────────────
$ZulaDir = "C:\Users\Admin\zula"
$EnvFile = Join-Path $Root ".env"
$EnvLines = @(
    "NEXUS_AUTH_TOKEN=$Token",
    "NEXUS_HOST=127.0.0.1",
    "NEXUS_PORT=7700"
)
if (Test-Path $LeonidasDir) { $EnvLines += "LEONIDAS_APP_DIR=$LeonidasDir" }
else                         { $EnvLines += "LEONIDAS_BASE_URL=http://127.0.0.1:8700" }
if (Test-Path $AlphaDir)    { $EnvLines += "ALPHA_APP_DIR=$AlphaDir" }
else                         { $EnvLines += "ALPHA_BASE_URL=http://127.0.0.1:8101" }
if (Test-Path $ZulaDir)     { $EnvLines += "ZULA_APP_DIR=$ZulaDir" }
else                         { $EnvLines += "ZULA_BASE_URL=http://127.0.0.1:4100" }
$EnvLines | Set-Content -Encoding UTF8 $EnvFile

# Restrict .env to current user only
$Identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $EnvFile /inheritance:r /grant:r "$($Identity):(R,W)" | Out-Null

# ── Kill any stale process on 7700 ───────────────────────────────────────────
$Owners = Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue |
          Select-Object -ExpandProperty OwningProcess -Unique
foreach ($Pid in $Owners) {
    if ($Pid -and $Pid -ne $PID) {
        $Proc = Get-CimInstance Win32_Process -Filter "ProcessId=$Pid" -ErrorAction SilentlyContinue
        if ($Proc -and $Proc.CommandLine -match 'uvicorn|nexus') {
            Stop-Process -Id $Pid -Force -ErrorAction SilentlyContinue
        } else {
            throw "Port 7700 is in use by PID $Pid ($($Proc.Name)). Stop it first."
        }
    }
}

# ── Start NEXUS — it manages LEONIDAS, ALPHA and ZULA internally ──────────────
$Log   = Join-Path $Root "nexus-server.log"
$Nexus = Start-Process -FilePath $Python `
           -ArgumentList @("-m","uvicorn","nexus.backend.app:app","--host","127.0.0.1","--port","7700") `
           -WorkingDirectory $Root `
           -PassThru -WindowStyle Hidden `
           -RedirectStandardOutput $Log `
           -RedirectStandardError  ($Log + ".err")
Start-Sleep -Seconds 5
if ($Nexus.HasExited) { throw "NEXUS exited during startup. Check $Log and $($Log).err" }

# ── Health check ──────────────────────────────────────────────────────────────
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:7700/health" -TimeoutSec 12 | Out-Null
    Write-Host "NEXUS is up on :7700" -ForegroundColor Green
} catch {
    throw "NEXUS health check failed. Check $($Log).err — $($_.Exception.Message)"
}

# ── Open browser + summary ───────────────────────────────────────────────────
Start-Process "http://127.0.0.1:7700/studio"
Write-Host ""
Write-Host "  Studio:  http://127.0.0.1:7700/studio" -ForegroundColor Green
Write-Host "  Health:  http://127.0.0.1:7700/health"
Write-Host "  Logs:    $Log"
Write-Host "  PID:     $($Nexus.Id)"
Write-Host ""
try   { Set-Clipboard -Value $Token; Write-Host "  Token copied to clipboard." -ForegroundColor Yellow }
catch { Write-Host "  Token saved in $EnvFile (protected)." -ForegroundColor Yellow }
