@echo off
REM UngalPro HR - turn the Adzuna job feed ON (or OFF) on the server.
REM Get your app_id and app_key free at https://developer.adzuna.com (Register).
REM To turn the feed OFF: run this and leave both answers blank.
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
set AID=
set AKEY=
set /p AID=Adzuna app_id (blank = turn feed off): 
set /p AKEY=Adzuna app_key (blank = turn feed off): 
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && sed -i '/^ADZUNA_APP_ID=/d;/^ADZUNA_APP_KEY=/d' .env && if [ -n '%AID%' ] && [ -n '%AKEY%' ]; then printf 'ADZUNA_APP_ID=%%s\nADZUNA_APP_KEY=%%s\n' '%AID%' '%AKEY%' >> .env; echo FEED ON; else echo FEED OFF - stored Adzuna jobs are removed on the next careers page visit; fi && sudo systemctl restart bluechip"
if errorlevel 1 goto failed
echo.
echo DONE. Open https://jobs.ungalpro.com/careers/jobs - the "More jobs near you" section appears within a minute.
pause
exit /b 0
:failed
echo.
echo FAILED - copy this whole window and paste it to Claude.
pause
exit /b 1
