# Maestria Clips · acceso directo en Windows 10/11: crea en la raíz el icono de doble clic de la app.
# Sin probar en un PC real (decisión del dueño).
#   windows\crear-acceso.ps1           crea (o rehace) el acceso directo .lnk en la raíz del proyecto
#   windows\crear-acceso.ps1 -Simular  solo enseña lo que haría
# Equivale a mac/crear-acceso.sh. El acceso directo lanza windows\lanzar.ps1 con la ventana oculta y con el puerto de
# mac\acceso\puerto. Lleva dentro la ruta de esta carpeta: si la mueves, vuelve a ejecutar este script.
[CmdletBinding()]
param([switch]$Simular)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$NOMBRE = 'Salvaje Central'
. (Join-Path $PSScriptRoot 'comun.ps1')

$enlace = Join-Path $Script:Raiz "$NOMBRE.lnk"
$lanzar = Join-Path $PSScriptRoot 'lanzar.ps1'
$puerto = Join-Path $Script:Raiz 'mac\acceso\puerto'
$icono = Join-Path $Script:Raiz 'app\src\app\favicon.ico'
foreach ($f in @($lanzar, $puerto, $icono)) {
  if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { Write-Host "No encuentro $f"; exit 1 }
}

# El puerto se lee al abrir (no se copia aquí). Una comilla simple en la ruta se escribe doble.
$orden = "`$env:MCLIPS_PUERTO = (Get-Content -LiteralPath '$($puerto.Replace("'", "''"))' -TotalCount 1).Trim(); & '$($lanzar.Replace("'", "''"))'"
$programa = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$argumentos = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command `"$orden`""

if ($Simular) {
  Write-Host 'SIMULACIÓN: no se crea nada.'
  Write-Host "    [simulación] crearía: $enlace"
  Write-Host "    [simulación] lanzaría: $programa $argumentos"
  Write-Host "    [simulación] icono: $icono"
  exit 0
}

$acceso = (New-Object -ComObject WScript.Shell).CreateShortcut($enlace)
$acceso.TargetPath = $programa
$acceso.Arguments = $argumentos
$acceso.WorkingDirectory = $Script:Raiz
$acceso.IconLocation = "$icono,0"
$acceso.WindowStyle = 7
$acceso.Save()
Write-Host "Listo: $enlace"
