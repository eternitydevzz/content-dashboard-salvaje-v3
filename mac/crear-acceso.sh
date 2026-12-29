#!/bin/zsh
# Crea (o rehace) el icono de doble clic: <NOMBRE>.app, en la raíz del proyecto.
#   mac/crear-acceso.sh                      crea la .app en la raíz
#   mac/crear-acceso.sh --destino <carpeta>  la crea en otra carpeta que ya exista (lo usan las pruebas)
#   mac/crear-acceso.sh --simular            solo enseña lo que haría
# La .app no lleva rutas escritas dentro: funciona aunque se mueva o se clone la carpeta entera.
NOMBRE="Salvaje Central"
IDENTIFICADOR="llc.eternity.salvaje.central"
set -eu

RAIZ="${MCLIPS_RAIZ:-${0:A:h:h}}"
DESTINO="$RAIZ"
SIMULAR=0
while (( $# )); do
  case "$1" in
    --simular) SIMULAR=1 ;;
    --destino) (( $# >= 2 )) || { echo "Falta la carpeta detrás de --destino."; exit 2; }; DESTINO="$2"; shift ;;
    --ayuda|-h) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $1 (usa --simular, --destino o --ayuda)"; exit 2 ;;
  esac
  shift
done

ICONO="$RAIZ/app/src/app/icon.png"
LANZADOR="$RAIZ/mac/acceso/lanzador.sh"
[ -d "$DESTINO" ] || { echo "No existe la carpeta $DESTINO."; exit 1; }
for f in "$ICONO" "$LANZADOR"; do [ -f "$f" ] || { echo "Falta $f."; exit 1; }; done
APP="${DESTINO:A}/$NOMBRE.app"

if (( SIMULAR )); then
  echo "SIMULACIÓN: no se crea nada."
  [ -e "$APP" ] && echo "    [simulación] haría: rehacer $APP" || echo "    [simulación] haría: crear $APP"
  exit 0
fi

# Se monta aparte y se cambia al final: si algo falla, el icono de antes sigue ahí.
TEMPORAL="$(mktemp -d "${TMPDIR:-/tmp}/crear-acceso.XXXXXX")"
trap 'rm -rf "$TEMPORAL"' EXIT
NUEVA="$TEMPORAL/$NOMBRE.app"
JUEGO="$TEMPORAL/app.iconset"
mkdir -p "$NUEVA/Contents/MacOS" "$NUEVA/Contents/Resources" "$JUEGO"

ANCHO="$(sips -g pixelWidth "$ICONO" | awk '/pixelWidth/ {print $2}')"
for t in 16 32 128 256 512; do
  sips -z $t $t "$ICONO" --out "$JUEGO/icon_${t}x${t}.png" >/dev/null
  if (( t * 2 <= ANCHO )); then sips -z $((t * 2)) $((t * 2)) "$ICONO" --out "$JUEGO/icon_${t}x${t}@2x.png" >/dev/null; fi
done
iconutil -c icns "$JUEGO" -o "$NUEVA/Contents/Resources/app.icns"

cat > "$NUEVA/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$NOMBRE</string>
  <key>CFBundleDisplayName</key><string>$NOMBRE</string>
  <key>CFBundleIdentifier</key><string>$IDENTIFICADOR</string>
  <key>CFBundleExecutable</key><string>lanzador</string>
  <key>CFBundleIconFile</key><string>app</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
  <key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>
</dict>
</plist>
EOF
cp "$LANZADOR" "$NUEVA/Contents/MacOS/lanzador"
chmod 755 "$NUEVA/Contents/MacOS/lanzador"

rm -rf "$APP"
mv "$NUEVA" "$APP"
echo "Listo: $APP"
