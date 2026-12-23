@echo off
rem Double-click to install and start OmniOps AI with Docker. Pass options through: install.cmd -Demo
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
echo.
pause
