// Tarea 0 (oleada 2): en modo central la barra lateral pinta menuDe(rol); en modo local, la de la v1 (ENLACES_MENU).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CabeceraVista, cargarEstadoCabecera, type EstadoCabecera } from "@/componentes/Cabecera";
import { enlacesDe, menuDe } from "@/componentes/navegacion-v2";
import { ENLACES_MENU } from "@/componentes/navegacion";

afterEach(() => vi.unstubAllGlobals());

const hrefs = (html: string) => [...html.matchAll(/<a[^>]* href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
/** Solo los enlaces del menú (<nav>), en orden. */
const delMenu = (html: string) => hrefs(html.slice(html.indexOf("<nav"), html.indexOf("</nav>")));
const pintar = (estado: EstadoCabecera, ruta = "/") => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado }, createElement("p", null, "C"))));
};

describe("cargarEstadoCabecera en modo central", () => {
  it("lee el rol de GET /api/sesion", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const cuerpo =
          url === "/api/sesion" ? { modo: "central", hay_cuenta: true, sesion_abierta: true, persona: { id: "P", email: "m@x.test" }, rol: "clipper" } : { nombre: "John", errores: [] };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }),
    );
    const e = await cargarEstadoCabecera();
    expect(e.rol).toBe("clipper");
    expect(e.central).toBe(true);
  });

  it("un rol desconocido no se cuela", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ modo: "central", hay_cuenta: true, sesion_abierta: true, persona: null, rol: "jefe" }), { status: 200 })));
    expect((await cargarEstadoCabecera()).rol).toBeUndefined();
  });
});

describe("barra lateral por rol", () => {
  const base = { sesion: true, nombre: "John", email: "m@x.test", errores: 0 };

  it("con rol: exactamente los enlaces de menuDe(rol), sin los de la v1 que no tocan", () => {
    for (const rol of ["usuario", "clipper", "superadmin", "admin_clippers"] as const) {
      expect(delMenu(pintar({ ...base, rol }))).toEqual(enlacesDe(menuDe(rol)).map((e) => e.href));
    }
    const html = pintar({ ...base, rol: "clipper" });
    expect(html).toContain("Hoy");
    expect(html).toContain("Lo mío");
    expect(html).not.toContain('href="/clientes"');
  });

  it("sin rol (modo local): la barra de la v1", () => {
    expect(delMenu(pintar(base))).toEqual(ENLACES_MENU.map((e) => e.href));
  });

  it("el título de la pantalla sale del menú del rol (p. ej. /trials → «Trial Reels»)", () => {
    expect(pintar({ ...base, rol: "director" }, "/trials")).toContain("Trial Reels · John");
  });

  it("C3: /sistema se titula «Claude CLI y MCP» para cualquier rol, aunque su menú no lo tenga (admin)", () => {
    for (const rol of ["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"] as const) {
      const html = pintar({ ...base, rol }, "/sistema");
      expect(html).toContain("<title>Claude CLI y MCP · John</title>");
    }
  });

  it("C3: fuera del menú del rol no se marca ningún enlace como activo", () => {
    expect(pintar({ ...base, rol: "admin" }, "/sistema")).not.toContain('aria-current="page"');
  });

  it("D.7: una pantalla sin entrada propia se abre y marca la suya (Editar → Vídeos, Cuentas → Ajustes, Reels → Métricas)", () => {
    for (const [ruta, entrada] of [["/versiones", "/videos"], ["/cuentas", "/ajustes"], ["/reels", "/metricas"], ["/marca", "/ajustes"], ["/logs", "/ajustes"]]) {
      const html = pintar({ ...base, rol: "admin" }, ruta);
      expect(html, ruta).toContain("<p>C</p>");
      expect(html.match(/<a[^>]*aria-current="page"[^>]*>/g)?.join(), ruta).toContain(`href="${entrada}"`);
    }
  });

  it("§6.3: una pantalla fuera del menú del rol dice «Tu rol no tiene esta pantalla» con enlace a Inicio, sin montar la pantalla", () => {
    const html = pintar({ ...base, rol: "clipper" }, "/clientes");
    expect(html).toContain("Tu rol no tiene esta pantalla");
    expect(html).not.toContain("<p>C</p>");
    expect(html.slice(html.indexOf("</nav>"))).toContain('href="/"');
  });

  it("§6.3: dentro del menú la pantalla sale como siempre", () => {
    expect(pintar({ ...base, rol: "clipper" }, "/revision")).toContain("<p>C</p>");
    expect(pintar({ ...base, central: true }, "/clientes")).toContain("<p>C</p>"); // central aún sin rol: no se adivina
  });

  // L17 (auditoría 21-dic): abierta a mano, una pantalla del menú v2 no pide nada a la API antes de saber si el rol la tiene.
  it("L17: mientras no se sabe el rol, una pantalla de la tabla v2 no se monta; las de la v1, sí", () => {
    const sinEstado = (ruta: string) =>
      renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado: null }, createElement("p", null, "C"))));
    for (const r of ["/equipo", "/clientes", "/logs", "/formacion", "/pagos", "/clippers"]) expect(sinEstado(r), r).not.toContain("<p>C</p>");
    for (const r of ["/", "/publicar", "/videos", "/bienvenida"]) expect(sinEstado(r), r).toContain("<p>C</p>");
  });

  it("L17 + V3: en modo local, las pantallas de equipo no se montan: invitan a conectar el servidor y llevan a Ajustes", () => {
    for (const r of ["/clientes", "/clippers", "/equipo", "/formacion", "/pagos"]) {
      const html = pintar(base, r);
      expect(html, r).not.toContain("<p>C</p>");
      expect(html).toContain("Conecta tu servidor de equipo");
      expect(html.slice(html.indexOf("</nav>"))).toContain('href="/ajustes"');
    }
    for (const r of ["/logs", "/trials", "/fijados", "/versiones"]) expect(pintar(base, r), r).toContain("<p>C</p>");
  });
});
