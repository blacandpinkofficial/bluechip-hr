@echo off
REM One-off: create the test agency "test1" (owner Ram, chandreu@gmail.com). Made 14 Dec 2026 - safe to delete afterwards.
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
del new-agency-test1.result 2>nul
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && bash deploy/new-agency.sh 'test1' 'Test Agency' 'Ram' 'chandreu@gmail.com'"
if errorlevel 1 goto failed
echo OK> new-agency-test1.result
echo.
echo DONE - copy the password shown above. Sign in at https://hr.ungalpro.com with chandreu@gmail.com
pause
exit /b 0
:failed
echo FAILED> new-agency-test1.result
echo FAILED - copy this window and paste it to Claude.
pause
exit /b 1
