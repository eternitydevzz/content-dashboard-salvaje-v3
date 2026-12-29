# Crea (o rehace) el acceso directo <NOMBRE>.lnk en la raíz del proyecto (equivale a mac/crear-acceso.sh).
# Sin probar en un PC real (decisión del dueño).
#   windows\crear-acceso.ps1           crea el acceso directo
#   windows\crear-acceso.ps1 -Simular  solo enseña lo que haría
# Abre windows\lanzar.ps1 sin ventana, con el puerto de mac\acceso\puerto. Un .lnk guarda rutas completas: si mueves
# la carpeta, vuelve a ejecutar este script. Nunca pide ni guarda claves, contraseñas ni tokens.
[CmdletBinding()]
param([switch]$Simular)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'comun.ps1')
$NOMBRE = 'Salvaje Central'

$Acceso = Join-Path $Script:Raiz "$NOMBRE.lnk"
$Lanzar = Join-Path $PSScriptRoot 'lanzar.ps1'
$ArchivoPuerto = Join-Path $Script:Raiz 'mac\acceso\puerto'
$Icono = Join-Path $Script:Raiz 'app\src\app\favicon.ico'
foreach ($f in @($Lanzar, $ArchivoPuerto, $Icono)) {
  if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { Write-Host "Falta $f."; exit 1 }
}

# El puerto se lee al abrir, no ahora. En una ruta entre comillas simples, el apóstrofo se escribe doble.
$orden = '$env:MCLIPS_PUERTO = (Get-Content -LiteralPath ''{0}'' -TotalCount 1).Trim(); & ''{1}''' -f $ArchivoPuerto.Replace("'", "''"), $Lanzar.Replace("'", "''")
$argumentos = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "{0}"' -f $orden

if ($Simular) {
  Write-Host 'SIMULACIÓN: no se crea nada.'
  Write-Host "    [simulación] haría: crear $Acceso"
  Write-Host "    [simulación] abriría: powershell.exe $argumentos"
  exit 0
}

$enlace = (New-Object -ComObject WScript.Shell).CreateShortcut($Acceso)
$enlace.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$enlace.Arguments = $argumentos
$enlace.WorkingDirectory = $Script:Raiz
$enlace.IconLocation = "$Icono,0"
$enlace.WindowStyle = 7
$enlace.Save()
Write-Host "Listo: $Acceso"
