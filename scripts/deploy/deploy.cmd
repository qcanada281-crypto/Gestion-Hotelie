@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
set "TEMP=%CD%\storage\deploy-local\temp"
if not exist "%TEMP%\" mkdir "%TEMP%" || exit /b 1
set "TMP=%TEMP%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0prepare.ps1" -Action RemoteDeploy -WindowConfirmation
set "result=%ERRORLEVEL%"
pause
exit /b %result%
