@echo off
cd /d "%~dp0"
title Automatika Tretin - aktualizace
echo Stahuji nejnovejsi verzi z grafika.birkisdesign.cz ...
for %%f in (autotretiny.mjs vysledky.mjs package.json config.example.json NAVOD.md) do (
  curl -fsSL -o "%%f.novy" "https://grafika.birkisdesign.cz/tools/autotretiny/%%f?t=%RANDOM%%RANDOM%" && (move /y "%%f.novy" "%%f" >nul & echo   %%f) || (echo   %%f se NEPODARILO stahnout & del "%%f.novy" 2>nul)
)
if not exist start.bat curl -fsSL -o start.bat "https://grafika.birkisdesign.cz/tools/autotretiny/start.bat"
echo Instaluji, co skript potrebuje (npm install) ...
call npm install --no-fund --no-audit --loglevel=error
echo.
echo Hotovo. config.json a prihlaseni v Edge zustaly, jak byly.
echo Pokud bezi start.bat, zavri jeho okno a spust start.bat znovu.
pause
