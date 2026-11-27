@echo off
REM Rapport de Visite — lokalen Server im Heimnetz starten
REM Auf dem iPhone dann: http://<PC-IP>:8000 in Safari oeffnen
cd /d %~dp0
echo.
echo  Rapport de Visite wird gestartet ...
echo.
echo  PC-IP-Adresse(n):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do echo    http://%%a:8000
echo.
echo  Zum Beenden: dieses Fenster schliessen oder Strg+C
echo.
python -m http.server 8000
pause
