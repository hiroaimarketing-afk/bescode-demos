@echo off
setlocal

set "PROJECT_ROOT=%~dp0..\.."
set "BUNDLED_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"

if not "%GOOGLE_MAPS_API_KEY%"=="" (
  echo GOOGLE_MAPS_API_KEY is already set in this terminal.
  set /p "NEW_GOOGLE_MAPS_API_KEY=Paste a new key, or press Enter to reuse it: "
  if not "%NEW_GOOGLE_MAPS_API_KEY%"=="" set "GOOGLE_MAPS_API_KEY=%NEW_GOOGLE_MAPS_API_KEY%"
) else (
  set /p "GOOGLE_MAPS_API_KEY=Enter Google Maps API key: "
)

if "%GOOGLE_MAPS_API_KEY%"=="" (
  echo Google Maps API key is empty.
  exit /b 1
)

if "%LEAD_MANAGER_PASSWORD%"=="" (
  set /p "LEAD_MANAGER_PASSWORD=Set team login password, or press Enter for local-only no password: "
)

if exist "%BUNDLED_NODE%" (
  set "NODE_EXE=%BUNDLED_NODE%"
) else (
  set "NODE_EXE=node"
)

cd /d "%PROJECT_ROOT%"

echo Starting Lead Manager. Use the URL printed below.
echo Press Ctrl + C to stop.
"%NODE_EXE%" "apps\lead-manager\server.mjs"
