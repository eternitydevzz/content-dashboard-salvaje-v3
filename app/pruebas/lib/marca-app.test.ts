// @vitest-environment jsdom
// 5B.8 · La marca del cliente manda en toda la app; sin ella, la de Maestria.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TEXTOS, traducir } from "@/i18n/textos";
import { CLAVE_MARCA, FIRMA, MARCA_MAESTRIA, SCRIPT_MARCA, aplicarMarca, guardarMarcaApp, leerMarcaApp, luzDe, marcaApp, nombrePuesto, textoSobre } from "@/lib/marca-app";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }) }));
const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Cabecera, EVENTO_LOGO } = await import("@/componentes/Cabecera");
const { FondoMarca } = await import("@/componentes/Fondo");
const { VolverMaestria } = await import("@/componentes/GMarca");
const { default: CargaEntera } = await import("@/app/loading");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const raizHtml = document.documentElement;
const ROJA = marcaApp({ nombre: "Estudio Ana", tiene_logo: true, color: "#C02030" });
const lum = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const COLORES = ["#000000", "#FFFFFF", "#FFFF00", "#FF0000", "#00FF00", "#0000FF", "#FF00FF", "#00FFFF", "#F28C28", "#777777", "#C02030", "#7C3AED"];

beforeEach(() => {
  localStorage.clear();
  aplicarMarca(raizHtml, MARCA_MAESTRIA);
  raizHtml.removeAttribute("data-marca-pendiente");
});

describe("marcaApp", () => {
  it("sin marca (o con el nombre de una cuenta nueva): la de Maestria", () => {
    expect(marcaApp(null)).toEqual({ nombre: "Salvaje Central", logo: "/marca/logo.png", color: "#14233f", propia: false, fondo: null });
    expect(marcaApp({ nombre: "Maestria", tiene_logo: false, color: null })).toEqual(MARCA_MAESTRIA);
    expect(marcaApp({ nombre: "Ana", tiene_logo: false, color: "rojo" }).color).toBe(MARCA_MAESTRIA.color);
  });
  it("propia con logo o con color; solo con el nombre, no", () => {
    expect(ROJA).toEqual({ nombre: "Estudio Ana", logo: "/api/marca/logo", color: "#C02030", propia: true, fondo: null });
    expect(marcaApp({ nombre: "Ana", tiene_logo: false, color: null })).toMatchObject({ nombre: "Ana", propia: false });
    expect(marcaApp({ nombre: null, tiene_logo: true, color: null }).propia).toBe(true);
    expect(marcaApp({ nombre: null, tiene_logo: false, color: "#112233" }).propia).toBe(true);
  });
  it("los colores de Salvaje (también «Colores de Salvaje» y el del onboarding) no son un color propio; el logo sigue contando", () => {
    for (const color of ["#F5B544", "#f5b544", "#14233F"]) {
      expect(marcaApp({ nombre: "Ana", tiene_logo: false, color })).toMatchObject({ color: MARCA_MAESTRIA.color, propia: false });
      expect(marcaApp({ nombre: "Ana", tiene_logo: true, color }).propia).toBe(true);
    }
  });
  it("D.8: la imagen de fondo va aparte: no hace propia la marca, y solo vale la dirección de esta app", () => {
    const FONDO = "/api/marca/fondo?v=01ABC";
    expect(marcaApp({ nombre: "Ana", tiene_logo: false, color: null, fondo: FONDO })).toMatchObject({ propia: false, fondo: FONDO });
    for (const mala of ["https://otra.web/x.png", '/api/marca/fondo?v=1");}', "", null, undefined]) expect(marcaApp({ nombre: "Ana", tiene_logo: false, color: null, fondo: mala }).fondo).toBeNull();
    aplicarMarca(raizHtml, { ...ROJA, fondo: FONDO });
    expect(raizHtml.style.getPropertyValue("--bandera")).toBe(`url("${FONDO}")`);
    expect(raizHtml.hasAttribute("data-fondo-propio")).toBe(true);
    aplicarMarca(raizHtml, ROJA);
    expect(raizHtml.style.getPropertyValue("--bandera")).toBe("");
    expect(raizHtml.hasAttribute("data-fondo-propio")).toBe(false);
  });
  it("al quitar el logo vuelve el de Maestria", () => {
    expect(marcaApp({ nombre: "Ana", tiene_logo: false, color: "#C02030" }).logo).toBe(MARCA_MAESTRIA.logo);
    aplicarMarca(raizHtml, ROJA);
    expect(raizHtml.style.getPropertyValue("--logo")).toContain("/api/marca/logo");
    aplicarMarca(raizHtml, MARCA_MAESTRIA);
    expect(raizHtml.getAttribute("style") || "").toBe("");
    expect(raizHtml.hasAttribute("data-marca-propia")).toBe(false);
  });
});

describe("contraste con cualquier color de cliente", () => {
  it("textoSobre: negro sobre amarillo, blanco sobre negro, y siempre 4,5:1", () => {
    expect(textoSobre("#FFFF00")).toBe("#000000");
    expect(textoSobre("#000000")).toBe("#ffffff");
    for (const c of COLORES) expect(contraste(textoSobre(c), c), c).toBeGreaterThanOrEqual(4.5);
  });
  it("las luces del fondo, con su color, dejan leer los grises y el azul de letra en los dos temas", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");
    const token = (modo: string, v: string) => css.match(new RegExp(`\\n${modo} \\{[^}]*?${v}: (#[0-9a-f]{6})`))![1];
    const mezcla = (c: string, k: number, f: string) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k + parseInt(f.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, "0")).join("");
    // Lo más que tiñe una mancha en cada tema, leído de marca.css.
    const marca = fs.readFileSync(path.resolve(__dirname, "../../src/app/marca.css"), "utf8");
    const tope = (inicio: string) => {
      const regla = marca.split("\n").find((l) => l.startsWith(inicio))!;
      return Math.max(...[...regla.matchAll(/var\(--luz, #2f4f85\) (\d+)%/g)].map((m) => Number(m[1]))) / 100;
    };
    const topes = [[":root", tope("html:not(.dark)[data-marca-propia] .fondo {")], ["\\.dark", tope("html[data-marca-propia] .fondo > i")]] as const;
    for (const [modo, k] of topes)
      for (const c of COLORES) for (const v of ["--texto-2", "--texto-3", "--enfasis"]) expect(contraste(token(modo, v), mezcla(luzDe(c), k, token(modo, "--fondo"))), `${modo} ${v} ${c}`).toBeGreaterThanOrEqual(4.5);
  });
  it("todo lo que va sobre --primario usa el texto calculado, no blanco fijo", () => {
    for (const f of ["globals.css", "onboarding-app.css"]) {
      const css = fs.readFileSync(path.resolve(__dirname, "../../src/app", f), "utf8");
      for (const [, cuerpo] of css.matchAll(/\{([^{}]*)\}/g)) if (/background: var\(--primario\)/.test(cuerpo)) expect(cuerpo).not.toMatch(/(^|[\s;])color: #fff/);
    }
  });
});

describe("SCRIPT_MARCA (antes de pintar)", () => {
  const correr = () => new Function(SCRIPT_MARCA)();
  it("pone lo guardado: color, texto de encima, logo y sin bandera", () => {
    guardarMarcaApp(localStorage, ROJA);
    correr();
    expect(raizHtml.style.getPropertyValue("--primario")).toBe("#C02030");
    expect(raizHtml.style.getPropertyValue("--sobre-primario")).toBe("#ffffff");
    expect(raizHtml.style.getPropertyValue("--logo")).toContain("/api/marca/logo");
    expect(raizHtml.hasAttribute("data-marca-propia")).toBe(true);
    expect(leerMarcaApp(localStorage)).toEqual(ROJA);
  });
  it("D.8: el fondo propio también está puesto antes de pintar, sin parpadeo", () => {
    guardarMarcaApp(localStorage, { ...MARCA_MAESTRIA, fondo: "/api/marca/fondo?v=01ABC" });
    correr();
    expect(raizHtml.style.getPropertyValue("--bandera")).toContain("/api/marca/fondo?v=01ABC");
    expect(raizHtml.hasAttribute("data-fondo-propio")).toBe(true);
    expect(raizHtml.hasAttribute("data-marca-propia")).toBe(false);
    expect(leerMarcaApp(localStorage).fondo).toBe("/api/marca/fondo?v=01ABC");
  });
  it("con datos rotos no lanza y deja la marca Maestria", () => {
    for (const roto of ["{", "null", "3", "[]", '{"nombre":1}', '{"nombre":"A","logo":"x","color":"red","propia":true,"vars":{}}', '{"nombre":"A","logo":"x","color":"#112233","propia":true}']) {
      localStorage.setItem(CLAVE_MARCA, roto);
      expect(correr, roto).not.toThrow();
      expect(raizHtml.getAttribute("style") || "", roto).toBe("");
      expect(raizHtml.hasAttribute("data-marca-propia"), roto).toBe(false);
    }
    localStorage.setItem(CLAVE_MARCA, "{");
    expect(leerMarcaApp(localStorage)).toEqual(MARCA_MAESTRIA);
    expect(leerMarcaApp(null)).toEqual(MARCA_MAESTRIA);
  });
});

describe("la marca en la app", () => {
  let raiz: Root | null = null;
  let caja: HTMLDivElement;
  let publica: { nombre: string | null; tiene_logo: boolean; color: string | null; fondo?: string | null };
  let pedidas: string[] = [];
  let branding: Record<string, unknown> | null = null;
  afterEach(async () => {
    if (raiz) await act(async () => raiz!.unmount());
    raiz = null;
    caja?.remove();
    vi.unstubAllGlobals();
  });
  const espera = async (listo: () => boolean) => {
    for (let i = 0; i < 100 && !listo(); i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
  };
  async function montar(extra: Record<string, unknown> = {}) {
    pedidas = [];
    branding = publica.color ? { accent: publica.color, good: "#00AA55", bad: "#CC0000", ink: "#101010", letra: null, handle: null, ...extra } : null;
    const json = (c: unknown) => new Response(JSON.stringify(c), { status: 200, headers: { "content-type": "application/json" } });
    vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, o?: RequestInit) => {
      const url = String(u);
      pedidas.push(`${o?.method ?? "GET"} ${url}`);
      if (o?.method === "DELETE") publica = { ...publica, tiene_logo: false };
      if (o?.method === "PUT") {
        branding = JSON.parse(String(o.body)).branding;
        publica = { ...publica, color: (branding?.accent as string) ?? null };
      }
      if (url === "/api/marca/branding") return json({ branding });
      if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: true, persona: { email: "a@b.c" } });
      if (url === "/api/marca/publica") return json(publica);
      if (url === "/api/marca") return json({ nombre: publica.nombre });
      return json({ errores: [] });
    }));
    vi.stubGlobal("Image", class { onload: (() => void) | null = null; set src(_: string) { setTimeout(() => this.onload?.(), 0); } });
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(h(ProveedorIdioma, null, h(FondoMarca), h(Cabecera, null, h("main", null, h(CargaEntera), h(VolverMaestria, { alVolver: () => undefined }))))));
    await espera(() => !!caja.querySelector("nav"));
  }

  it("con marca propia: su nombre en menú, carga y pestaña, su logo, su color y sin bandera", async () => {
    publica = { nombre: "Estudio Ana", tiene_logo: true, color: "#FFFF00" };
    await montar();
    await espera(() => !!caja.querySelector("aside .logo-propio"));
    expect(caja.querySelector("aside .marca")!.textContent).toContain("Estudio Ana");
    expect(caja.querySelector(".carga.entera")!.textContent).toContain("Estudio Ana");
    expect(document.title).toBe("Inicio · Estudio Ana");
    expect(caja.querySelector("aside .logo-propio img")!.getAttribute("src")).toMatch(/^\/api\/marca\/logo\?v=/);
    expect(raizHtml.style.getPropertyValue("--primario")).toBe("#FFFF00");
    expect(raizHtml.style.getPropertyValue("--sobre-primario")).toBe("#000000");
    expect(caja.querySelector(".fondo")).not.toBeNull();
    expect(caja.querySelector(".bandera")).toBeNull();
    // 5B.9: la firma es fija, también con marca propia completa: pie del menú y carga.
    expect(FIRMA).toBe("by Salvaje");
    expect(caja.querySelector("aside > .firma:last-child")!.textContent).toBe(FIRMA);
    expect(caja.querySelector(".carga.entera .firma")!.textContent).toBe(FIRMA);
    expect(leerMarcaApp(localStorage)).toMatchObject({ nombre: "Estudio Ana", propia: true });
  });

  it("D.8: con fondo propio se ve su imagen en vez del águila, con marca propia o sin ella; al quitarlo vuelve lo de antes", async () => {
    const FONDO = "/api/marca/fondo?v=01ABC";
    for (const propia of [true, false]) {
      publica = { nombre: "Estudio Ana", tiene_logo: false, color: propia ? "#C02030" : null, fondo: FONDO };
      await montar();
      await espera(() => !!caja.querySelector("[data-fondo]") && raizHtml.hasAttribute("data-marca-propia") === propia);
      expect(caja.querySelector("[data-fondo]")!.getAttribute("data-fondo")).toBe(FONDO);
      expect(raizHtml.style.getPropertyValue("--bandera")).toBe(`url("${FONDO}")`);
      publica = { ...publica, fondo: null };
      await act(async () => void window.dispatchEvent(new Event(EVENTO_LOGO)));
      await espera(() => !caja.querySelector("[data-fondo]"));
      expect(raizHtml.style.getPropertyValue("--bandera")).toBe("");
      expect(!!caja.querySelector(".bandera")).toBe(!propia); // el águila; con marca propia, solo las luces
      await act(async () => raiz!.unmount());
      raiz = null;
      caja.remove();
    }
  });

  it("sin marca: nombre y logo de Maestria, con bandera", async () => {
    publica = { nombre: "Maestria", tiene_logo: false, color: null };
    await montar();
    expect(caja.querySelector("aside .marca")!.textContent).toContain("Salvaje Central");
    expect(caja.querySelector("aside .logo-maestria")).not.toBeNull();
    expect(document.title).toBe("Inicio · Salvaje Central");
    expect(caja.querySelector(".bandera")).not.toBeNull();
    expect(caja.querySelector("[data-volver-maestria]")).toBeNull();
  });

  it("«Volver a la marca Salvaje» pregunta antes; al confirmar quita logo y color, y vuelve la bandera", async () => {
    publica = { nombre: "Estudio Ana", tiene_logo: true, color: "#C02030" };
    await montar();
    const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.includes(texto))!;
    await espera(() => !!boton("Volver a la marca Salvaje"));
    await act(async () => boton("Volver a la marca Salvaje").click());
    expect(pedidas.filter((p) => /^(PUT|DELETE)/.test(p))).toEqual([]);
    await act(async () => boton("Sí, volver a Salvaje").click());
    await espera(() => !!caja.querySelector(".bandera"));
    expect(pedidas.filter((p) => /^(PUT|DELETE)/.test(p))).toEqual(["PUT /api/marca/branding", "DELETE /api/marca/logo"]);
    expect(caja.querySelector(".bandera")).not.toBeNull();
    expect(raizHtml.style.getPropertyValue("--primario")).toBe("");
    expect(EVENTO_LOGO).toBe("mclips:logo");
    expect(branding).toBeNull(); // sin letra ni @usuario no queda nada que guardar
  });

  it("volver a Maestria conserva la letra y el @usuario guardados con los colores", async () => {
    publica = { nombre: "Estudio Ana", tiene_logo: true, color: "#C02030" };
    await montar({ letra: "Inter", handle: "@ana" });
    const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.includes(texto))!;
    await espera(() => !!boton("Volver a la marca Salvaje"));
    await act(async () => boton("Volver a la marca Salvaje").click());
    await act(async () => boton("Sí, volver a Salvaje").click());
    await espera(() => !!caja.querySelector(".bandera"));
    expect(branding).toMatchObject({ accent: "#F5B544", letra: "Inter", handle: "@ana" });
    expect(caja.querySelector(".bandera")).not.toBeNull();
  });
});

describe("el nombre de la app no está escrito a mano", () => {
  it("los textos llevan {app} y «Salvaje Central» solo queda en nombres de archivo", () => {
    for (const idioma of ["es", "en"] as const) {
      expect(TEXTOS[idioma]["app.nombre"]).toBe("{app}");
      expect(traducir(idioma, "onb.titulo")).toContain("Salvaje Central");
      expect(traducir(idioma, "onb.titulo", { app: "Estudio Ana" })).toContain("Estudio Ana");
      for (const [clave, texto] of Object.entries(TEXTOS[idioma])) expect(texto.replace(/(Instalar|Actualizar) Salvaje Central\.(command|cmd)/g, ""), clave).not.toContain("Salvaje Central");
    }
  });
});

describe("nombrePuesto: el nombre que el cliente ha escrito de verdad", () => {
  it("el nombre con el que nace la cuenta («Maestria») no cuenta: el alta no lo deja ya escrito en el campo", () => {
    expect(nombrePuesto("Salvaje")).toBe("");
    expect(nombrePuesto("Maestria")).toBe(""); // datos traídos de la app de Maestria
    expect(nombrePuesto("  Maestria ")).toBe("");
    expect(nombrePuesto(null)).toBe("");
    expect(nombrePuesto("Mi marca")).toBe("Mi marca");
  });
});
