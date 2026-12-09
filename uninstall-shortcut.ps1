# NEXUS — Remove Desktop Shortcut
# Run: PowerShell -ExecutionPolicy Bypass -File C:\nexus\uninstall-shortcut.ps1

$Desktop  = [System.Environment]::GetFolderPath("Desktop")
$Shortcut = Join-Path $Desktop "NEXUS.lnk"

if (Test-Path $Shortcut) {
    Remove-Item $Shortcut -Force
    Write-Host "Shortcut removed: $Shortcut" -ForegroundColor Green
} else {
    Write-Host "Shortcut not found — nothing to remove." -ForegroundColor Yellow
}

# Note: user environment variables are NOT removed here to preserve tokens.
# To remove them manually:
#   [System.Environment]::SetEnvironmentVariable("NEXUS_AUTH_TOKEN", $null, "User")
#   [System.Environment]::SetEnvironmentVariable("NEXUS_ENGINE_SECRET_HOME_INSPECTOR", $null, "User")
Write-Host "Done." -ForegroundColor Green
