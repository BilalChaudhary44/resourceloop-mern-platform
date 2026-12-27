@echo off
setlocal
title ResourceLoop - Launcher

set "ROOT=%~dp0"
set "SERVER_DIR=%ROOT%server"
set "CLIENT_DIR=%ROOT%client"
set "FRONTEND_URL=http://localhost:5173"
set "BACKEND_TITLE=ResourceLoop - Backend"
set "FRONTEND_TITLE=ResourceLoop - Frontend"

echo ============================================================
echo   ResourceLoop - Start Project
echo ============================================================
echo.

echo [1/5] Checking Node.js and npm...
where node >nul 2>nul
if errorlevel 1 (
    echo   [MISSING] Node.js is not installed or not in PATH.
    echo            Install Node.js from https://nodejs.org, then run this file again.
    echo.
    pause
    exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
    echo   [MISSING] npm is not installed or not in PATH.
    echo            Reinstall Node.js ^(npm is included^), then run this file again.
    echo.
    pause
    exit /b 1
)
for /f "delims=" %%V in ('node -v') do set "NODE_VER=%%V"
for /f "delims=" %%V in ('npm -v') do set "NPM_VER=%%V"
echo   OK - Node.js %NODE_VER%, npm %NPM_VER%
echo.

echo [2/5] Checking project folders and package.json files...
if not exist "%SERVER_DIR%\" (
    echo   [MISSING] Backend folder: "%SERVER_DIR%"
    echo.
    pause
    exit /b 1
)
if not exist "%CLIENT_DIR%\" (
    echo   [MISSING] Frontend folder: "%CLIENT_DIR%"
    echo.
    pause
    exit /b 1
)
if not exist "%SERVER_DIR%\package.json" (
    echo   [MISSING] "%SERVER_DIR%\package.json"
    echo.
    pause
    exit /b 1
)
if not exist "%CLIENT_DIR%\package.json" (
    echo   [MISSING] "%CLIENT_DIR%\package.json"
    echo.
    pause
    exit /b 1
)
echo   OK - server and client folders with package.json found.
echo.

echo [3/5] Starting backend: npm run dev in server
call :is_running "%BACKEND_TITLE%"
if "%IS_RUNNING%"=="1" (
    echo   Already running - skipping duplicate window.
) else (
    start "%BACKEND_TITLE%" /D "%SERVER_DIR%" cmd /k "title %BACKEND_TITLE% & npm run dev"
    echo   Started in a separate window.
)
echo.

echo [4/5] Starting frontend: npm run dev in client
call :is_running "%FRONTEND_TITLE%"
if "%IS_RUNNING%"=="1" (
    echo   Already running - skipping duplicate window.
) else (
    start "%FRONTEND_TITLE%" /D "%CLIENT_DIR%" cmd /k "title %FRONTEND_TITLE% & npm run dev"
    echo   Started in a separate window.
)
echo.

echo [5/5] Opening frontend in default browser...
ping -n 4 127.0.0.1 >nul
netstat -ano | findstr /R ":5173 .*LISTENING" >nul
if not errorlevel 1 echo   [NOTE] Port 5173 is in use; if Vite chose another port, use the URL shown in the Frontend window.
start "" "%FRONTEND_URL%"
echo   Opened %FRONTEND_URL%
echo.
echo ResourceLoop is running. Use STOP-PROJECT.bat to stop it.
endlocal
exit /b 0

:is_running
set "IS_RUNNING=0"
tasklist /FI "WINDOWTITLE eq %~1" /FO CSV /NH 2>nul | findstr /I "cmd.exe" >nul
if not errorlevel 1 set "IS_RUNNING=1"
exit /b 0
