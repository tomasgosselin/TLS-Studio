@echo off
setlocal
pushd "%~dp0studio" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Installer Node.js 24 avec npm avant de demarrer TLS Studio.
  goto error
)
node.exe -e "require('ws')" >nul 2>nul
if errorlevel 1 (
  call npm.cmd ci --ignore-scripts
  if errorlevel 1 goto error
)
node.exe index.js --open
if errorlevel 1 goto error
popd
exit /b 0
:error
popd
pause
exit /b 1
