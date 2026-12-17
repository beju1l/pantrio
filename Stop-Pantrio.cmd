@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$binary = Join-Path (Get-Location) 'backend\target\release\pantrio.exe'; Get-Process -Name pantrio -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $binary } | Stop-Process"
