// 5B.5 · La carga de la marca: Cargando y app/loading.tsx usan la clase `carga` (marca.css) y siguen avisando al lector de pantalla.
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";

const actual = vi.hoisted(() => ({ idioma: "es" as "es" | "en" }));
vi.mock("@/componentes/Idioma", () => ({
  useIdioma: () => ({ idioma: actual.idioma, cambiar: () => undefined, marca: { nombre: "Estudio Ana" }, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir(actual.idioma, k, v) }),
}));

import { Cargando } from "@/componentes/Estados";
import { FichaJugo, ListaJugos } from "@/componentes/JJugo";
import { PasoConexiones } from "@/componentes/Onboarding";
import { Bienvenida } from "@/componentes/OnboardingApp";

const COMPONENTES = path.resolve(__dirname, "../../src/componentes");

describe("5B.5 · pantalla de carga de la marca", () => {
  beforeEach(() => {
    actual.idioma = "es";
  });

  for (const [idioma, texto] of [["es", "Cargando…"], ["en", "Loading…"]] as const) {
    it(`Cargando pinta la clase carga y conserva role="status" (${idioma})`, () => {
      actual.idioma = idioma;
      expect(renderToStaticMarkup(createElement(Cargando))).toBe(`<p class="carga" role="status">${texto}</p>`);
    });

    it(`app/loading.tsx pinta la carga a pantalla entera (${idioma})`, async () => {
      actual.idioma = idioma;
      const { default: Loading } = await import("@/app/loading");
      expect(renderToStaticMarkup(createElement(Loading))).toBe(`<p class="carga entera" role="status"><span class="carga-nombre" data-de-marca="true">Estudio Ana</span>${texto}<span class="firma">by Salvaje</span></p>`);
    });
  }

  it("la bienvenida, el paso de conexiones y Jugo cargan con la pieza de la marca", () => {
    const CARGA = '<p class="carga" role="status">Cargando…</p>';
    for (const [nombre, el] of [
      ["Bienvenida", createElement(Bienvenida)],
      ["PasoConexiones", createElement(PasoConexiones, { alTerminar: () => undefined })],
      ["ListaJugos", createElement(ListaJugos)],
      ["FichaJugo", createElement(FichaJugo, { id: "J1" })],
    ] as const) expect(renderToStaticMarkup(el), nombre).toContain(CARGA);
  });

  it("ningún componente gira un icono por su cuenta y VSubir usa Cargando", () => {
    const conGiro = fs.readdirSync(COMPONENTES, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx") && fs.readFileSync(path.join(COMPONENTES, f), "utf8").includes("animate-spin"));
    expect(conGiro).toEqual([]);
    expect(fs.readFileSync(path.join(COMPONENTES, "VSubir.tsx"), "utf8")).toContain('<span aria-hidden="true"><Cargando /></span>'); // la fase ya se anuncia debajo: aquí, solo a la vista
  });
});
