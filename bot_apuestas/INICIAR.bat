@echo off
chcp 65001 >nul
cd /d "%~dp0"
python apuestas.py
echo.
pause
