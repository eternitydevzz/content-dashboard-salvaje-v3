// N1 · regla 34: POST /api/conexiones/:servicio/probar de verdad (fuera de simulación). Con un ejecutor falso para
// Claude y Codex y un fetch falso para Zernio y ElevenLabs: nunca se llama a `claude` ni a internet.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as conexion from "@/app/api/conexiones/[servicio]/route";
import * as probar from "@/app/api/conexiones/[servicio]/probar/route";
import { fijarDependenciasPrueba } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import type Database from "better-sqlite3";

const SECRETO = "zr_prueba_ABCDEFGH12345678wxyz";

let db: Database.Database;
let cookie: string;
beforeEach(async () => {
  ({ db } = prepararApp());
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
  process.env.MCLIPS_SIMULAR = "0";
});
afterEach(() => {
  process.env.MCLIPS_SIMULAR = "1";
  fijarDependenciasPrueba(null);
});

const llamadasEjecutor: string[][] = [];
function ejecutor(caso: "conectado" | "sin_sesion" | "no_instalado"): Ejecutor {
  return async (programa, args) => {
    llamadasEjecutor.push([programa, ...args]);
    if (caso === "no_instalado") return { codigo: null, salida: "", fallo: "no_instalado" };
    if (args.includes("--version")) return { codigo: 0, salida: programa === "codex" ? "codex-cli 0.158.0" : "2.1.337 (Claude Code)" };
    if (programa === "codex") return caso === "conectado" ? { codigo: 0, salida: "Logged in using ChatGPT" } : { codigo: 1, salida: "Not logged in" };
    return caso === "conectado" ? { codigo: 0, salida: '{"loggedIn": true}' } : { codigo: 1, salida: '{"loggedIn": false}' };
  };
}

const probarServicio = (servicio: string) =>
  probar.POST(peticion("POST", `/api/conexiones/${servicio}/probar`, { cookie }), params({ servicio }));
const guardar = (servicio: string) =>
  conexion.PUT(peticion("PUT", `/api/conexiones/${servicio}`, { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio }));
const estado = (servicio: string) => (db.prepare("SELECT estado FROM conexion WHERE servicio = ?").get(servicio) as { estado: string } | undefined)?.estado;
const errores = () => db.prepare("SELECT sitio, texto FROM error_app").all() as { sitio: string; texto: string }[];
const actividad = () => db.prepare("SELECT tipo, resultado FROM actividad WHERE tipo = 'conexion.probar'").all() as { tipo: string; resultado: string }[];

describe("regla 34 · Claude y Codex", () => {
  it("Claude conectado → 200 y «probada», sin `claude -p`", async () => {
    llamadasEjecutor.length = 0;
    fijarDependenciasPrueba({ ejecutor: ejecutor("conectado") });
    const r = await probarServicio("claude");
    expect(r.status).toBe(200);
    expect((await r.json()).estado).toBe("probada");
    expect(estado("claude")).toBe("probada");
    expect(llamadasEjecutor.some((a) => a.includes("-p"))).toBe(false);
    expect(actividad()).toEqual([{ tipo: "conexion.probar", resultado: "ok" }]);
  });

  it("Claude sin sesión → 409 claude_no_conectado con la orden para conectarlo, «error» y a Logs → Errores", async () => {
    fijarDependenciasPrueba({ ejecutor: ejecutor("sin_sesion") });
    const r = await probarServicio("claude");
    expect(r.status).toBe(409);
    const { error } = await r.json();
    expect(error.codigo).toBe("claude_no_conectado");
    expect(error.mensaje).toContain("Abre Terminal y escribe: claude auth login");
    expect(estado("claude")).toBe("error");
    expect(errores().map((e) => e.sitio)).toEqual(["conexion.probar.claude"]);
    expect(actividad()).toEqual([{ tipo: "conexion.probar", resultado: "error 409" }]);
  });

  it("F7-59: en Windows la orden es para PowerShell", async () => {
    const real = process.platform;
    Object.defineProperty(process, "platform", { value: "win32", configurable: true });
    fijarDependenciasPrueba({ ejecutor: ejecutor("sin_sesion") });
    const r = await probarServicio("claude").finally(() => Object.defineProperty(process, "platform", { value: real, configurable: true }));
    expect((await r.json()).error.mensaje).toContain("Abre PowerShell y escribe: claude auth login");
  });

  it("Claude no instalado → 409 con que no está instalado y cómo conectarlo después", async () => {
    fijarDependenciasPrueba({ ejecutor: ejecutor("no_instalado") });
    const r = await probarServicio("claude");
    expect(r.status).toBe(409);
    const { error } = await r.json();
    expect(error.codigo).toBe("claude_no_conectado");
    expect(error.mensaje).toContain("no está instalado");
    expect(error.mensaje).toContain("claude auth login");
    expect(estado("claude")).toBe("error");
  });

  it("Codex conectado → 200; sin sesión → 409 codex_no_conectado con «codex login»", async () => {
    fijarDependenciasPrueba({ ejecutor: ejecutor("conectado") });
    expect((await probarServicio("codex")).status).toBe(200);
    expect(estado("codex")).toBe("probada");
    fijarDependenciasPrueba({ ejecutor: ejecutor("sin_sesion") });
    const r = await probarServicio("codex");
    expect(r.status).toBe(409);
    const { error } = await r.json();
    expect(error.codigo).toBe("codex_no_conectado");
    expect(error.mensaje).toContain("codex login");
    expect(estado("codex")).toBe("error");
    expect(errores().map((e) => e.sitio)).toEqual(["conexion.probar.codex"]);
  });
});

describe("regla 34 · Zernio y ElevenLabs", () => {
  it("Zernio 200 → «probada»: una sola lectura de GET /v2/posts con la clave, que no sale en la respuesta", async () => {
    const f = fetchFalso(() => ({ _origen: "prueba", status: 200, cuerpo: { data: [], pagination: { nextCursor: null, hasMore: false } } }));
    fijarDependenciasPrueba({ fetch: f.fetch });
    await guardar("zernio");
    const r = await probarServicio("zernio");
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).not.toContain(SECRETO);
    expect(JSON.parse(texto).estado).toBe("probada");
    expect(f.llamadas).toHaveLength(1);
    expect(f.llamadas[0].metodo).toBe("GET");
    expect(f.llamadas[0].url.pathname).toBe("/v2/posts");
    expect(f.llamadas[0].url.searchParams.has("page")).toBe(false); // en v2, `page` da 400
    expect(f.llamadas[0].cabeceras.authorization).toBe(`Bearer ${SECRETO}`);
  });

  it("Zernio 401 → 409 clave_invalida («Zernio no acepta esa clave»), «error» y a Errores sin la clave", async () => {
    fijarDependenciasPrueba({ fetch: fetchFalso(() => ({ _origen: "prueba", status: 401, cuerpo: { error: `bad key ${SECRETO}` } })).fetch });
    await guardar("zernio");
    const r = await probarServicio("zernio");
    expect(r.status).toBe(409);
    const texto = await r.text();
    expect(texto).not.toContain(SECRETO);
    const { error } = JSON.parse(texto);
    expect(error.codigo).toBe("clave_invalida");
    expect(error.mensaje).toContain("Zernio no acepta esa clave");
    expect(estado("zernio")).toBe("error");
    expect(errores().map((e) => e.sitio)).toEqual(["conexion.probar.zernio"]);
    expect(JSON.stringify(errores())).not.toContain(SECRETO);
  });

  it("Zernio 403 también es clave_invalida", async () => {
    fijarDependenciasPrueba({ fetch: fetchFalso(() => ({ _origen: "prueba", status: 403, cuerpo: {} })).fetch });
    await guardar("zernio");
    const r = await probarServicio("zernio");
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("clave_invalida");
  });

  it("Zernio sin red → 503 sin_conexion (regla 22), sin marcar la clave como mala", async () => {
    fijarDependenciasPrueba({
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });
    await guardar("zernio");
    const r = await probarServicio("zernio");
    expect(r.status).toBe(503);
    expect((await r.json()).error.codigo).toBe("sin_conexion");
    expect(estado("zernio")).toBe("configurada");
    expect(errores().map((e) => e.sitio)).toEqual(["conexion.probar.zernio"]);
  });

  it("Zernio 500 → 502 con el código del transporte y «error»", async () => {
    fijarDependenciasPrueba({ fetch: fetchFalso(() => ({ _origen: "prueba", status: 500, cuerpo: {} })).fetch });
    await guardar("zernio");
    const r = await probarServicio("zernio");
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("servicio_caido");
    expect(estado("zernio")).toBe("error");
  });

  it("ElevenLabs: 200 → «probada»; 401 → 409 clave_invalida", async () => {
    const ok = fetchFalso(() => ({ _origen: "prueba", status: 200, cuerpo: { tier: "free", character_count: 1, character_limit: 10 } }));
    fijarDependenciasPrueba({ fetch: ok.fetch });
    await guardar("elevenlabs");
    expect((await probarServicio("elevenlabs")).status).toBe(200);
    expect(estado("elevenlabs")).toBe("probada");
    expect(ok.llamadas[0].url.pathname).toBe("/v1/user/subscription");
    fijarDependenciasPrueba({ fetch: fetchFalso(() => ({ _origen: "prueba", status: 401, cuerpo: {} })).fetch });
    const r = await probarServicio("elevenlabs");
    expect(r.status).toBe(409);
    const { error } = await r.json();
    expect(error.codigo).toBe("clave_invalida");
    expect(error.mensaje).toContain("ElevenLabs no acepta esa clave");
    expect(estado("elevenlabs")).toBe("error");
  });
});

describe("F5-1 y F5-2 · ScrapeCreators y HeyGen", () => {
  it.each([["scrapecreators", "/v1/account/credit-balance"], ["heygen", "/v3/users/me"]])("%s se prueba con su llamada gratuita y la clave se puede quitar", async (s, ruta) => {
    const f = fetchFalso(() => ({ _origen: "prueba", status: 200, cuerpo: {} }));
    fijarDependenciasPrueba({ fetch: f.fetch });
    await guardar(s);
    expect((await probarServicio(s)).status).toBe(200);
    expect(estado(s)).toBe("probada");
    expect(f.llamadas).toHaveLength(1);
    expect(String(f.llamadas[0].url)).toContain(ruta);
    expect(db.prepare("SELECT count(*) n FROM credito_gasto").get()).toEqual({ n: 0 });
    const r = await conexion.DELETE(peticion("DELETE", `/api/conexiones/${s}`, { cookie }), params({ servicio: s }));
    expect(await r.json()).toMatchObject({ estado: "sin_configurar", configurada: false, ultimos4: null });
    expect(db.prepare("SELECT secreto_cifrado FROM conexion WHERE servicio = ?").get(s)).toEqual({ secreto_cifrado: null });
  });

  it("una clave mala da 409 y queda en «error»", async () => {
    fijarDependenciasPrueba({ fetch: fetchFalso(() => ({ _origen: "prueba", status: 401, cuerpo: {} })).fetch });
    await guardar("heygen");
    expect((await probarServicio("heygen")).status).toBe(409);
    expect(estado("heygen")).toBe("error");
  });

  it("en simulación todo sigue «probada» sin tocar el ejecutor", async () => {
    process.env.MCLIPS_SIMULAR = "1";
    llamadasEjecutor.length = 0;
    fijarDependenciasPrueba({ ejecutor: ejecutor("sin_sesion") });
    const r = await probarServicio("claude");
    expect(r.status).toBe(200);
    expect(estado("claude")).toBe("probada");
    expect(llamadasEjecutor).toHaveLength(0);
  });
});
