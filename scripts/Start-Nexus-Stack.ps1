#requires -Version 5.1
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root      = Split-Path -Parent $ScriptDir
$Venv      = Join-Path $Root ".venv"
$Python    = Join-Path $Venv "Scripts\python.exe"

Write-Host "NEXUS launcher" -ForegroundColor Cyan
Write-Host "Root: $Root" -ForegroundColor DarkGray

# --- Prerequisites ---
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git is required. Install Git for Windows." }
if (-not (Get-Command py  -ErrorAction SilentlyContinue)) { throw "Python 3.11+ launcher (py) is required." }

# --- Pull latest ---
git -C $Root fetch origin
if ($LASTEXITCODE -ne 0) { throw "NEXUS fetch failed." }
git -C $Root checkout main
git -C $Root pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw "NEXUS pull failed." }

# --- Virtual environment + dependencies ---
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
if ($LASTEXITCODE -ne 0) { throw "Dependency install failed. See pip output above." }

# --- Rotate auth token ---
$Bytes = New-Object byte[] 48
$Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
$Token = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
$env:NEXUS_AUTH_TOKEN = $Token

# --- Write .env ---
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

# --- Kill any stale process on 7700 ---
$Owners = Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue |
          Select-Object -ExpandProperty OwningProcess -Unique
foreach ($OwnPid in $Owners) {
    if ($OwnPid -and $OwnPid -ne $PID) {
        $Proc = Get-CimInstance Win32_Process -Filter "ProcessId=$OwnPid" -ErrorAction SilentlyContinue
        if ($Proc -and $Proc.CommandLine -match 'uvicorn|nexus') {
            Stop-Process -Id $OwnPid -Force -ErrorAction SilentlyContinue
        } else {
            throw "Port 7700 is in use by PID $OwnPid ($($Proc.Name)). Stop it first."
        }
    }
}

# --- Start ALPHA (port 8101) ---
$AlphaLog = Join-Path $Root "alpha-server.log"
if (Test-Path $AlphaDir) {
    $AlphaPython = Join-Path $AlphaDir ".venv\Scripts\python.exe"
    if (-not (Test-Path $AlphaPython)) { $AlphaPython = $Python }
    $AlphaProc = Start-Process -FilePath $AlphaPython `
        -ArgumentList @("-m","uvicorn","alpha_engine.main:app","--host","127.0.0.1","--port","8101","--log-level","warning") `
        -WorkingDirectory $AlphaDir `
        -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $AlphaLog `
        -RedirectStandardError  ($AlphaLog + ".err")
    Start-Sleep -Seconds 2
    Write-Host "  ALPHA started (PID $($AlphaProc.Id)) -> :8101" -ForegroundColor DarkCyan
}

# --- Start ZULA API (port 4100) ---
$ZulaLog = Join-Path $Root "zula-server.log"
$ZulaServer = Join-Path $ZulaDir "apps\api\dist\server.js"
if ((Test-Path $ZulaDir) -and (Test-Path $ZulaServer)) {
    $NodeCmd = Get-Command node -ErrorAction SilentlyContinue
    $NodeExe = if ($NodeCmd) { $NodeCmd.Source } else { $null }
    if ($NodeExe) {
        $ZulaProc = Start-Process -FilePath $NodeExe `
            -ArgumentList @($ZulaServer) `
            -WorkingDirectory (Join-Path $ZulaDir "apps\api") `
            -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput $ZulaLog `
            -RedirectStandardError  ($ZulaLog + ".err")
        Start-Sleep -Seconds 2
        Write-Host "  ZULA started (PID $($ZulaProc.Id)) -> :4100" -ForegroundColor DarkCyan
    } else {
        Write-Host "  ZULA skipped: node not found in PATH" -ForegroundColor DarkYellow
    }
}

# --- Start NEXUS ---
$Log   = Join-Path $Root "nexus-server.log"
$Nexus = Start-Process -FilePath $Python `
           -ArgumentList @("-m","uvicorn","nexus.backend.app:app","--host","127.0.0.1","--port","7700") `
           -WorkingDirectory $Root `
           -PassThru -WindowStyle Hidden `
           -RedirectStandardOutput $Log `
           -RedirectStandardError  ($Log + ".err")
Start-Sleep -Seconds 5
if ($Nexus.HasExited) { throw "NEXUS exited during startup. Check $Log and $($Log + '.err')" }

# --- Health check ---
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:7700/health" -TimeoutSec 12 | Out-Null
    Write-Host "NEXUS is up on :7700" -ForegroundColor Green
} catch {
    throw "NEXUS health check failed. Check $($Log + '.err') -- $($_.Exception.Message)"
}

# --- Open browser + summary ---
Start-Process "http://127.0.0.1:7700/studio"
Write-Host ""
Write-Host "  Studio:  http://127.0.0.1:7700/studio" -ForegroundColor Green
Write-Host "  Health:  http://127.0.0.1:7700/health"
Write-Host "  Logs:    $Log"
Write-Host "  PID:     $($Nexus.Id)"
Write-Host ""
try   { Set-Clipboard -Value $Token; Write-Host "  Token copied to clipboard." -ForegroundColor Yellow }
catch { Write-Host "  Token saved in $EnvFile (protected)." -ForegroundColor Yellow }
