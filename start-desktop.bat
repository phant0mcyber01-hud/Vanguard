@echo off
title Vanguard Studio Desktop Launcher
cd /d "%~dp0"

echo [Vanguard Studio] Checking frontend bundle...
if not exist "frontend\dist\index.html" (
  call npm --prefix frontend run build
)

if not exist "desktop\node_modules\electron" (
  echo [Vanguard Studio] Installing Electron dependencies...
  call npm --prefix desktop install
)

if not exist "desktop\node_modules\electron\dist\electron.exe" (
  echo [Vanguard Studio] Downloading native Electron runtime...
  call node desktop\node_modules\electron\install.js
)

echo [Vanguard Studio] Launching Native Desktop Workbench...
call npm --prefix desktop start
