@echo off
setlocal
title ResourceLoop - Stop Project

set "BACKEND_TITLE=ResourceLoop - Backend"
set "FRONTEND_TITLE=ResourceLoop - Frontend"

echo ============================================================
echo   ResourceLoop - Stop Project
echo ============================================================
echo.

call :stop_window "%BACKEND_TITLE%"
call :stop_window "%FRONTEND_TITLE%"

echo.
echo Only terminal windows started by START-PROJECT.bat were targeted.
echo.
pause
exit /b 0

:stop_window
set "WIN_TITLE=%~1"
set "STOPPED=0"
for /f "tokens=1,2 delims=," %%A in ('tasklist /FI "WINDOWTITLE eq %WIN_TITLE%" /FO CSV /NH 2^>nul') do (
    if /I "%%~A"=="cmd.exe" (
        taskkill /PID %%~B /T >nul 2>nul
        if errorlevel 1 taskkill /PID %%~B /T /F >nul 2>nul
        if not errorlevel 1 (
            echo   Stopped %WIN_TITLE% ^(PID %%~B^)
            set "STOPPED=1"
        ) else (
            echo   [WARNING] Could not stop %WIN_TITLE% ^(PID %%~B^). Stop it manually.
        )
    )
)
if "%STOPPED%"=="0" echo   %WIN_TITLE% is not running.
exit /b 0
