@echo off
setlocal
cd /d "%~dp0"
title Circles - CodeAlpha Task 2
echo.
echo ============================================
echo              CIRCLES - TASK 2
echo ============================================
where node >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found. Install Node.js 22.13 or newer first.
    pause
    exit /b 1
)
node -e "require('node:sqlite')"
if errorlevel 1 (
    echo Please update Node.js to version 22.13 or newer.
    pause
    exit /b 1
)
if not exist "node_modules\express\package.json" (
    echo Installing project dependencies. Please wait...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo Installation failed. Check your internet connection.
        pause
        exit /b 1
    )
)
echo Starting the website...
echo Keep this window open while using Circles.
echo If the browser does not open, visit http://127.0.0.1:3001
echo.
node server.js --open
echo.
echo The server has stopped.
pause
