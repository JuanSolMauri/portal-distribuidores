@echo off
rem Genera TstockJoan.dbf (stock del almacen 1) a partir de STOCKS.DBF de Danbel.
rem Ejecuta antes Calibrar.bat una vez: la calibracion usa el TstockJoan.dbf original.
rem Guarda una copia del anterior como TstockJoan_anterior.dbf.
set STOCKS=G:\Mi unidad\Danbel Group\Danbel\DADES\STOCKS.DBF
set SALIDA=G:\Mi unidad\Danbel Group\Danbel\DADES\TstockJoan.dbf
if exist "%SALIDA%" copy /Y "%SALIDA%" "%SALIDA:.dbf=_anterior.dbf%" >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0GenerarStock.ps1" -Stocks "%STOCKS%" -Almacen 1 -Salida "%SALIDA%"
