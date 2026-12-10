#requires -Version 5.1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Leonidas = Join-Path $Root "leonidas"
$Venv = Join-Path $Root ".venv"
$Python = Join-Path $Venv "Scripts\python.exe"

Write-Host "NEXUS + LEONIDAS launcher" -ForegroundColor Cyan
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git is required. Install Git for Windows first." }
if (-not (Get-Command py -ErrorAction SilentlyContinue)) { throw "Python 3.11+ launcher (py) is required." }

if (-not (Test-Path $Leonidas)) {
  git clone https://github.com/hen27e-alt/leonidas.git $Leonidas
} else {
  git -C $Leonidas fetch origin
  git -C $Leonidas checkout main
  git -C $Leonidas pull --ff-only origin main
}
git -C $Root fetch origin
git -C $Root checkout main
git -C $Root pull --ff-only origin main

if (-not (Test-Path $Venv)) { py -3 -m venv $Venv }
if (-not (Test-Path $Python)) { throw "Could not create Python virtual environment." }

# Install both independent projects into one local runtime environment.
& $Python -m pip install --upgrade pip
& $Python -m pip install -e $Root -e $Leonidas

# Keep one shared secret for NEXUS -> LEONIDAS server-side authentication.
$Token = $null
$EnvFile = Join-Path $Root ".env"
if (Test-Path $EnvFile) {
  $Line = Get-Content $EnvFile | Where-Object { $_ -match '^NEXUS_AUTH_TOKEN=' } | Select-Object -Last 1
  if ($Line) { $Token = $Line.Substring("NEXUS_AUTH_TOKEN=".Length).Trim() }
}
if ([string]::IsNullOrWhiteSpace($Token)) {
  $Bytes = New-Object byte[] 32
  $Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $Rng.GetBytes($Bytes)
  $Token = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
  $Rng.Dispose()
}
$env:NEXUS_AUTH_TOKEN = $Token
@("NEXUS_AUTH_TOKEN=$Token","NEXUS_HOST=127.0.0.1","NEXUS_PORT=7700","LEONIDAS_BASE_URL=http://127.0.0.1:8700") | Set-Content -Encoding UTF8 $EnvFile
@("NEXUS_AUTH_TOKEN=$Token") | Set-Content -Encoding UTF8 (Join-Path $Leonidas ".env")

# Avoid duplicate launchers and stale port owners.
foreach ($Port in @(7700,8700)) {
  $Owners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($Owner in $Owners) {
    if ($Owner -and $Owner -ne $PID) {
      $Proc = Get-CimInstance Win32_Process -Filter "ProcessId=$Owner" -ErrorAction SilentlyContinue
      if ($Proc -and ($Proc.CommandLine -match 'uvicorn|leonidas|nexus')) {
        Stop-Process -Id $Owner -Force -ErrorAction SilentlyContinue
      } else {
        throw "Port $Port is occupied by PID $Owner ($($Proc.Name)). Stop it before launch."
      }
    }
  }
}

$LeoLog = Join-Path $Root "leonidas-server.log"
$NexusLog = Join-Path $Root "nexus-server.log"
$Leo = Start-Process -FilePath $Python -ArgumentList @("-m","uvicorn","leonidas.api.app:app","--host","127.0.0.1","--port","8700") -WorkingDirectory $Leonidas -PassThru -WindowStyle Hidden -RedirectStandardOutput $LeoLog -RedirectStandardError ($LeoLog + ".err")
Start-Sleep -Seconds 2
$Nexus = Start-Process -FilePath $Python -ArgumentList @("-m","uvicorn","nexus.backend.app:app","--host","127.0.0.1","--port","7700") -WorkingDirectory $Root -PassThru -WindowStyle Hidden -RedirectStandardOutput $NexusLog -RedirectStandardError ($NexusLog + ".err")
Start-Sleep -Seconds 3

try {
  $Health = Invoke-RestMethod -Uri "http://127.0.0.1:7700/health" -TimeoutSec 5
  Write-Host "NEXUS is responding on 7700." -ForegroundColor Green
} catch {
  Write-Warning "NEXUS did not answer yet. Check $NexusLog and $($NexusLog).err"
}
Start-Process "http://127.0.0.1:7700/studio"
Write-Host ""
Write-Host "Studio:   http://127.0.0.1:7700/studio" -ForegroundColor Green
Write-Host "Studio API token (paste once in Settings): $Token" -ForegroundColor Yellow
try { Set-Clipboard -Value $Token; Write-Host "Token copied to clipboard." -ForegroundColor Yellow } catch {}
Write-Host "NEXUS:    http://127.0.0.1:7700/health"
Write-Host "LEONIDAS: http://127.0.0.1:8700/health"
Write-Host "Logs:     $Root"
Write-Host "PIDs:     LEONIDAS=$($Leo.Id) NEXUS=$($Nexus.Id)"
