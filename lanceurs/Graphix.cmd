@echo off
chcp 65001 >nul
title Graphix
cd /d "%~dp0"
"%~dp0runtime\node.exe" "%~dp0server\index.js" %*
if errorlevel 1 pause
