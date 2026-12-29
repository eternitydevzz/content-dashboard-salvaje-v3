import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ENLACES_MENU, FUERA_DEL_MENU, GRUPOS_NAVEGACION, NAVEGACION, SUELTOS, enlaceActivo, entradaDelMenu, rutaDe, tituloDocumento } from "@/componentes/navegacion";
import { TEXTOS, traducir } from "@/i18n/textos";

const APP = path.resolve(__dirname, "../../src/app");

describe("navegación principal", () => {
  it("cada enlace tiene su página, su icono y su texto en los dos idiomas", () => {
    expect(NAVEGACION.length).toBeGreaterThanOrEqual(7);
    for (const n of NAVEGACION) {
      expect(fs.existsSync(path.join(APP, rutaDe(n.href), "page.tsx")), `falta la página de ${n.href}`).toBe(true);
      expect(n.icono, `${n.href} sin icono`).toBeTruthy();
      expect(TEXTOS.es[n.clave], `es.${n.clave}`).toBeTruthy();
      expect(TEXTOS.en[n.clave], `en.${n.clave}`).toBeTruthy();
    }
  });

  it("tiene la pantalla Cuentas (A1)", () => {
    expect(NAVEGACION.map((n) => n.href)).toContain("/cuentas");
  });

  it("tiene la pantalla Estilos (A3)", () => {
    expect(NAVEGACION.map((n) => n.href)).toContain("/estilos");
  });

  it("tiene las pantallas de configuración: Mi marca, Ajustes y Sistema (A4, A5, A7)", () => {
    expect(NAVEGACION.map((n) => n.href)).toEqual(expect.arrayContaining(["/marca", "/ajustes", "/sistema"]));
  });

  it("no repite enlaces", () => {
    const hrefs = NAVEGACION.map((n) => n.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("D.7: el menú en el orden que decidió Cristian (Métricas debajo de Calendario) y Ajustes al final", () => {
    expect(SUELTOS.map((e) => e.href)).toEqual(["/", "/calendario", "/metricas"]);
    expect(GRUPOS_NAVEGACION.map((g) => [g.id, ...g.enlaces.map((e) => e.href)])).toEqual([
      ["ideas", "/competencia", "/guiones"],
      ["crear", "/videos", "/estilos", "/carruseles", "/fijados", "/jugo"],
      ["publicar", "/publicar", "/trials"],
      ["equipo", "/clientes", "/equipo", "/clippers", "/pagos", "/formacion"], // V3 · menú único
    ]);
    expect(ENLACES_MENU.map((e) => TEXTOS.es[e.clave])).toEqual(["Inicio", "Calendario", "Métricas", "Competencia", "Guiones", "Vídeos", "Estilos", "Carruseles", "Fijados", "Jugo", "Publicar", "Trial Reels", "Clientes", "Personas", "Clippers", "Pagos", "Formación", "Ajustes"]);
    for (const g of GRUPOS_NAVEGACION) {
      expect(TEXTOS.es[g.clave], `es.${g.clave}`).toBeTruthy();
      expect(TEXTOS.en[g.clave], `en.${g.clave}`).toBeTruthy();
    }
  });

  it("D.7: lo que sale del menú sigue en NAVEGACION (buscador y títulos) y marca una entrada que sí está en el menú", () => {
    expect(FUERA_DEL_MENU.map((e) => e.href)).toEqual(["/versiones", "/reels", "/cuentas", "/marca", "/sistema", "/logs", "/logs?pestana=errores"]);
    expect(NAVEGACION).toEqual([...ENLACES_MENU, ...FUERA_DEL_MENU]);
    const menu = ENLACES_MENU.map((e) => e.href);
    expect(FUERA_DEL_MENU.map((e) => entradaDelMenu(e.href))).toEqual(["/videos", "/metricas", "/ajustes", "/ajustes", "/ajustes", "/ajustes", "/ajustes"]);
    for (const e of NAVEGACION) expect(menu, e.href).toContain(entradaDelMenu(e.href));
    expect(entradaDelMenu(null)).toBeNull();
  });

  it("F1: enlaceActivo dice qué enlace marcar con aria-current", () => {
    expect(enlaceActivo("/logs", null)).toBe("/logs");
    expect(enlaceActivo("/logs", "actividad")).toBe("/logs");
    expect(enlaceActivo("/logs", "errores")).toBe("/logs?pestana=errores");
    expect(enlaceActivo("/videos", null)).toBe("/videos");
    expect(enlaceActivo("/publicar", null)).toBe("/publicar");
    expect(enlaceActivo("/", null)).toBe("/");
    // F6: la entrada (/bienvenida) ya no es Inicio: no marca nada.
    expect(enlaceActivo("/bienvenida", null)).toBeNull();
    expect(enlaceActivo("/no-existe", null)).toBeNull();
  });

  it("C5: Carruseles en Crear, con el icono de la maqueta, y su detalle marca la entrada", () => {
    const c = NAVEGACION.find((n) => n.href === "/carruseles");
    expect(c?.icono.displayName ?? (c?.icono as { render?: { displayName?: string } })?.render?.displayName).toMatch(/GalleryHorizontal/);
    expect(TEXTOS.es["nav.carruseles"]).toBe("Carruseles");
    expect(TEXTOS.en["nav.carruseles"]).toBe("Carousels");
    expect(enlaceActivo("/carruseles/01ABC", null)).toBe("/carruseles");
    expect(tituloDocumento("/carruseles/01ABC", null, (k) => traducir("es", k))).toBe("Carruseles · Content Dashboard Maestria");
    // Solo el detalle de una ruta del menú: una subruta de Inicio («/») no marca Inicio.
    expect(enlaceActivo("/no-existe/1", null)).toBeNull();
  });

  it("rutaDe quita la pestaña y el ancla", () => {
    expect(rutaDe("/logs?pestana=errores")).toBe("/logs");
    expect(rutaDe("/videos#guiones")).toBe("/videos");
    expect(rutaDe("/marca")).toBe("/marca");
  });
});

describe("título de la pestaña por pantalla (opción d, VoiceOver lo anuncia al cambiar)", () => {
  const es = (c: keyof typeof TEXTOS.es) => traducir("es", c);
  const en = (c: keyof typeof TEXTOS.en) => traducir("en", c);
  it("cada pantalla del menú: «<pantalla> · Content Dashboard Maestria», en el idioma de la interfaz", () => {
    expect(tituloDocumento("/", null, es)).toBe("Inicio · Content Dashboard Maestria");
    expect(tituloDocumento("/publicar", null, es)).toBe("Publicar · Content Dashboard Maestria");
    expect(tituloDocumento("/trials", null, es)).toBe("Trial Reels · Content Dashboard Maestria");
    expect(tituloDocumento("/cuentas", null, en)).toBe(`${TEXTOS.en["nav.cuentas"]} · Content Dashboard Maestria`);
    for (const n of NAVEGACION.filter((x) => !x.href.includes("#"))) {
      const [ruta, q] = n.href.split("?");
      const pestana = q ? new URLSearchParams(q).get("pestana") : null;
      expect(tituloDocumento(ruta, pestana, es)).toBe(`${TEXTOS.es[n.clave]} · Content Dashboard Maestria`);
    }
  });
  it("Logs con la pestaña Errores, la bienvenida y una ruta desconocida", () => {
    expect(tituloDocumento("/logs", "errores", es)).toBe(`${TEXTOS.es["f1.errores"]} · Content Dashboard Maestria`);
    expect(tituloDocumento("/bienvenida", null, es)).toBe("Bienvenida · Content Dashboard Maestria");
    expect(tituloDocumento("/no-existe", null, es)).toBe("Content Dashboard Maestria");
    // C3: con el menú de un rol que no tiene la pantalla, el título sale igual (de la lista completa).
    expect(tituloDocumento("/sistema", null, es, [NAVEGACION[0]])).toBe("Claude CLI y MCP · Content Dashboard Maestria");
    expect(tituloDocumento("/no-existe", null, es, [NAVEGACION[0]])).toBe("Content Dashboard Maestria");
  });
});
