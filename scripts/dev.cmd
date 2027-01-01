@echo off
rem Lokale Entwicklungsumgebung (Windows, ohne Docker).
rem   scripts\dev.cmd       startet PostgreSQL und den Next.js-Dev-Server
rem   scripts\dev.cmd db    startet nur PostgreSQL
rem   scripts\dev.cmd stop  stoppt PostgreSQL
setlocal
set "PGBIN=%LOCALAPPDATA%\Programs\pgsql16\bin"
set "PGDATA=%LOCALAPPDATA%\EventDispo\pgdata"
set "PGLOG=%LOCALAPPDATA%\EventDispo\postgres.log"
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
cd /d "%~dp0.."

if /i "%~1"=="stop" (
  "%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -m fast stop
  exit /b
)

"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" status >nul 2>&1
if errorlevel 1 (
  echo Starte PostgreSQL ...
  rem Eigene versteckte Konsole, damit Strg+C im Dev-Server die Datenbank nicht beendet.
  powershell -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath $env:PGBIN\pg_ctl.exe -ArgumentList 'start','-D',('\"'+$env:PGDATA+'\"'),'-l',('\"'+$env:PGLOG+'\"')"
)
set /a TRIES=0
:wait
"%PGBIN%\pg_isready.exe" -h 127.0.0.1 -p 5432 -q && goto ready
set /a TRIES+=1
if %TRIES% geq 30 (
  echo PostgreSQL ist nicht erreichbar. Siehe "%PGLOG%"
  exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto wait
:ready
echo PostgreSQL laeuft auf 127.0.0.1:5432
if /i "%~1"=="db" exit /b 0

call npm run dev