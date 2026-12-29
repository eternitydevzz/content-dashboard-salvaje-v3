// 5B.4 · Menú flotante: 72 px y, con el ratón encima o el foco del teclado dentro, 240 px por encima del contenido. Por debajo de
// 1024 px es el cajón. Se quitó el botón de plegar y su memoria (decisión de Cristian, 28-dic). El movimiento se mira a ojo (5B.10).
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CabeceraVista, type EstadoCabecera } from "@/componentes/Cabecera";
import { ENLACES_MENU, type EnlaceNav } from "@/componentes/navegacion";
import { enlacesDe, menuDe } from "@/componentes/navegacion-v2";
import { ROLES } from "@/lib/central/tipos";
import { TEXTOS } from "@/i18n/textos";

afterEach(() => vi.unstubAllGlobals());

const raiz = path.resolve(__dirname, "../..");
const leer = (r: string) => fs.readFileSync(path.join(raiz, r), "utf8");

const estado: EstadoCabecera = { sesion: true, nombre: "Marca", email: "a@b.test", errores: 3 };
const pintar = (e: EstadoCabecera = estado) => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta: "/", estado: e }, createElement("p", null, "C"))));
};
const menu = (html: string) => html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));

describe("menú flotante · enlaces", () => {
  const conNombre = (html: string, enlaces: EnlaceNav[]) => {
    const pintados = [...menu(html).matchAll(/<a [^>]*>/g)].map((m) => m[0]);
    expect(pintados.map((a) => a.match(/href="([^"]*)"/)![1].replaceAll("&amp;", "&"))).toEqual(enlaces.map((e) => e.href));
    enlaces.forEach((e, i) => expect(pintados[i]).toContain(`aria-label="${TEXTOS.es[e.clave]}`));
  };
  it("modo local: todos los del menú de navegacion.ts, cada uno con su nombre para lectores de pantalla", () => conNombre(pintar(), ENLACES_MENU));
  it.each(ROLES)("modo central, %s: todos los de su menú, con su nombre", (rol) => conNombre(pintar({ ...estado, rol, quien: "Ana" }), enlacesDe(menuDe(rol))));

  it("el logo lleva el nombre de la marca y, en el pie, «by Salvaje» (D.7: el contador de Errores pasa a la campana)", () => {
    const html = pintar();
    expect(html.slice(html.indexOf('class="marca"'), html.indexOf("<nav"))).toMatch(/<a [^>]*aria-label="Marca"/);
    expect(html.slice(html.indexOf("</nav>"), html.indexOf("</aside>"))).toContain('<p class="firma">by Salvaje</p>');
  });
});

describe("menú flotante · sin botón de plegar ni memoria", () => {
  it("no queda el botón, ni lateral.ts, ni su script en el <head>", () => {
    expect(pintar()).not.toMatch(/plegar|Contraer el menú/);
    expect(fs.existsSync(path.join(raiz, "src/lib/lateral.ts"))).toBe(false);
    for (const r of ["src/app/layout.tsx", "src/componentes/Cabecera.tsx", "src/app/globals.css"]) expect(leer(r), r).not.toMatch(/SCRIPT_LATERAL|lib\/lateral|plegar|plegado/i);
  });
});

describe("menú flotante · globals.css", () => {
  const css = leer("src/app/globals.css");
  const dock = css.slice(css.indexOf("/* 5B.4"));
  it("desde 1024 px flota: 72 px, y 240 px con el ratón encima o con el foco del teclado dentro", () => {
    expect(dock).toMatch(/^\/\* 5B\.4[\s\S]*?\*\/\s*@media \(min-width: 1024px\) \{/);
    expect(dock).toMatch(/\n\.lateral \{ position: fixed;[^}]* width: 72px;/);
    expect(dock).toMatch(/\n\.lateral:is\(:hover, :has\(:focus-visible\)\) \{ width: 240px;/);
  });
  it("no empuja el contenido: el hueco es fijo y el contenido mide 1200 px como máximo", () => {
    expect(dock).toMatch(/\n\.app:not\(\.app-sin-sesion\) \{ padding-left: 100px; \}/);
    expect(css).toMatch(/\n\.principal \{[^}]*max-width: 1200px;/);
  });
  it("cerrado, los nombres se esconden sin quitarlos del foco (nada de display: none ni visibility)", () => {
    const cerrado = dock.slice(0, dock.indexOf("\n}\n")).split("\n").filter((l) => l.startsWith(".lateral:not(:hover)"));
    expect(cerrado.length).toBeGreaterThan(0);
    for (const l of cerrado) expect(l).not.toMatch(/display: none|visibility/);
  });
  it("por debajo de 1024 px es el cajón, también en el matchMedia de la Cabecera", () => {
    expect(css).toMatch(/@media \(max-width: 1023px\) \{\s*\.lateral \{ position: fixed;/);
    expect(leer("src/componentes/Cabecera.tsx")).toContain('matchMedia("(min-width: 1024px)")');
  });
  it("la cabecera va pegada arriba, y lo que se enfoca no queda debajo de ella", () => {
    expect(css).toMatch(/\n\.cabecera \{[^}]*position: sticky; top: 0;/);
    expect(css).toMatch(/\nhtml \{ scroll-padding-top: /);
  });
});
