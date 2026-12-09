@echo off
REM UngalPro HR - set a fresh owner password (creates the owner if missing).
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
git add -A
git commit -m "HR owner password reset script"
git push origin HEAD
if errorlevel 1 goto failed
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && git pull --ff-only && node deploy/reset-owner.cjs blacandpinkofficial@gmail.com \"Srinivasan Ramachandran\" && node deploy/reset-owner.cjs mohanbabu@bluechiphr.com \"Mohan Babu\""
if errorlevel 1 goto failed
echo Copy the password above, then log in at https://hr.ungalpro.com
pause
exit /b 0
:failed
echo FAILED - copy this window and paste it to Claude.
pause
exit /b 1
