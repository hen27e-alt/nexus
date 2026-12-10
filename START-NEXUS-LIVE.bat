@echo off
setlocal
title NEXUS LIVE CONTROL CENTER
cd /d "%~dp0"
echo.
echo  ==========================================
echo       NEXUS - LIVE CONTROL CENTER
echo  ==========================================
echo.
echo  Project folder:
echo  %CD%
echo.

if not exist "scripts\Start-Nexus-Studio.ps1" (
  echo ERROR: The NEXUS startup script was not found.
  echo This BAT file must be inside the main NEXUS folder,
  echo next to the "scripts" folder.
  echo.
  pause
  exit /b 1
)

echo Starting NEXUS. Please wait...
echo Do not close this window.
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-Nexus-Studio.ps1"
set "RC=%ERRORLEVEL%"

echo.
if not "%RC%"=="0" (
  echo NEXUS STARTUP FAILED. Exit code: %RC%
  echo Please take a screenshot of this window and send it.
) else (
  echo Startup script finished. If the browser did not open,
  echo please send a screenshot of this window.
)
echo.
pause
exit /b %RC%
