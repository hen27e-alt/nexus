# NEXUS — Install Desktop Shortcut
# Run once: PowerShell -ExecutionPolicy Bypass -File C:\nexus\install-shortcut.ps1

$NexusRoot   = Split-Path -Parent $MyInvocation.MyCommand.Path
$LauncherPs1 = Join-Path $NexusRoot "nexus-launcher.ps1"
$IconPath    = Join-Path $NexusRoot "nexus-desktop\build\icon.ico"
$Desktop     = [System.Environment]::GetFolderPath("Desktop")
$Shortcut    = Join-Path $Desktop "NEXUS.lnk"

if (-not (Test-Path $LauncherPs1)) {
    Write-Error "nexus-launcher.ps1 not found in $NexusRoot"
    exit 1
}

if (-not (Test-Path $IconPath)) {
    Write-Warning "icon.ico not found — shortcut will use default icon"
    $IconPath = ""
}

# Save tokens to current user environment so the launcher can find them without .env
function Save-UserEnv([string]$name, [string]$prompt) {
    $existing = [System.Environment]::GetEnvironmentVariable($name, "User")
    if ($existing) {
        Write-Host "  $name already set in user environment — skipping." -ForegroundColor DarkGray
        return
    }
    $val = Read-Host "  Enter $prompt (leave blank to skip)"
    if ($val.Trim()) {
        [System.Environment]::SetEnvironmentVariable($name, $val.Trim(), "User")
        Write-Host "  $name saved." -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "NEXUS Desktop Installer" -ForegroundColor Cyan
Write-Host "========================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Optional engine tokens (needed to auto-start LEONIDAS / HOME INSPECTOR):"
Save-UserEnv "NEXUS_AUTH_TOKEN" "LEONIDAS token (NEXUS_AUTH_TOKEN)"
Save-UserEnv "NEXUS_ENGINE_SECRET_HOME_INSPECTOR" "HOME INSPECTOR token"
Write-Host ""

# Create the .lnk shortcut
$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut($Shortcut)
$lnk.TargetPath       = "powershell.exe"
$lnk.Arguments        = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$LauncherPs1`""
$lnk.WorkingDirectory = $NexusRoot
$lnk.Description      = "Start NEXUS platform"
if ($IconPath) { $lnk.IconLocation = "$IconPath,0" }
$lnk.Save()

Write-Host "Shortcut created: $Shortcut" -ForegroundColor Green
Write-Host ""
Write-Host "Double-click NEXUS on your desktop to launch." -ForegroundColor White
