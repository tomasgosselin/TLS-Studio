@echo off
setlocal
pushd "%~dp0" || exit /b 1
if "%~1"=="" (
  wsl.exe --exec sh ./reset-wsl.sh
) else (
  wsl.exe --distribution "%~1" --exec sh ./reset-wsl.sh
)
set "result=%ERRORLEVEL%"
popd
pause
exit /b %result%
