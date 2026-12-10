# NEXUS + LEONIDAS Studio — Windows one-click local launcher
[CmdletBinding()]
param([switch]$SkipUpdate)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$NexusDir = $Root
$LeonidasDir = Join-Path (Split-Path -Parent $Root) "leonidas"
$Python = (Get-Command python -ErrorAction Stop).Source
function Update-Main([string]$Path, [string]$Url) {
  if (-not (Test-Path (Join-Path $Path ".git"))) {
    git clone --branch main $Url $Path
    if ($LASTEXITCODE -ne 0) { throw "Git clone failed: $Url" }
  } elseif (-not $SkipUpdate) {
    git -C $Path fetch origin; if ($LASTEXITCODE -ne 0) { throw "Git fetch failed: $Path" }
    git -C $Path switch main; if ($LASTEXITCODE -ne 0) { throw "Cannot switch to main: $Path" }
    git -C $Path pull --ff-only origin main; if ($LASTEXITCODE -ne 0) { throw "Cannot fast-forward main: $Path. Resolve local changes first." }
  }
}
Write-Host "Updating NEXUS and LEONIDAS main branches..." -ForegroundColor Cyan
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git for Windows is required." }
Update-Main $NexusDir "https://github.com/hen27e-alt/nexus.git"
Update-Main $LeonidasDir "https://github.com/hen27e-alt/leonidas.git"
Write-Host "Creating shared local auth token..." -ForegroundColor Cyan
$TokenFile = Join-Path $NexusDir ".nexus-local-token"
if (Test-Path $TokenFile) { $Token = (Get-Content $TokenFile -Raw).Trim() } else {
  $Bytes = New-Object byte[] 48; $Rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $Rng.GetBytes($Bytes); $Rng.Dispose()
  $Token = [Convert]::ToBase64String($Bytes).TrimEnd("=").Replace("+","-").Replace("/","_")
  Set-Content -Path $TokenFile -Value $Token -NoNewline
}
$env:NEXUS_AUTH_TOKEN = $Token; $env:LEONIDAS_BASE_URL = "http://127.0.0.1:8700"
$env:NEXUS_HOST = "127.0.0.1"; $env:NEXUS_PORT = "7700"
$env:NEXUS_STUDIO_PATH = Join-Path $LeonidasDir "src\leonidas\static\studio.html"
@("NEXUS_AUTH_TOKEN=$Token","LEONIDAS_BASE_URL=http://127.0.0.1:8700","NEXUS_HOST=127.0.0.1","NEXUS_PORT=7700") | Set-Content -Encoding UTF8 (Join-Path $NexusDir ".env")
@("NEXUS_AUTH_TOKEN=$Token") | Set-Content -Encoding UTF8 (Join-Path $LeonidasDir ".env")
Write-Host "Installing Python packages..." -ForegroundColor Cyan
& $Python -m pip install --upgrade pip; if ($LASTEXITCODE -ne 0) { throw "pip upgrade failed" }
& $Python -m pip install -e ($LeonidasDir + "[api]"); if ($LASTEXITCODE -ne 0) { throw "LEONIDAS install failed" }
& $Python -m pip install -e $NexusDir; if ($LASTEXITCODE -ne 0) { throw "NEXUS install failed" }
Write-Host "Starting LEONIDAS on port 8700..." -ForegroundColor Cyan
if (-not (Get-NetTCPConnection -LocalPort 8700 -State Listen -ErrorAction SilentlyContinue)) { Start-Process $Python -ArgumentList @("-m","leonidas.cli","serve","--host","127.0.0.1","--port","8700") -WorkingDirectory $LeonidasDir -WindowStyle Minimized }
Write-Host "Starting NEXUS on port 7700..." -ForegroundColor Cyan
if (-not (Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue)) { Start-Process $Python -ArgumentList @("-m","uvicorn","nexus.backend.app:app","--host","127.0.0.1","--port","7700") -WorkingDirectory $NexusDir -WindowStyle Minimized }
Write-Host "Waiting for both services..." -ForegroundColor Cyan
$Ready = $false
for ($i=0; $i -lt 40; $i++) { Start-Sleep 2; try { $null = Invoke-RestMethod "http://127.0.0.1:8700/health" -Headers @{Authorization="Bearer $Token"} -TimeoutSec 3; $null = Invoke-RestMethod "http://127.0.0.1:7700/health" -TimeoutSec 3; $Ready=$true; break } catch {} }
if (-not $Ready) { throw "Services did not become ready. Check Python installation and service windows." }
Write-Host "Opening Studio through NEXUS..." -ForegroundColor Green
Start-Process ("http://127.0.0.1:7700/studio#token=" + [uri]::EscapeDataString($Token))
Write-Host "NEXUS and LEONIDAS are running. Studio is served by NEXUS." -ForegroundColor Green
