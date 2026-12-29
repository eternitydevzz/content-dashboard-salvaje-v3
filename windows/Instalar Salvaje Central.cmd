@echo off
rem Salvaje Central - instalar (doble clic en el Explorador de archivos).
rem Sin probar en un PC real (decision del duenio).
rem Lanza instalar.ps1, que esta en esta misma carpeta, y deja la ventana abierta para leer el resultado.
rem Acepta las mismas opciones que instalar.ps1 (-Simular, -Comprobar, -SinPreguntas).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" %*
set ESTADO=%ERRORLEVEL%
echo.
if "%ESTADO%"=="0" (
  echo Para abrir la app: doble clic en "Abrir Salvaje Central.cmd" ^(en esta misma carpeta^).
) else (
  echo La instalacion no ha terminado del todo ^(mira los mensajes de arriba^). Puedes volver a abrir este archivo cuando quieras.
)
pause
exit /b %ESTADO%
