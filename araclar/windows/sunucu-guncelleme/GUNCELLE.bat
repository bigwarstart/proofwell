@echo off
title Proofwell - Sunucu guncellemesi
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0guncelle.ps1" %*
echo.
pause
