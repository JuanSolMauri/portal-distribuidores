@echo off
rem SOLO LA PRIMERA VEZ: calcula como suma cada TIPO de movimiento comparando con TstockJoan.dbf (almacen 1).
set STOCKS=G:\Mi unidad\Danbel Group\Danbel\DADES\STOCKS.DBF
set REFERENCIA=G:\Mi unidad\Danbel Group\Danbel\DADES\TstockJoan.dbf
set SALIDA=G:\Mi unidad\Danbel Group\Olevi\DADES\TstockOlevi.dbf
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0GenerarStock.ps1" -Stocks "%STOCKS%" -Almacen 11 -Salida "%SALIDA%" -Referencia "%REFERENCIA%" -AlmacenReferencia 1
pause
