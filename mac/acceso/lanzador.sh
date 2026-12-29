#!/bin/zsh
# Acceso con doble clic: el programa que corre dentro de <NOMBRE>.app (mac/crear-acceso.sh lo copia ahí).
#   mac/acceso/lanzador.sh            abre la app; si ya está encendida, pregunta: Abrir, Apagar o Cancelar
#   mac/acceso/lanzador.sh --simular  solo enseña lo que haría
# No arranca la app por su cuenta: llama a mac/lanzar.sh. Si cambias este archivo, vuelve a ejecutar mac/crear-acceso.sh.
NOMBRE="Salvaje Central"
SLUG="salvaje-central"
set -u

SIMULAR=0
for opcion in "$@"; do
  case "$opcion" in
    --simular) SIMULAR=1 ;;
    *) echo "Opción desconocida: $opcion (usa --simular)"; exit 2 ;;
  esac
done

# Desde el Finder el PATH llega casi vacío y sin idioma: aquí están node, claude y ffmpeg.
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export LANG="${LANG:-es_ES.UTF-8}"

# Raíz del proyecto: cuatro niveles por encima dentro de la .app, tres desde mac/acceso/. MCLIPS_RAIZ manda.
YO="${0:A}"
case "$YO" in
  *.app/Contents/MacOS/*) RAIZ="${YO:h:h:h:h}" ;;
  *) RAIZ="${YO:h:h:h}" ;;
esac
export MCLIPS_RAIZ="${MCLIPS_RAIZ:-$RAIZ}"
RAIZ="$MCLIPS_RAIZ"
LANZAR="$RAIZ/mac/lanzar.sh"
REGISTRO="$HOME/Library/Logs/$SLUG.log"
ARCHIVO_PID="${TMPDIR:-/tmp}/$SLUG.pid"

avisar() {
  if (( SIMULAR )); then echo "    [simulación] enseñaría el aviso: $1"; return; fi
  osascript -e 'on run argv' -e 'activate' -e 'display alert (item 1 of argv) message (item 2 of argv)' -e 'end run' "$NOMBRE" "$1" >/dev/null 2>&1
}
notificar() {
  osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' "$NOMBRE" "$1" >/dev/null 2>&1
}
# ¿Responde algo en la dirección? (igual que mac/lanzar.sh)
responde() { [ "$(curl -s -o /dev/null -m 2 -w '%{http_code}' "$URL/" 2>/dev/null)" != "000" ]; }
# Cuándo nació un proceso: distingue el servidor de otro programa que haya heredado su número de PID.
nacimiento() { TZ=UTC LC_ALL=C ps -o lstart= -p "$1" 2>/dev/null; }
# ¿Sigue vivo el servidor que arrancó este lanzador? Deja su PID en SERVIDOR.
es_nuestro() {
  local nacio=""
  SERVIDOR=""
  [ -s "$ARCHIVO_PID" ] || return 1
  { read -r SERVIDOR; IFS= read -r nacio; } < "$ARCHIVO_PID"
  [[ "$SERVIDOR" == <-> && -n "$nacio" && "$(nacimiento "$SERVIDOR")" == "$nacio" ]]
}
arbol() { local h; echo "$1"; for h in $(pgrep -P "$1"); do arbol "$h"; done; }
# Apaga un proceso y todos sus hijos (npm → next start); a los 10 s, a la fuerza.
apagar() {
  local procesos=($(arbol "$1"))
  kill -TERM $procesos 2>/dev/null
  for _ in {1..10}; do ps -p "${(j:,:)procesos}" >/dev/null || break; sleep 1; done
  kill -KILL $procesos 2>/dev/null
  rm -f "$ARCHIVO_PID"
}

(( SIMULAR )) && { echo "$NOMBRE · acceso con doble clic (Mac)"; echo "SIMULACIÓN: no se arranca ni se enseña nada."; }
echo "  Raíz: $RAIZ"
# Pasa si se saca la .app de su carpeta, o si macOS la abre aislada por venir de una descarga.
[ -f "$LANZAR" ] || { avisar "No encuentro la app junto a este icono. Déjalo en su carpeta o rehazlo con mac/crear-acceso.sh."; exit 1; }

PUERTO="${MCLIPS_PUERTO:-$(head -n 1 "$RAIZ/mac/acceso/puerto" 2>/dev/null)}"
if [[ ! "$PUERTO" =~ '^[0-9]+$' ]] || (( PUERTO < 1024 || PUERTO > 65535 )); then
  avisar "El puerto no es válido (1024-65535): «$PUERTO». Revisa mac/acceso/puerto."; exit 1
fi
export MCLIPS_PUERTO="$PUERTO"
URL="http://127.0.0.1:$PUERTO"
echo "  Puerto: $PUERTO"
echo "  Registro: $REGISTRO"

if [ ! -d "$RAIZ/app/node_modules" ] || ! command -v node >/dev/null 2>&1; then
  INSTALADOR=("$RAIZ"/mac/Instalar\ *.command(N:t))
  avisar "Falta instalar la app. Abre antes «${INSTALADOR[1]:-instalar.sh}», en la carpeta mac."
  exit 1
fi

# También si el servidor es nuestro y no contesta (ocupado o colgado): así se puede apagar y no se arranca otro encima.
if responde || es_nuestro; then
  if (( SIMULAR )); then echo "    [simulación] ya está encendida: enseñaría el cuadro «Abrir», «Apagar» y «Cancelar»"; exit 0; fi
  BOTON="$(osascript -e 'on run argv' -e 'activate' \
    -e 'button returned of (display dialog (item 2 of argv) with title (item 1 of argv) buttons {"Cancelar", "Apagar", "Abrir"} default button "Abrir" cancel button "Cancelar")' \
    -e 'end run' "$NOMBRE" "$NOMBRE ya está encendida. «Apagar» corta lo que esté haciendo (por ejemplo, un vídeo a medias)." 2>/dev/null)"
  case "$BOTON" in
    Abrir) open "$URL" ;;
    Apagar)
      if es_nuestro; then apagar "$SERVIDOR"; notificar "Apagada."
      else avisar "Lo que responde en $URL no lo encendió este icono, así que no se apaga. Ciérralo desde donde lo abriste (por ejemplo, su ventana de Terminal)."; fi ;;
  esac
  exit 0
fi

# mac/lanzar.sh sabe si hay que compilar y si falta algo (p. ej. el disco de los datos): se le pregunta antes.
PREVISTO="$(/bin/zsh "$LANZAR" --simular 2>&1)" || { avisar "$PREVISTO"; exit 1; }
AVISO=""
case "$PREVISTO" in
  *"next build (primera vez"*) AVISO="Preparando $NOMBRE por primera vez: tarda unos minutos" ;;
  *"next build"*) AVISO="Preparando la versión nueva de $NOMBRE: tarda unos minutos" ;;
esac
if (( SIMULAR )); then
  [ -n "$AVISO" ] && echo "    [simulación] enseñaría la notificación: $AVISO"
  echo "    [simulación] está apagada: arrancaría mac/lanzar.sh, esperaría hasta 180 s y abriría $URL"
  exit 0
fi
[ -n "$AVISO" ] && notificar "$AVISO"

# setsid: el servidor queda en su propia sesión, para que siga encendido cuando este programa termine.
/usr/bin/perl -MPOSIX -e 'POSIX::setsid(); exec @ARGV' /bin/zsh "$LANZAR" </dev/null >"$REGISTRO" 2>&1 &
SERVIDOR=$!
{ echo "$SERVIDOR"; nacimiento "$SERVIDOR"; } > "$ARCHIVO_PID"

# Los 180 s cuentan desde que lanzar.sh deja paso a next start: compilar puede tardar más (tope: 30 min en total).
DESDE=$SECONDS
until responde; do
  if ! kill -0 "$SERVIDOR" 2>/dev/null; then
    rm -f "$ARCHIVO_PID"; avisar "No se pudo encender. Mira el registro: $REGISTRO"; exit 1
  fi
  [[ "$(ps -o command= -p "$SERVIDOR")" == *lanzar.sh* ]] && DESDE=$SECONDS
  if (( SECONDS - DESDE >= 180 || SECONDS >= 1800 )); then
    apagar "$SERVIDOR"; avisar "No respondió a tiempo y se ha apagado. Mira el registro: $REGISTRO"; exit 1
  fi
  sleep 1
done
# lanzar.sh abre el navegador él mismo, pero solo lo intenta durante 60 s.
(( SECONDS - DESDE > 60 )) && open "$URL"
exit 0
