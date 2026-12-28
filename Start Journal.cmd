@echo off
cd /d "%~dp0"
where.exe node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org/ and reopen Start Journal.cmd.
  pause
  exit /b 1
)
node start.mjs --open
if errorlevel 1 pause
