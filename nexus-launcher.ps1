# NEXUS Desktop Launcher
# Double-click to start all NEXUS services and open the app.
# Install the desktop shortcut once with: PowerShell -ExecutionPolicy Bypass -File install-shortcut.ps1

param(
    [switch]$NoElectron   # start backend only, no UI (for Task Scheduler)
)

$NexusRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir    = "C:\ProgramData\NEXUS\logs"
$PidFile   = "C:\ProgramData\NEXUS\launcher.pid"
$IconPath  = Join-Path $NexusRoot "nexus-desktop\build\icon.ico"

# ── helpers ──────────────────────────────────────────────────────────────────

function Ensure-Dir($p) { if (-not (Test-Path $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null } }

function Test-Port([int]$port) {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $c.Connect("127.0.0.1", $port)
        $c.Close()
        return $true
    } catch { return $false }
}

function Show-Toast([string]$title, [string]$msg) {
    try {
        [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
        $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(
            [Windows.UI.Notifications.ToastTemplateType]::ToastText02)
        $template.SelectSingleNode("//text[@id='1']").InnerText = $title
        $template.SelectSingleNode("//text[@id='2']").InnerText = $msg
        $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
        [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("NEXUS").Show($toast)
    } catch { }  # toast unavailable - silent
}

function Start-Hidden([string]$name, [string]$workDir, [string]$cmd) {
    $log = Join-Path $LogDir $name
    $proc = Start-Process powershell.exe `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"Set-Location '$workDir'; $cmd`"" `
        -WindowStyle Hidden `
        -RedirectStandardOutput "$log.stdout.log" `
        -RedirectStandardError  "$log.stderr.log" `
        -PassThru
    return $proc
}

function Wait-Port([int]$port, [int]$timeoutSec = 60) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    while ($sw.Elapsed.TotalSeconds -lt $timeoutSec) {
        if (Test-Port $port) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

# ── single-instance guard ─────────────────────────────────────────────────────

Ensure-Dir $LogDir

if (Test-Path $PidFile) {
    $oldPid = [int](Get-Content $PidFile -ErrorAction SilentlyContinue)
    if ($oldPid -and (Get-Process -Id $oldPid -ErrorAction SilentlyContinue)) {
        Show-Toast "NEXUS" "Already running - bringing window to front."
        $wsh = New-Object -ComObject WScript.Shell
        $wsh.AppActivate("NEXUS") | Out-Null
        exit 0
    }
    Remove-Item $PidFile -Force
}
$PID | Set-Content $PidFile

# ── start NEXUS backend (port 7700) ──────────────────────────────────────────

if (Test-Port 7700) {
    Write-Host "[nexus-server] already running on port 7700" -ForegroundColor Green
} else {
    Write-Host "[nexus-server] starting..." -ForegroundColor Cyan
    Show-Toast "NEXUS" "Starting backend…"
    Start-Hidden "nexus-server" "$NexusRoot\nexus-server" "pnpm dev"

    if (-not (Wait-Port 7700 60)) {
        $msg = "NEXUS backend failed to start. Check C:\ProgramData\NEXUS\logs\nexus-server.stderr.log"
        [System.Windows.Forms.MessageBox]::Show($msg, "NEXUS - Error", "OK", "Error") | Out-Null
        Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
        exit 1
    }
    Write-Host "[nexus-server] ready on port 7700" -ForegroundColor Green
}

# ── start LEONIDAS (port 8700) - optional, skipped if token not set ──────────

$leonidasToken = [System.Environment]::GetEnvironmentVariable("NEXUS_AUTH_TOKEN", "User")
if (-not $leonidasToken) {
    $leonidasToken = [System.Environment]::GetEnvironmentVariable("NEXUS_AUTH_TOKEN", "Machine")
}

if ($leonidasToken -and -not (Test-Port 8700)) {
    Write-Host "[leonidas] starting..." -ForegroundColor Cyan
    $leonidasDir = "$env:USERPROFILE\leonidas"
    if (Test-Path $leonidasDir) {
        $leonidasLog = Join-Path $LogDir "leonidas"
        Start-Process powershell.exe `
            -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"`$env:NEXUS_AUTH_TOKEN='$leonidasToken'; leonidas serve --host 127.0.0.1 --port 8700`"" `
            -WindowStyle Hidden `
            -RedirectStandardOutput "$leonidasLog.stdout.log" `
            -RedirectStandardError  "$leonidasLog.stderr.log"
    }
}

# ── start HOME INSPECTOR (port 8800) - optional ───────────────────────────────

$hiSecret = [System.Environment]::GetEnvironmentVariable("NEXUS_ENGINE_SECRET_HOME_INSPECTOR", "User")
if (-not $hiSecret) {
    $hiSecret = [System.Environment]::GetEnvironmentVariable("NEXUS_ENGINE_SECRET_HOME_INSPECTOR", "Machine")
}

if ($hiSecret -and -not (Test-Port 8800)) {
    Write-Host "[home-inspector] starting..." -ForegroundColor Cyan
    $hiDir = "$NexusRoot\nexus-home-inspector"
    if (Test-Path "$hiDir\dist\http-server.js") {
        $hiLog = Join-Path $LogDir "home-inspector"
        Start-Process powershell.exe `
            -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"`$env:NEXUS_ENGINE_SECRET_HOME_INSPECTOR='$hiSecret'; node '$hiDir\dist\http-server.js'`"" `
            -WindowStyle Hidden `
            -RedirectStandardOutput "$hiLog.stdout.log" `
            -RedirectStandardError  "$hiLog.stderr.log"
    }
}

# ── start ZULA API (port 4100) ───────────────────────────────────────────────

$zulaDir = "C:\zula"
if (-not (Test-Port 4100)) {
    if (Test-Path "$zulaDir\apps\api\dist\server.js") {
        Write-Host "[zula] starting..." -ForegroundColor Cyan
        $zulaLog = Join-Path $LogDir "zula"
        Start-Process powershell.exe `
            -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"Set-Location '$zulaDir'; node apps\api\dist\server.js`"" `
            -WindowStyle Hidden `
            -RedirectStandardOutput "$zulaLog.stdout.log" `
            -RedirectStandardError  "$zulaLog.stderr.log"
        if (Wait-Port 4100 30) {
            Write-Host "[zula] ready on port 4100" -ForegroundColor Green
        } else {
            Write-Host "[zula] did not start in time — continuing anyway" -ForegroundColor Yellow
        }
    } else {
        Write-Host "[zula] dist not found — run: cd C:\zula; pnpm --filter @zula/api build" -ForegroundColor Yellow
    }
} else {
    Write-Host "[zula] already running on port 4100" -ForegroundColor Green
}

# ── open UI ───────────────────────────────────────────────────────────────────

if (-not $NoElectron) {
    $electronProc = Get-Process -Name "electron" -ErrorAction SilentlyContinue
    if ($electronProc) {
        Write-Host "[nexus-desktop] already open" -ForegroundColor Green
        $wsh = New-Object -ComObject WScript.Shell
        $wsh.AppActivate("NEXUS") | Out-Null
    } else {
        Write-Host "[nexus-desktop] launching..." -ForegroundColor Cyan
        Show-Toast "NEXUS" "Opening interface…"
        Start-Hidden "nexus-desktop" "$NexusRoot\nexus-desktop" "pnpm dev"
    }
}

Write-Host ""
Write-Host "NEXUS is running." -ForegroundColor Green
Write-Host "  Backend : http://127.0.0.1:7700"
Write-Host "  Logs    : $LogDir"

Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
