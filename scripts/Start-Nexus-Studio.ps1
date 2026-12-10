#requires -Version 5.1
[CmdletBinding()]
param([switch]$SkipUpdate)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$StackLauncher = Join-Path $ScriptDir "Start-Nexus-Stack.ps1"

if (-not (Test-Path $StackLauncher)) {
  throw "Stack launcher not found: $StackLauncher"
}

Write-Host "Starting NEXUS + LEONIDAS + Studio using the shared validated launcher..." -ForegroundColor Cyan

# Keep one startup path so both entry points use the same repository root,
# virtual environment, authentication token, logs, and health checks.
$Arguments = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $StackLauncher)
if ($SkipUpdate) {
  Write-Host "Note: the unified launcher always fast-forwards main before startup." -ForegroundColor DarkYellow
}

& powershell.exe @Arguments
if ($LASTEXITCODE -ne 0) {
  throw "NEXUS stack startup failed. Review the service log files in the repository root."
}
