@echo off
title Listado de Impresoras Instaladas
echo ---------------------------------------------------
echo     LISTADO DE IMPRESORAS EN ESTE EQUIPO
echo ---------------------------------------------------
echo.
powershell -Command "Get-Printer | Select-Object Name | format-table -HideTableHeaders"
echo.
echo ---------------------------------------------------
echo Copia el nombre exacto y pegalo en config.json
echo ---------------------------------------------------
pause
