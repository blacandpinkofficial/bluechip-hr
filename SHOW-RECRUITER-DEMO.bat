@echo off
REM Puts the latest UngalPro HR code live, then logs fake recruiter activity
REM (5 calls, 2 interviews, 1 placement) so the owner can see the Recruiter calls report.
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o ServerAliveInterval=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
git add -A
git commit -m "UngalPro HR deploy + recruiter demo %date% %time%"
git push origin HEAD
if errorlevel 1 goto failed
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && git config core.fileMode false && git pull --ff-only && bash deploy/bluechip-deploy.sh && node deploy/fix-company-name.cjs && node scripts/demo-recruiter-activity.mjs"
if errorlevel 1 goto failed
echo.
echo DONE - open hr.ungalpro.com as the owner: Desk, then Recruiter calls.
pause
exit /b 0
:failed
echo.
echo FAILED - copy this whole window and paste it to Claude.
pause
exit /b 1
