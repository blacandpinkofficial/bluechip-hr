@echo off
REM UngalPro HR - add a new agency (its own database + owner login). Run DEPLOY-UNGALPRO-HR.bat once before the first use.
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
echo.
echo Short name: small letters and digits only, no spaces (example: bluechip2)
set /p SLUG=Short name: 
set /p ANAME=Agency name: 
set /p ONAME=Owner full name: 
set /p OMAIL=Owner email: 
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && bash deploy/new-agency.sh '%SLUG%' '%ANAME%' '%ONAME%' '%OMAIL%'"
if errorlevel 1 goto failed
echo.
echo Copy the password above and give it to the agency owner. They sign in at https://hr.ungalpro.com
pause
exit /b 0
:failed
echo FAILED - copy this window and paste it to Claude.
pause
exit /b 1
