@echo off
cd /d "%~dp0"
pwsh -NoProfile -File tools\stage1b.ps1 open
if errorlevel 1 pause
