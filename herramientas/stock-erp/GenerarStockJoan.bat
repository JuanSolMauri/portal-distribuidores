@echo off
rem Genera TstockJoan.dbf con el stock de TODOS los almacenes a partir de STOCKS.DBF de Danbel.
rem Lo leen el portal de Danbel y el de distribuidores (Olevi).
rem Ejecuta antes Calibrar.bat una vez. Guarda una copia del anterior como TstockJoan_anterior.dbf.
set STOCKS=E:\Mi unidad\Danbel Group\Danbel\DADES\STOCKS.DBF
set SALIDA=E:\Mi unidad\Danbel Group\Danbel\DADES\TstockJoan.dbf
if exist "%SALIDA%" copy /Y "%SALIDA%" "%SALIDA:.dbf=_anterior.dbf%" >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0GenerarStock.ps1" -Stocks "%STOCKS%" -Almacen 0 -Salida "%SALIDA%"
