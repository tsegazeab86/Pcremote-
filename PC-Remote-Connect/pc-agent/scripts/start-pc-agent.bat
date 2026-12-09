@echo off
setlocal
title PC Remote Connect - Windows PC Agent

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js 20+ was not found in PATH.
  echo Run install-pc-agent.bat after installing Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)

pushd "%~dp0\.."
if not exist "node_modules" (
  echo [INFO] Dependencies not installed yet. Running install-pc-agent.bat...
  call "%~dp0\install-pc-agent.bat"
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

echo Starting PC Remote Connect Windows Agent...
echo Control UI will open on http://127.0.0.1:48721
echo.
node src/index.js
set EXIT_CODE=%errorlevel%
popd

if not "%EXIT_CODE%"=="0" (
  echo.
  echo [ERROR] PC Agent exited with code %EXIT_CODE%.
  pause
)
exit /b %EXIT_CODE%
