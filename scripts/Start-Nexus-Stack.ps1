#requires -Version 5.1
$ErrorActionPreference = "Stop"

# This script lives in <repo>\scripts; all project paths are rooted one level above it.
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $ScriptDir
$Leonidas = Join-Path $Root "leonidas"
$MisplacedPaths = @(
  (Join-Path $ScriptDir "leonidas"),
  (Join-Path (Split-Path -Parent $Root) "leonidas")
)
$Venv = Join-Path $Root ".venv"
$Python = Join-Path $Venv "Scripts\python.exe"

Write-Host "NEXUS + LEONIDAS launcher" -ForegroundColor Cyan
Write-Host "Repository root: $Root" -ForegroundColor DarkGray
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git is required. Install Git for Windows first." }
if (-not (Get-Command py -ErrorAction SilentlyContinue)) { throw "Python 3.11+ launcher (py) is required." }

# Recover a checkout created by either previous faulty launcher.
if (-not (Test-Path $Leonidas)) {
  foreach ($Candidate in $MisplacedPaths) {
    if ((Test-Path $Candidate) -and (Test-Path (Join-Path $Candidate ".git"))) {
      Write-Host "Moving existing LEONIDAS checkout from $Candidate to $Leonidas..."
      Move-Item -Path $Candidate -Destination $Leonidas
      break
    }
  }
}

if (-not (Test-Path $Leonidas)) {
  git clone https://github.com/hen27e-alt/leonidas.git $Leonidas
  if ($LASTEXITCODE -ne 0) { throw "LEONIDAS clone failed." }
} else {
  git -C $Leonidas fetch origin
  if ($LASTEXITCODE -ne 0) { throw "LEONIDAS fetch failed." }
  git -C $Leonidas checkout main
  if ($LASTEXITCODE -ne 0) { throw "Could not switch LEONIDAS checkout to main." }
  git -C $Leonidas pull --ff-only origin main
  if ($LASTEXITCODE -ne 0) { throw "LEONIDAS update failed." }
}

git -C $Root fetch origin
if ($LASTEXITCODE -ne 0) { throw "NEXUS fetch failed." }
git -C $Root checkout main
if ($LASTEXITCODE -ne 0) { throw "Could not switch NEXUS checkout to main." }
git -C $Root pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw "NEXUS update failed." }

if (-not (Test-Path $Venv)) {
  py -3 -m venv $Venv
  if ($LASTEXITCODE -ne 0) { throw "Python virtual environment creation failed." }
}
if (-not (Test-Path $Python)) { throw "Could not create Python virtual environment at $Venv." }

& $Python -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "pip upgrade failed." }
& $Python -m pip install -e $Root -e ($Leonidas + "[api]")
if ($LASTEXITCODE -ne 0) { throw "NEXUS/LEONIDAS dependency installation failed. See the pip output above." }

# Always rotate the shared service credential at startup. This also invalidates
# any token that may have appeared in terminal output or chat history.
$Bytes = New-Object byte[] 48
$Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
$Token = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
$env:NEXUS_AUTH_TOKEN = $Token

$EnvFile = Join-Path $Root ".env"
$LeonidasEnvFile = Join-Path $Leonidas ".env"
@("NEXUS_AUTH_TOKEN=$Token","NEXUS_HOST=127.0.0.1","NEXUS_PORT=7700","LEONIDAS_BASE_URL=http://127.0.0.1:8700") | Set-Content -Encoding UTF8 $EnvFile
@("NEXUS_AUTH_TOKEN=$Token") | Set-Content -Encoding UTF8 $LeonidasEnvFile

# Restrict both credential files to the current Windows account.
$Identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
foreach ($CredentialFile in @($EnvFile, $LeonidasEnvFile)) {
  & icacls.exe $CredentialFile /inheritance:r /grant:r "$($Identity):(R,W)" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not restrict permissions on $CredentialFile" }
}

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
Start-Sleep -Seconds 3
if ($Leo.HasExited) { throw "LEONIDAS exited during startup. Inspect $LeoLog and $($LeoLog).err" }

$Nexus = Start-Process -FilePath $Python -ArgumentList @("-m","uvicorn","nexus.backend.app:app","--host","127.0.0.1","--port","7700") -WorkingDirectory $Root -PassThru -WindowStyle Hidden -RedirectStandardOutput $NexusLog -RedirectStandardError ($NexusLog + ".err")
Start-Sleep -Seconds 3
if ($Nexus.HasExited) { throw "NEXUS exited during startup. Inspect $NexusLog and $($NexusLog).err" }

try {
  Invoke-RestMethod -Uri "http://127.0.0.1:7700/health" -TimeoutSec 8 | Out-Null
  Write-Host "NEXUS is responding on 7700." -ForegroundColor Green
} catch {
  throw "NEXUS process is running but health check failed. Inspect $NexusLog and $($NexusLog).err. Details: $($_.Exception.Message)"
}
try {
  $HealthHeaders = @{ Authorization = "Bearer $Token" }
  Invoke-RestMethod -Uri "http://127.0.0.1:8700/health" -Headers $HealthHeaders -TimeoutSec 8 | Out-Null
  Write-Host "LEONIDAS is responding on 8700 (authenticated)." -ForegroundColor Green
} catch {
  throw "LEONIDAS process is running but health check failed. Inspect $LeoLog and $($LeoLog).err. Details: $($_.Exception.Message)"
}

Start-Process "http://127.0.0.1:7700/studio"
Write-Host ""
Write-Host "Studio:   http://127.0.0.1:7700/studio" -ForegroundColor Green
try { Set-Clipboard -Value $Token; Write-Host "A newly rotated Studio API token was copied to clipboard." -ForegroundColor Yellow } catch { Write-Host "Token generated and saved in protected local environment files." -ForegroundColor Yellow }
Write-Host "NEXUS:    http://127.0.0.1:7700/health"
Write-Host "LEONIDAS: http://127.0.0.1:8700/health"
Write-Host "Logs:     $Root"
Write-Host "PIDs:     LEONIDAS=$($Leo.Id) NEXUS=$($Nexus.Id)"
