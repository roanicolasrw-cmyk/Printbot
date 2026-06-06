@echo off
title PrintBot Agente de Impresion
cd /d C:\Printbot
echo ---------------------------------------------------
echo     🚀 INICIANDO AGENTE DE IMPRESION PRINTBOT
echo ---------------------------------------------------
echo.
:: Verificar si node esta instalado
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js no esta instalado.
    echo Por favor instalo desde https://nodejs.org/
    pause
    exit
)

:: Ejecutar el agente
node agente-impresora.js
pause
