@echo off
setlocal
where wsl.exe >nul 2>nul
if errorlevel 1 (
  echo WSL est requis. Utiliser studio.cmd pour lancer le studio Windows.
  goto error
)
pushd "%~dp0" || goto error
if "%~1"=="" goto default
set "STUDIO_DISTRO=%~1"
powershell.exe -NoProfile -Command "wsl.exe --distribution $env:STUDIO_DISTRO --exec sh ./studio-wsl.sh; exit $LASTEXITCODE"
goto done
:default
wsl.exe --exec sh ./studio-wsl.sh
:done
if errorlevel 1 goto error
popd
exit /b 0
:error
echo Verifier la distribution avec wsl.exe --list --verbose.
pause
exit /b 1
