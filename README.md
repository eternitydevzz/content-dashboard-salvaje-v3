# Salvaje Central

App para Mac que convierte tus vídeos en reels, carruseles y publicaciones. Funciona entera en tu equipo: tus vídeos,
tus datos y tus claves no salen de él.

En las guías y en la carpeta, los archivos de instalación todavía llevan su nombre anterior, «Salvaje Central».

## Instalar y usar

Sigue [docs/INSTALAR.md](docs/INSTALAR.md). No hace falta saber programar: casi todo se hace con doble clic.

## Abrir con doble clic

Una vez instalada, abre **Salvaje Central**, el icono con el logo que está en esta misma carpeta. Arranca la app sin ventana
de Terminal y la abre en el navegador; la primera vez tarda unos minutos. Puedes arrastrarlo al Dock, pero no lo saques
de la carpeta.

Si la app ya está en marcha, el icono pregunta qué hacer:

- **Abrir**: la abre en el navegador.
- **Apagar**: la apaga, con lo que esté haciendo en ese momento. Solo si se arrancó con este icono.
- **Cancelar**: no hace nada.

Si algo falla, el motivo está en `~/Library/Logs/salvaje-central.log`. Para rehacer el icono: `mac/crear-acceso.sh`.

En Windows, `windows/crear-acceso.ps1` crea el acceso directo en esta carpeta (sin probar en un PC real). Ahí el icono
solo abre la app: para apagarla, cierra «Node.js» en el Administrador de tareas.

**Para usar la app no necesitas nada de lo que viene a continuación.** Las pruebas solo hacen falta si vas a cambiar
el código.

## Pasar las pruebas

Las pruebas de los motores (Python) usan pytest, que no viene con la instalación normal. Se instala una vez, desde la
carpeta del proyecto:

```bash
.venv/bin/python -m pip install -r motores/requirements-dev.txt
```

Y se lanzan así (unos 5 minutos, en paralelo):

```bash
.venv/bin/python -m pytest -q -n 6 motores
```

Un archivo suelto:

```bash
.venv/bin/python -m pytest -q motores/versiones/pruebas/test_marca.py
```

Las pruebas **no renderizan vídeo**: las que lanzan HyperFrames o Blender de verdad se saltan. Para pasarlas también,
a propósito, pon `MCLIPS_CON_RENDER=1` delante del comando.

El resto de pruebas:

| Dónde | Comando |
|---|---|
| `app/` | `npx vitest run`, `npx tsc --noEmit` y `npx eslint .` |
| `cli/` | `npm test` |

No lances `vitest` desde la raíz del proyecto.

## Dos marcas: Maestria y Salvaje

Esta app tiene una gemela con la otra marca (Maestria), en `marca.json` está dónde. El código es el mismo; solo cambia el branding (logo, colores, nombre, iconos).

- **Llevar tus cambios a la gemela:** `node sincronizar-marca.mjs`. Lleva los commits nuevos de esta carpeta sin tocar el branding de la otra. Antes, para ver qué llevaría: `node sincronizar-marca.mjs --simular`.
- **Que lo haga solo tras cada commit:** `node sincronizar-marca.mjs --instalar` (una vez por equipo). Para dejarlo: `--quitar`.
- **Un cambio que NO debe viajar:** escribe `[solo-esta-marca]` en el mensaje del commit, o haz el commit con `MARCA_NO_SINCRONIZAR=1`.
- **Qué es branding** (nunca viaja): la lista `nunca` de `marca.json`.
- **Si un cambio choca** con algo distinto en la gemela, la herramienta para, deja la gemela como estaba y dice qué archivo choca: ese cambio se lleva a mano.
- Nunca hace `push`: la gemela queda con los commits en local, para revisarlos y subirlos.
- Necesita las dos carpetas en el mismo equipo, una junto a la otra, como dice `marca.json`.
