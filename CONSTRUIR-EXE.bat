@echo off
title Generador de Ejecutable PrintBot
echo ---------------------------------------------------
echo     🛠️  GENERANDO ASISTENTE-PRINTBOT.EXE
echo ---------------------------------------------------
echo.
:: Instalar la herramienta pkg si no existe
call npm install -g pkg

:: Generar el exe
echo Generando ejecutable para Windows...
call pkg configurador.js --targets node18-win-x64 --output ASISTENTE-PRINTBOT.exe

echo.
echo ---------------------------------------------------
echo ✅ EXITO: Se ha creado el archivo ASISTENTE-PRINTBOT.exe
echo ---------------------------------------------------
pause
