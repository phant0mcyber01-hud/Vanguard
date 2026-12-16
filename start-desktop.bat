@echo off
title Vanguard Studio Desktop Launcher
cd /d "%~dp0"
echo [Vanguard Studio] Building UI bundle if needed...
if not exist "frontend\dist\index.html" (
  call npm --prefix frontend run build
)
if not exist "desktop\node_modules\electron" (
  echo [Vanguard Studio] Installing Electron desktop runtime...
  call npm --prefix desktop install
)
echo [Vanguard Studio] Launching Native Desktop Workbench...
call npm --prefix desktop start
