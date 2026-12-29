#!/usr/bin/env node
// Lleva los cambios de esta app a su gemela de la otra marca (Maestria ↔ Salvaje) sin tocar el branding.
//   node sincronizar-marca.mjs              lleva a la gemela los commits nuevos de esta carpeta
//   node sincronizar-marca.mjs --simular    solo dice qué llevaría
//   node sincronizar-marca.mjs --instalar   a partir de ahora se lanza solo después de cada commit
//   node sincronizar-marca.mjs --quitar     deja de lanzarse solo
// Para que un commit NO viaje: escribe [solo-esta-marca] en su mensaje, o haz el commit con MARCA_NO_SINCRONIZAR=1.
// Qué es branding (nunca viaja) y dónde está la gemela: marca.json. Nunca hace push: eso lo decide una persona.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MARCA_NO = "[solo-esta-marca]";
const RASTRO = "Sincronizado-desde:";
const PUNTERO = ".marca-sincronizada";
const GANCHO = "# sincronizar-marca";

// Los commits que hace esta herramienta no vuelven a lanzarla (MARCA_NO_SINCRONIZAR): sin eso, dos gemelas con el aviso puesto se contestarían sin fin.
const git = (carpeta, ...args) => execFileSync("git", ["-C", carpeta, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, env: { ...process.env, MARCA_NO_SINCRONIZAR: "1" } }).trimEnd();
const intenta = (carpeta, args, entrada) => spawnSync("git", ["-C", carpeta, ...args], { encoding: "utf8", input: entrada, maxBuffer: 256 * 1024 * 1024 });
const di = (texto) => console.log(texto);

function leerConfig(carpeta) {
  const ruta = path.join(carpeta, "marca.json");
  if (!fs.existsSync(ruta)) throw new Error(`Falta ${ruta}`);
  const c = JSON.parse(fs.readFileSync(ruta, "utf8"));
  if (!c.marca || !c.gemela?.carpeta || !Array.isArray(c.nunca)) throw new Error(`marca.json incompleto en ${carpeta}`);
  return c;
}

/** Hasta qué commit de la otra marca está ya traído (lo guarda la carpeta de destino). */
function puntero(destino) {
  const ruta = path.join(destino, PUNTERO);
  return fs.existsSync(ruta) ? fs.readFileSync(ruta, "utf8").trim() : "";
}

/** El parche de un commit, con el rastro de dónde viene (así la gemela no lo devuelve: no hay ping-pong). */
function parcheDe(origen, commit, marca) {
  const parche = execFileSync("git", ["-C", origen, "format-patch", "-1", "--stdout", "--binary", "--full-index", commit], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const corte = parche.indexOf("\n---\n");
  return corte < 0 ? parche : `${parche.slice(0, corte)}\n\n${RASTRO} ${marca} ${commit}${parche.slice(corte)}`;
}

/** ¿Es branding? Los patrones de marca.json, como los de `git apply --exclude`: «*» vale por cualquier cosa, también «/». */
function esBranding(ruta, nunca) {
  return nunca.some((p) => new RegExp(`^${p.split("*").map((t) => t.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(ruta));
}

export function sincronizar({ origen = AQUI, simular = false, silencio = false } = {}) {
  const dice = silencio ? () => {} : di;
  const config = leerConfig(origen);
  const destino = path.resolve(origen, config.gemela.carpeta);
  if (!fs.existsSync(path.join(destino, ".git"))) {
    return { estado: "sin_gemela", mensaje: `No encuentro la gemela en ${destino}. Clónala ahí (${config.gemela.repo ?? "su repositorio"}) y vuelve a lanzarlo.` };
  }
  const cabeza = git(origen, "rev-parse", "HEAD");
  const desde = puntero(destino);
  if (!desde) return { estado: "sin_puntero", mensaje: `La gemela no tiene ${PUNTERO}: no sé desde qué commit llevar. Escribe ahí el commit de esta carpeta que ya tiene.` };
  const lista = git(origen, "rev-list", "--reverse", "--no-merges", `${desde}..${cabeza}`).split("\n").filter(Boolean);
  const viajan = [];
  const saltados = [];
  for (const c of lista) {
    const mensaje = git(origen, "log", "-1", "--format=%B", c);
    const titulo = mensaje.split("\n")[0];
    if (mensaje.includes(MARCA_NO)) saltados.push({ commit: c, titulo, motivo: MARCA_NO });
    else if (mensaje.includes(RASTRO)) saltados.push({ commit: c, titulo, motivo: "vino de la gemela" });
    else if (titulo.startsWith("chore(marca): sincronizado")) saltados.push({ commit: c, titulo, motivo: "apunte de sincronización" });
    else if (git(origen, "diff-tree", "--no-commit-id", "--name-only", "-r", c).split("\n").filter(Boolean).every((f) => esBranding(f, config.nunca))) saltados.push({ commit: c, titulo, motivo: "solo toca branding" });
    else viajan.push({ commit: c, titulo });
  }
  for (const s of saltados) dice(`  no viaja  ${s.commit.slice(0, 7)} ${s.titulo} (${s.motivo})`);
  for (const v of viajan) dice(`  ${simular ? "viajaría" : "viaja   "}  ${v.commit.slice(0, 7)} ${v.titulo}`);
  if (simular) return { estado: "simulado", viajan, saltados, destino };
  // Sin nada que llevar no se apunta nada: un apunte es un commit, y cada commit nuevo pediría otro apunte en la gemela.
  if (!viajan.length) return { estado: "al_dia", viajan, saltados, destino };

  if (git(destino, "status", "--porcelain")) return { estado: "gemela_sucia", mensaje: `La gemela (${destino}) tiene cambios sin commit. Guárdalos o descártalos y vuelve a lanzarlo. No se ha tocado nada.` };
  // La gemela necesita los objetos de esta carpeta para poder mezclar a tres bandas.
  git(destino, "fetch", "--quiet", "--no-tags", origen, cabeza);
  const excluir = config.nunca.flatMap((p) => ["--exclude", p]);
  const hechos = [];
  for (const v of viajan) {
    const r = intenta(destino, ["am", "--3way", "--empty=drop", "--keep-non-patch", ...excluir], parcheDe(origen, v.commit, config.marca));
    if (r.status !== 0) {
      const chocan = intenta(destino, ["diff", "--name-only", "--diff-filter=U"]).stdout.trim().split("\n").filter(Boolean);
      intenta(destino, ["am", "--abort"]);
      // Lo ya llevado se queda apuntado, para no repetirlo la próxima vez.
      if (hechos.length) apuntar(destino, hechos.at(-1).commit, config.marca);
      return {
        estado: "choque", hechos, choca: v, archivos: chocan, destino,
        mensaje: `El commit ${v.commit.slice(0, 7)} («${v.titulo}») no encaja solo en la gemela${chocan.length ? `: chocan ${chocan.join(", ")}` : ""}. La gemela se ha quedado como estaba antes de este commit. Llévalo a mano allí y después escribe ${v.commit} en su ${PUNTERO}.`,
      };
    }
    hechos.push(v);
  }
  apuntar(destino, cabeza, config.marca);
  rehacerIcono(origen, destino, hechos);
  return { estado: "hecho", hechos, saltados, destino };
}

/** El icono .app es branding y no viaja, pero lleva dentro una copia del lanzador: si el lanzador cambió, se rehace en la gemela. */
function rehacerIcono(origen, destino, hechos) {
  const tocados = new Set(hechos.flatMap((h) => git(origen, "diff-tree", "--no-commit-id", "--name-only", "-r", h.commit).split("\n")));
  if (!["mac/acceso/lanzador.sh", "mac/crear-acceso.sh"].some((f) => tocados.has(f))) return;
  if (process.platform !== "darwin" || !fs.existsSync(path.join(destino, "mac/crear-acceso.sh"))) {
    di("  Aviso: ha cambiado el lanzador. Rehaz el icono en la gemela desde un Mac: zsh mac/crear-acceso.sh");
    return;
  }
  spawnSync("/bin/zsh", ["mac/crear-acceso.sh"], { cwd: destino, encoding: "utf8" });
  git(destino, "add", "--", "*.app/*");
  if (git(destino, "status", "--porcelain")) git(destino, "commit", "--quiet", "-m", `chore: icono de doble clic rehecho tras sincronizar ${MARCA_NO}`);
}

function apuntar(destino, commit, marca) {
  if (puntero(destino) === commit) return;
  fs.writeFileSync(path.join(destino, PUNTERO), `${commit}\n`);
  git(destino, "add", PUNTERO);
  git(destino, "commit", "--quiet", "-m", `chore(marca): sincronizado con ${marca} hasta ${commit.slice(0, 7)}`);
}

function rutaGancho(carpeta) {
  return path.join(carpeta, git(carpeta, "rev-parse", "--git-path", "hooks/post-commit"));
}

export function instalar(carpeta = AQUI) {
  const ruta = rutaGancho(carpeta);
  const previo = fs.existsSync(ruta) ? fs.readFileSync(ruta, "utf8") : "#!/bin/sh\n";
  if (previo.includes(GANCHO)) return "ya estaba";
  // Nunca tumba el commit: si algo falla, lo dice y sigue.
  const linea = `${GANCHO}\n[ -n "$MARCA_NO_SINCRONIZAR" ] || node "$(git rev-parse --show-toplevel)/sincronizar-marca.mjs" --desde-gancho || true\n`;
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, `${previo.endsWith("\n") ? previo : `${previo}\n`}${linea}`, { mode: 0o755 });
  fs.chmodSync(ruta, 0o755);
  return "instalado";
}

export function quitar(carpeta = AQUI) {
  const ruta = rutaGancho(carpeta);
  if (!fs.existsSync(ruta)) return "no estaba";
  const lineas = fs.readFileSync(ruta, "utf8").split("\n");
  const i = lineas.indexOf(GANCHO);
  if (i < 0) return "no estaba";
  lineas.splice(i, 2);
  fs.writeFileSync(ruta, lineas.join("\n"));
  return "quitado";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const conocidas = ["--simular", "--instalar", "--quitar", "--desde-gancho", "--ayuda", "-h"];
  const rara = args.find((a) => !conocidas.includes(a));
  if (rara) { console.error(`Opción desconocida: ${rara} (usa --simular, --instalar, --quitar o --ayuda)`); process.exit(2); }
  if (args.includes("--ayuda") || args.includes("-h")) {
    di(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 9).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
    process.exit(0);
  }
  try {
    if (args.includes("--instalar")) { di(`Sincronización automática tras cada commit: ${instalar()}.`); process.exit(0); }
    if (args.includes("--quitar")) { di(`Sincronización automática: ${quitar()}.`); process.exit(0); }
    const config = leerConfig(AQUI);
    di(`Sincronizar marca · ${config.marca} → gemela (${config.gemela.carpeta})`);
    const r = sincronizar({ simular: args.includes("--simular") });
    if (r.estado === "hecho") di(`Hecho: ${r.hechos.length} commit(s) llevados a ${r.destino}. No se ha hecho push.`);
    else if (r.estado === "al_dia") di("La gemela ya está al día.");
    else if (r.estado === "simulado") di(`SIMULACIÓN: viajarían ${r.viajan.length} commit(s); no se ha tocado nada.`);
    else { console.error(r.mensaje); process.exit(args.includes("--desde-gancho") ? 0 : 1); }
  } catch (e) {
    console.error(`No se pudo sincronizar: ${e.message}`);
    process.exit(args.includes("--desde-gancho") ? 0 : 1);
  }
}
