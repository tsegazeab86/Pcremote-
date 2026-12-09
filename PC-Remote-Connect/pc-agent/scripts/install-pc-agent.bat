@echo off
setlocal
title PC Remote Connect - Windows Agent Installer

echo ==================================================
echo   PC Remote Connect - Windows PC Agent Setup
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js 20 LTS or newer is required but was not found in PATH.
  echo Install Node.js LTS from https://nodejs.org/ and run this script again.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo [ERROR] Detected Node.js major version %NODE_MAJOR%. Node.js 20 or newer is required.
  pause
  exit /b 1
)

echo Detected Node.js:
node -v
echo.

pushd "%~dp0\..\.."
echo [1/2] Installing @pc-remote-connect/shared dependencies...
call npm --prefix shared install --no-audit --no-fund
if errorlevel 1 (
  echo [ERROR] Failed to install shared package dependencies.
  popd
  pause
  exit /b 1
)

echo [2/2] Installing PC Agent dependencies...
call npm --prefix pc-agent install --no-audit --no-fund
if errorlevel 1 (
  echo [ERROR] Failed to install pc-agent dependencies.
  popd
  pause
  exit /b 1
)

popd
echo.
echo [SUCCESS] PC Remote Connect Agent dependencies installed.
echo Double-click start-pc-agent.bat to start the Windows PC Agent.
pause
exit /b 0
