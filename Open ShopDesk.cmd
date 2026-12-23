@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" goto missing
if not exist "build\desktop\main.js" goto missing
if not exist "dist\index.html" goto missing
set "ELECTRON_RUN_AS_NODE="
"node_modules\electron\dist\electron.exe" .
if errorlevel 1 (
 echo ShopDesk exited unexpectedly. No legacy data is needed to start the app.
 pause
)
exit /b
:missing
echo Run npm ci and npm run build first. See README.md.
pause
