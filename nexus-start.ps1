# NEXUS — Startup Script
# Runs all NEXUS services. Designed for Task Scheduler auto-start after Windows boot.
# Usage: PowerShell -ExecutionPolicy Bypass -File C:\nexus\nexus-start.ps1

$NexusRoot = "C:\nexus"
$LogDir    = "C:\ProgramData\NEXUS\logs"

if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

function Start-NexusService {
    param([string]$Name, [string]$WorkDir, [string]$Command, [string]$LogFile)
    Write-Host "[$Name] starting..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"Set-Location '$WorkDir'; $Command`"" `
        -WindowStyle Hidden `
        -RedirectStandardOutput "$LogFile.stdout.log" `
        -RedirectStandardError  "$LogFile.stderr.log" `
        -PassThru
    Write-Host "[$Name] PID $($proc.Id)" -ForegroundColor Green
    return $proc
}

# 1. NEXUS Backend (port 7700)
Start-NexusService `
    -Name    "nexus-server" `
    -WorkDir "$NexusRoot\nexus-server" `
    -Command "pnpm dev" `
    -LogFile "$LogDir\nexus-server"

Start-Sleep -Seconds 3

# 2. NEXUS Frontend / Vite dev server (port 5173)
Start-NexusService `
    -Name    "nexus-renderer" `
    -WorkDir "$NexusRoot\nexus-desktop" `
    -Command "pnpm renderer:dev" `
    -LogFile "$LogDir\nexus-renderer"

Write-Host ""
Write-Host "NEXUS services started." -ForegroundColor Green
Write-Host "Backend : http://127.0.0.1:7700"
Write-Host "Frontend: http://127.0.0.1:5173"
Write-Host ""
Write-Host "Mobile access (after Tailscale Serve is configured):"
Write-Host "  tailscale serve --bg 5173"
Write-Host "  Then open https://<your-machine>.ts.net on your phone"
