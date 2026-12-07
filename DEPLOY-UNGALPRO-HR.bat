@echo off
REM UngalPro HR - send the latest code to the server (same as the UngalPro deploy, for the HR app).
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o ServerAliveInterval=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
git add -A
git commit -m "UngalPro HR deploy %date% %time%"
git push origin HEAD
if errorlevel 1 goto failed
ssh %SSHOPTS% %H% "cd /opt/bluechip/app && git pull --ff-only && bash deploy/bluechip-deploy.sh && node -e \"const {PrismaClient}=require('@prisma/client');new PrismaClient().setting.updateMany({where:{companyName:{startsWith:'Blue Chip'}},data:{companyName:'UngalPro HR'}}).then(r=>console.log('company name rows fixed:',r.count)).catch(e=>console.log('skip:',e.message))\""
if errorlevel 1 goto failed
echo.
echo DONE - UngalPro HR is updated. Tell Claude: done.
pause
exit /b 0
:failed
echo.
echo FAILED - copy this whole window and paste it to Claude.
pause
exit /b 1
