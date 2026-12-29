#!/bin/zsh
# Icono de doble clic de la app en Mac: la arranca (con mac/lanzar.sh) o, si ya está encendida, pregunta qué hacer.
#   <la .app de la raíz>               doble clic en el Finder; sin ventana de Terminal
#   mac/acceso/lanzador.sh --simular   solo enseña lo que haría
# mac/crear-acceso.sh lo copia dentro de la .app: si cambias este archivo, vuelve a ejecutarlo.
# MCLIPS_RAIZ y MCLIPS_PUERTO mandan sobre la carpeta y el puerto de mac/acceso/puerto.
set -u
NOMBRE="Salvaje Central"
SLUG="salvaje-central"

SIMULAR=0
for opcion in "$@"; do
  case "$opcion" in
    --simular) SIMULAR=1 ;;
    --ayuda|-h) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $opcion (usa --simular o --ayuda)"; exit 2 ;;
  esac
done

# El Finder no da ni el PATH ni el idioma de la Terminal: sin esto no se encuentran node ni ffmpeg.
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH:/usr/sbin"
export LANG="${LANG:-es_ES.UTF-8}"

# <raíz>/<NOMBRE>.app/Contents/MacOS/lanzador, o <raíz>/mac/acceso/lanzador.sh si se ejecuta el original.
AQUI="${0:A:h}"
if [[ "${AQUI:t}" == acceso ]]; then PROPIA="${AQUI:h:h}"; else PROPIA="${AQUI:h:h:h}"; fi
RAIZ="${MCLIPS_RAIZ:-$PROPIA}"
REGISTRO="$HOME/Library/Logs/$SLUG.log"
ARCHIVO_PID="${${TMPDIR:-/tmp}%/}/$SLUG.pid"

# Los textos van como argumentos (no dentro del guion) para que unas comillas en una ruta no lo rompan.
notificar() {
  osascript -e 'on run a' -e 'display notification (item 1 of a) with title (item 2 of a)' -e 'end run' "$1" "$NOMBRE" >/dev/null 2>&1
}
avisar_y_salir() {
  if (( SIMULAR )); then echo "    [simulación] enseñaría el aviso: $1"; exit 0; fi
  osascript -e 'on run a' -e 'activate' -e 'display alert (item 2 of a) message (item 1 of a) as critical' -e 'end run' "$1" "$NOMBRE" >/dev/null 2>&1
  exit 1
}
preguntar() {
  osascript -e 'on run a' -e 'activate' \
    -e 'button returned of (display dialog (item 1 of a) with title (item 2 of a) buttons {"Cancelar", "Apagar", "Abrir"} default button "Abrir" cancel button "Cancelar")' \
    -e 'end run' "$NOMBRE ya está en marcha." "$NOMBRE" 2>/dev/null
}

# Cualquier respuesta HTTP vale, como en mac/lanzar.sh.
responde() { [ "$(curl -s -o /dev/null -m 2 -w '%{http_code}' "$URL/" 2>/dev/null)" != "000" ]; }

pid_guardado() { local p=""; [ -f "$ARCHIVO_PID" ] && p="$(head -n 1 "$ARCHIVO_PID")"; [[ "$p" == <2-> ]] && echo "$p"; }

# ¿El que escucha en el puerto es el proceso que arrancó este lanzador, o un hijo suyo?
lo_arranque_yo() {
  local mio p
  mio="$(pid_guardado)" || return 1
  p="$(lsof -nP -tiTCP:$PUERTO -sTCP:LISTEN 2>/dev/null | head -n 1)"
  while [[ "$p" == <2-> ]]; do
    [ "$p" = "$mio" ] && return 0
    p="$(ps -o ppid= -p "$p" | tr -d ' ')"
  done
  return 1
}

arbol() { local h; for h in $(pgrep -P "$1"); do arbol "$h"; done; echo "$1"; }
apagar() {
  local procesos=($(arbol "$1"))
  kill $procesos 2>/dev/null
  for _ in {1..10}; do ps -p "${(j:,:)procesos}" >/dev/null || break; sleep 1; done
  ps -p "${(j:,:)procesos}" >/dev/null && kill -KILL $procesos 2>/dev/null
  rm -f "$ARCHIVO_PID"
}

if [ ! -f "$RAIZ/mac/lanzar.sh" ]; then
  avisar_y_salir "No encuentro la carpeta de la app. Este icono tiene que estar dentro de su carpeta: para tenerlo en otro sitio, arrástralo al Dock o crea un alias."
fi
PUERTO="${MCLIPS_PUERTO:-$(head -n 1 "$RAIZ/mac/acceso/puerto" 2>/dev/null)}"
if [[ ! "$PUERTO" =~ '^[0-9]+$' ]] || (( PUERTO < 1024 || PUERTO > 65535 )); then
  avisar_y_salir "El puerto no es válido (1024-65535): «$PUERTO». Está en mac/acceso/puerto."
fi
URL="http://127.0.0.1:$PUERTO"

if (( SIMULAR )); then
  echo "$NOMBRE · icono de doble clic (Mac)"
  echo "SIMULACIÓN: no se arranca ni se enseña nada."
  echo "  Raíz: $RAIZ"
  echo "  Puerto: $PUERTO"
  echo "  Registro: $REGISTRO"
fi

if [ ! -d "$RAIZ/app/node_modules" ] || ! command -v node >/dev/null 2>&1; then
  INSTALADORES=("$RAIZ"/mac/Instalar*.command(N:t))
  avisar_y_salir "Falta instalar la app. Abre antes «${INSTALADORES[1]:-instalar.sh}», en la carpeta mac, y luego vuelve a este icono."
fi

if responde; then
  if (( SIMULAR )); then echo "    [simulación] $URL ya responde: enseñaría el cuadro «Abrir», «Apagar» y «Cancelar»"; exit 0; fi
  case "$(preguntar)" in
    Abrir) open "$URL" ;;
    Apagar)
      if lo_arranque_yo; then
        apagar "$(pid_guardado)"
        notificar "Apagada."
      else
        avisar_y_salir "No la he apagado: no se arrancó con este icono. Si la abriste con el archivo «Abrir ….command», cierra su ventana de Terminal."
      fi ;;
  esac
  exit 0
fi

# mac/lanzar.sh ya sabe si hay que compilar: se le pregunta en vez de repetir aquí la comprobación.
export MCLIPS_RAIZ="$RAIZ" MCLIPS_PUERTO="$PUERTO"
PREPARAR=""
case "$(/bin/zsh "$RAIZ/mac/lanzar.sh" --simular 2>/dev/null)" in
  *"(primera vez"*) PREPARAR="Preparando $NOMBRE por primera vez: tarda unos minutos" ;;
  *"(recompilar"*) PREPARAR="Preparando la versión nueva de $NOMBRE: tarda unos minutos" ;;
esac

if (( SIMULAR )); then
  [ -n "$PREPARAR" ] && echo "    [simulación] enseñaría la notificación: $PREPARAR"
  echo "    [simulación] $URL no responde: arrancaría mac/lanzar.sh, esperaría hasta 180 s y abriría el navegador"
  exit 0
fi

if ANTERIOR="$(pid_guardado)" && [[ "$(ps -ww -o command= -p "$ANTERIOR")" == *(lanzar.sh|next)* ]]; then
  notificar "Ya se está preparando: se abrirá sola en el navegador."
  exit 0
fi
[ -n "$PREPARAR" ] && notificar "$PREPARAR"

# Con grupo de procesos propio (setpgrp), macOS no apaga el servidor cuando termina este lanzador.
mkdir -p "${REGISTRO:h}"
/usr/bin/perl -e 'setpgrp; exec @ARGV' /bin/zsh "$RAIZ/mac/lanzar.sh" </dev/null >"$REGISTRO" 2>&1 &!
SERVIDOR=$!
echo "$SERVIDOR" >"$ARCHIVO_PID"

INICIO=$SECONDS
until responde; do
  if ! kill -0 "$SERVIDOR" 2>/dev/null; then
    rm -f "$ARCHIVO_PID"
    avisar_y_salir "La app se ha parado al arrancar. El motivo está en el registro: $REGISTRO"
  fi
  # Compilar puede pasar de 180 s: el tiempo cuenta desde que lanzar.sh se convierte en «next start».
  [[ "$(ps -ww -o command= -p "$SERVIDOR")" == *mac/lanzar.sh* ]] && INICIO=$SECONDS
  if (( SECONDS - INICIO >= 180 )); then
    apagar "$SERVIDOR"
    avisar_y_salir "La app no ha respondido en 180 segundos y la he apagado. El motivo está en el registro: $REGISTRO"
  fi
  sleep 1
done
# mac/lanzar.sh abre el navegador si responde en unos 60 s; después deja de esperar y le toca a este lanzador.
(( SECONDS - INICIO > 60 )) && open "$URL"
exit 0
