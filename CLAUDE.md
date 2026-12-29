# Maestria Clips · instrucciones del proyecto

## Vídeo: siempre HyperFrames
- Todo lo que sea vídeo (motores de `motores/`, render, subtítulos, gráficos animados, transiciones, B-roll, títulos)
  se hace con HyperFrames. Antes de tocarlo, invoca la skill `hyperframes` con la herramienta Skill; para piezas ya
  hechas (gráficos, rótulos, transiciones, textos animados), `hyperframes-registry`; para comprobar o renderizar,
  `hyperframes-cli`. Decisión del dueño (2026-12-14).
- Antes de dibujar un efecto a mano, busca en el catálogo (`npx hyperframes catalog --query "…" --json`). Las piezas
  que use la app se guardan dentro del repo: el render no abre red (regla 2).
- 3D (iconos, objetos, escenas): Blender. La app usa el motor `motores/objeto3d` (Blender sin ventana, objetos hechos
  por código, WebM con alfa) y prueba la conexión MCP en Ajustes → Conexiones (complemento «MCP for Blender», puerto
  9876). En Claude Code, `.mcp.json` del proyecto trae el servidor `blender` (`mac/blender-mcp.sh`, que arranca Blender
  sin ventana si hace falta y luego `uvx mcp-for-blender` 2.4.0, sin datos de uso): no hace falta tener Blender abierto. Lo que haga Blender entra en el vídeo dentro de HyperFrames.

## Forma de trabajar
- Actúa como programador senior. TDD, commits pequeños en `main`, en español.
- Suites: en `app/` `npx vitest run`, `npx tsc --noEmit`, `npx eslint .`; en `cli/` `npm test`; motores con
  `.venv/bin/python -m pytest -q -n 6 motores` (en paralelo con pytest-xdist, `motores/requirements-dev.txt`: ~5 min; un
  archivo suelto, `.venv/bin/python -m pytest -q motores/…`). Nunca vitest en la raíz.
- Las pruebas no renderizan: las de la marca `render` (HyperFrames o Blender de verdad) solo corren con `MCLIPS_CON_RENDER=1`.
- Archivos por nombre al hacer commit (nunca `git add -A`); nunca push, rebase, reset --hard ni stash.
- Nada que gaste créditos (ScrapeCreators, Higgsfield, HeyGen…) ni que publique sin el sí del dueño.
- B-roll: solo material con derechos: brutos y vídeos publicados de la propia persona, stock con licencia libre y
  capturas de páginas oficiales. Nunca vídeos de otros creadores.

## Dos marcas (Maestria ↔ Salvaje)
- Cada app tiene una gemela con la otra marca (`marca.json`). Un cambio de código en una se lleva a la otra con `node sincronizar-marca.mjs` (primero `--simular`), **salvo que el dueño diga que no**; entonces el commit lleva `[solo-esta-marca]` en el mensaje.
- El branding nunca viaja: es la lista `nunca` de `marca.json` (logo, iconos, `identidad.css`/`salvaje.css`, `marca.css`, el icono `.app`, el puerto). Si creas un archivo que es solo de marca, añádelo a esa lista en las dos carpetas.
- La herramienta no hace push. Si un commit choca, para y lo dice: se lleva a mano y se apunta en `.marca-sincronizada` de la gemela.
- La barra lateral con su animación no se toca en ninguna marca ni versión (bloque «5B.4 · Menú flotante» de `globals.css`); solo colores, logo y nombre.
