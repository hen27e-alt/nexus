@echo off
setlocal
title NEXUS LIVE CONTROL CENTER
echo.
echo  NEXUS - LIVE CONTROL CENTER
echo  Updating NEXUS and opening your local Studio...
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-Nexus-Studio.ps1"
if errorlevel 1 (
  echo.
  echo NEXUS could not start. Keep this window open and share the message shown above.
  pause
)
endlocal
