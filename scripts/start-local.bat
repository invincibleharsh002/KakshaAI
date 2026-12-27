@echo off
setlocal
cd /d "%~dp0.."

start "KakshaAI Local Servers" /min cmd /k "npm run dev"
