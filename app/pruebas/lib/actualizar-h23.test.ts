// H23 (auditoría, Historia 8 · spec.md): en la v1 se actualiza con doble clic en «Actualizar Salvaje Central.command», no
// ejecutando mac/actualizar.sh en Terminal. Lo que enseña Sistema al pulsar «Actualizar» (501) lo dice así, en es y en.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir } from "@/i18n/textos";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { InstruccionActualizar } from "@/componentes/GSistema";

describe("instrucción de Actualizar en Sistema (H23)", () => {
  it("es y en mandan al doble clic en «Actualizar Salvaje Central.command», no a mac/actualizar.sh", () => {
    for (const idioma of ["es", "en"] as const) {
      const texto = traducir(idioma, "g.sis_actualizar_instruccion");
      expect(texto, idioma).toContain("Actualizar Salvaje Central.command");
      expect(texto, idioma).not.toMatch(/actualizar\.sh/);
    }
  });

  it("la pantalla no enseña la orden de Terminal", () => {
    const sistema = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/GSistema.tsx"), "utf8");
    expect(sistema).not.toMatch(/zsh mac\/actualizar\.sh/);
    expect(sistema).toContain("Actualizar Salvaje Central.command");
  });

  it("F7-20: en Windows manda al .cmd de la carpeta windows, sin hablar de Mac", () => {
    const html = (windows: boolean) => renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(InstruccionActualizar, { windows })));
    expect(html(true)).toContain("windows\\Actualizar Salvaje Central.cmd");
    expect(html(true)).not.toMatch(/\.command|carpeta mac|mac\//);
    expect(html(false)).toContain("mac/Actualizar Salvaje Central.command");
    expect(traducir("en", "g.sis_actualizar_instruccion_win")).toMatch(/windows folder.*Actualizar Salvaje Central\.cmd/);
  });
});
