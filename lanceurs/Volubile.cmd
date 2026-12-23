@echo off
chcp 65001 >nul
title Volubile
cd /d "%~dp0"
"%~dp0runtime\node.exe" "%~dp0server\index.js" %*
if errorlevel 1 pause
