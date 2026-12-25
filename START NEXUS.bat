@echo off
title NEXUS Startup
echo.
echo  Starting NEXUS ecosystem...
echo.

cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File "%~dp0start-all.ps1"

pause
