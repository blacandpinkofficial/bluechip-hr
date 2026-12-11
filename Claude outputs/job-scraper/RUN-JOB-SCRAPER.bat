@echo off
REM Collects public job ads (Indeed India, Naukri) into job-leads.csv. Your own risk - see the top of job-leads-scraper.mjs.
cd /d %~dp0
node job-leads-scraper.mjs Chennai
echo.
echo Open job-leads.csv in Excel. If a line says STOPPED, that site blocked it - do not retry the same day.
pause
