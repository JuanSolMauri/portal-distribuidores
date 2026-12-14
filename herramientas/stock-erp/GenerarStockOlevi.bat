@echo off
rem Genera TstockOlevi.dbf (stock del almacen 11) a partir de STOCKS.DBF de Danbel.
rem Ajusta las dos rutas si en tu servidor son otras.
set STOCKS=G:\Mi unidad\Danbel Group\Danbel\DADES\STOCKS.DBF
set SALIDA=G:\Mi unidad\Danbel Group\Olevi\DADES\TstockOlevi.dbf
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0GenerarStock.ps1" -Stocks "%STOCKS%" -Almacen 11 -Salida "%SALIDA%"
