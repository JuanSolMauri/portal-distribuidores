@echo off
rem SOLO LA PRIMERA VEZ: calcula como suma cada TIPO de movimiento comparando con el TstockJoan.dbf actual (almacen 1).
rem No toca TstockJoan.dbf: deja una prueba en TstockJoan_prueba.dbf.
set STOCKS=E:\Mi unidad\Danbel Group\Danbel\DADES\STOCKS.DBF
set REFERENCIA=E:\Mi unidad\Danbel Group\Danbel\DADES\TstockJoan.dbf
set SALIDA=E:\Mi unidad\Danbel Group\Danbel\DADES\TstockJoan_prueba.dbf
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0GenerarStock.ps1" -Stocks "%STOCKS%" -Almacen 0 -Salida "%SALIDA%" -Referencia "%REFERENCIA%" -AlmacenReferencia 1
pause
