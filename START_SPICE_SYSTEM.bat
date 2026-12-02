@echo off
title SpiceCraft - Spice Management System
cd /d "%~dp0"

echo =====================================================
echo   SpiceCraft - Spice Management System (Standalone)
echo =====================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js v24+ is required to run this system.
  pause
  exit /b 1
)

if not exist "server\node_modules" (
  echo Installing server dependencies...
  call npm --prefix server install
)

if not exist "client\dist\index.html" (
  if not exist "client\node_modules" (
    echo Installing client dependencies...
    call npm --prefix client install
  )
  echo Building frontend...
  call npm --prefix client run build
)

echo Starting Spice Management System on http://localhost:4000 ...
start "" "http://localhost:4000"
node server\src\index.js
pause
