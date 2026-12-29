#!/bin/zsh
# Crea el icono de doble clic de la app (una .app con su logo) en la raíz de esta carpeta. Si ya existe, lo rehace.
#   mac/crear-acceso.sh                      lo crea en la raíz del proyecto
#   mac/crear-acceso.sh --destino <carpeta>  lo crea en otra carpeta (lo usan las pruebas)
#   mac/crear-acceso.sh --simular            solo enseña lo que haría
set -eu
NOMBRE="Salvaje Central"
IDENTIFICADOR="llc.eternity.salvaje.central"

RAIZ="${0:A:h:h}"
DESTINO="$RAIZ"
SIMULAR=0
while (( $# )); do
  case "$1" in
    --simular) SIMULAR=1 ;;
    --destino) (( $# > 1 )) || { echo "Falta la carpeta de --destino"; exit 2; }; DESTINO="$2"; shift ;;
    --ayuda|-h) sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $1 (usa --simular, --destino o --ayuda)"; exit 2 ;;
  esac
  shift
done

ICONO="$RAIZ/app/src/app/icon.png"
LANZADOR="$RAIZ/mac/acceso/lanzador.sh"
FINAL="$DESTINO/$NOMBRE.app"
[ -d "$DESTINO" ] || { echo "No existe la carpeta de destino: $DESTINO"; exit 1; }
for f in "$ICONO" "$LANZADOR"; do [ -f "$f" ] || { echo "No encuentro $f"; exit 1; }; done

if (( SIMULAR )); then
  echo "SIMULACIÓN: no se crea nada."
  if [ -e "$FINAL" ]; then echo "    [simulación] reharía: $FINAL"; else echo "    [simulación] crearía: $FINAL"; fi
  echo "    [simulación] icono: $ICONO"
  echo "    [simulación] programa: $LANZADOR"
  exit 0
fi

# Se monta aparte y se cambia al final: si algo falla a medias, el icono que ya había sigue entero.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
NUEVA="$TMP/$NOMBRE.app"
JUEGO="$TMP/app.iconset"
mkdir -p "$NUEVA/Contents/MacOS" "$NUEVA/Contents/Resources" "$JUEGO"

LADO="$(sips -g pixelWidth "$ICONO" | awk '/pixelWidth/ {print $2}')"
for t in 16 32 128 256 512; do
  sips -z $t $t "$ICONO" --out "$JUEGO/icon_${t}x${t}.png" >/dev/null
  # Los @2x solo si el original da para ello.
  if (( t * 2 <= LADO )); then sips -z $((t * 2)) $((t * 2)) "$ICONO" --out "$JUEGO/icon_${t}x${t}@2x.png" >/dev/null; fi
done
iconutil -c icns "$JUEGO" -o "$NUEVA/Contents/Resources/app.icns"

# LSArchitecturePriority: con un script como programa, un Mac con chip de Apple podría abrirlo con Rosetta (Intel).
cat >"$NUEVA/Contents/Info.plist" <<EOF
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

rm -rf "$FINAL"
mv "$NUEVA" "$FINAL"
echo "Listo: $FINAL"
echo "Ábrelo con doble clic. Si lo quieres en el Dock, arrástralo allí."
