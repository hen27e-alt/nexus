# NEXUS Desktop Launcher
# Double-click to start all NEXUS services and open the app.
# Install the desktop shortcut once with: PowerShell -ExecutionPolicy Bypass -File install-shortcut.ps1

param(
    [switch]$NoElectron   # start backend only, no UI (for Task Scheduler)
)

Add-Type -AssemblyName System.Windows.Forms
$NexusRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir    = "C:\ProgramData\NEXUS\logs"
$PidFile   = "C:\ProgramData\NEXUS\launcher.pid"
$IconPath  = Join-Path $NexusRoot "nexus-desktop\build\icon.ico"
$ErrorLog  = "C:\ProgramData\NEXUS\launcher-error.log"

# Ensure log directory exists early
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

# Global error handler - writes to log and shows message box
trap {
    $errMsg = "NEXUS Launcher Error:`n$($_.Exception.Message)`n`nAt: $($_.InvocationInfo.PositionMessage)"
    $errMsg | Out-File -FilePath $ErrorLog -Encoding utf8 -Append
    [System.Windows.Forms.MessageBox]::Show($errMsg, "NEXUS - Error", "OK", "Error") | Out-Null
    exit 1
}

Start-Transcript -Path "C:\ProgramData\NEXUS\launcher.log" -Append -NoClobber -ErrorAction SilentlyContinue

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


# ── start HOME SENSING (port 8900) — optional ────────────────────────────────

$sensingSecret = [System.Environment]::GetEnvironmentVariable("NEXUS_ENGINE_SECRET_SENSING", "User")
if (-not $sensingSecret) {
    $sensingSecret = [System.Environment]::GetEnvironmentVariable("NEXUS_ENGINE_SECRET_SENSING", "Machine")
}

if ($sensingSecret -and -not (Test-Port 8900)) {
    Write-Host "[nexus-sensing] starting..." -ForegroundColor Cyan
    $sensingDir = "$NexusRoot\nexus-sensing"
    if (Test-Path "$sensingDir\dist\http-server.js") {
        $sensingLog = Join-Path $LogDir "nexus-sensing"
        Start-Process powershell.exe `
            -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"`$env:NEXUS_ENGINE_SECRET_SENSING='$($sensingSecret)'; `$env:NEXUS_API_URL='http://127.0.0.1:7700'; node '$($sensingDir)\dist\http-server.js'`"" `
            -WindowStyle Hidden `
            -RedirectStandardOutput "$sensingLog.stdout.log" `
            -RedirectStandardError  "$sensingLog.stderr.log"
    }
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

# ── Tailscale web mode ───────────────────────────────────────────────────────

$tsIP = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -like "100.*" } |
    Select-Object -First 1).IPAddress

if ($tsIP) {
    $webRunning = Test-Port 5173
    if (-not $webRunning) {
        Write-Host "[nexus-web] starting on http://${tsIP}:5173" -ForegroundColor Cyan
        Start-Hidden "nexus-web" "$NexusRoot\nexus-desktop" "pnpm web"
        $null = Wait-Port 5173 30
    } else {
        Write-Host "[nexus-web] already running" -ForegroundColor Green
    }
} else {
    Write-Host "[nexus-web] Tailscale not connected — skipping web mode" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "NEXUS is running." -ForegroundColor Green
Write-Host "  Desktop : Electron app"
if ($tsIP) {
    Write-Host "  Mobile  : http://${tsIP}:5173" -ForegroundColor Cyan
}
Write-Host "  Backend : http://127.0.0.1:7700"
Write-Host "  Logs    : $LogDir"

Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
