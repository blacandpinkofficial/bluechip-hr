@echo off
REM Opens your Chrome and collects job ads. Solve any check in the window when it beeps, then press Enter here.
cd /d %~dp0
if not exist node_modules\playwright ( echo First run: installing the browser driver... & call npm install playwright@1 --no-save --no-audit --no-fund )
node job-leads-browser.mjs Chennai
echo.
echo Done - open job-leads.csv in Excel.
pause
