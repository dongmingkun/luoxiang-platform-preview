@echo off
setlocal DisableDelayedExpansion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy\start_preview.ps1" -OpenBrowser
if errorlevel 1 (
    echo.
    echo Could not open the demo. See the error above.
    pause
    exit /b 1
)
exit /b 0
