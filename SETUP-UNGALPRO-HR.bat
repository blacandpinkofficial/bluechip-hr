@echo off
REM UngalPro HR (formerly Blue Chip HR) - one-time setup on the UngalPro server. Fresh database.
REM 1) saves + pushes this code to GitHub  2) gives the server a read-only key  3) installs, builds, starts, asks for the owner login.
cd /d %~dp0
set K=%USERPROFILE%\.ssh\pulse-prod.pem
set SSHOPTS=-o ConnectTimeout=30 -o ServerAliveInterval=30 -o StrictHostKeyChecking=no -i "%K%"
set /p IP=<"%USERPROFILE%\Desktop\Ungalpro\deploy\server-ip.txt"
set H=ubuntu@%IP%
set OUT=%TEMP%\ungalpro_hr_key.txt
echo Saving the code to GitHub...
git add -A
git commit -m "UngalPro HR: rename from Blue Chip, setup for the UngalPro server"
git push origin HEAD
if errorlevel 1 goto failed
:key
echo Checking the server key for GitHub...
type deploy\hr-key.sh | ssh %SSHOPTS% %H% "tr -d '\r' | bash -s" > "%OUT%"
if errorlevel 1 goto failed
findstr /b /c:"OK" "%OUT%" >nul
if not errorlevel 1 goto clone
findstr /b /c:"ssh-ed25519 " "%OUT%" > "%~dp0deploy\hr-pubkey.txt"
findstr /b /c:"ssh-ed25519 " "%OUT%" >nul
if errorlevel 1 (
  echo The server did not send a key. What it said:
  type "%OUT%"
  goto failed
)
echo Key to add on GitHub - one line, starts with ssh-ed25519:
type "%~dp0deploy\hr-pubkey.txt"
clip < "%~dp0deploy\hr-pubkey.txt"
start "" https://github.com/blacandpinkofficial/bluechip-hr/settings/keys/new
echo.
echo GitHub is opening. Title: ungalpro-server   Key: press Ctrl+V   Leave write access UNTICKED   Click Add key.
echo Then come back here and press any key.
pause
goto key
:clone
echo Putting the code on the server...
type deploy\hr-clone.sh | ssh %SSHOPTS% %H% "tr -d '\r' | bash -s"
if errorlevel 1 goto failed
echo Installing and starting UngalPro HR (5-15 minutes). At the end it asks for the owner name and email.
ssh -t %SSHOPTS% %H% "bash /opt/bluechip/app/deploy/bootstrap.sh"
if errorlevel 1 goto failed
echo.
echo DONE - UngalPro HR runs on the server (port 3100). Tell Claude: done.
pause
exit /b 0
:failed
echo.
echo FAILED - copy this whole window and paste it to Claude.
pause
exit /b 1
