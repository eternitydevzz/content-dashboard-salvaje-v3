// «Cómo funciona»: cada conexión visible lleva un botón que abre un panel lateral con los pasos, fáciles, y su enlace.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { COMO_FUNCIONA, FilaConexion, PasosComoFunciona } from "@/componentes/Onboarding";
import { traducir } from "@/i18n/textos";
import type { ConexionPublica, Servicio } from "@/contratos/tipos";

const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));
const conexion = (servicio: Servicio) => ({ servicio, estado: "sin_configurar", ultimos4: null }) as unknown as ConexionPublica;
const VISIBLES: Servicio[] = ["claude", "zernio", "scrapecreators", "pexels", "blender", "pixabay"];

describe("«Cómo funciona» en las conexiones", () => {
  it.each(VISIBLES)("%s: la fila lleva el botón", (servicio) => {
    const html = pintar(createElement(FilaConexion, { c: conexion(servicio), alCambiar: () => {} }));
    expect(html).toContain(traducir("es", "onb.como_boton"));
  });

  it.each(VISIBLES)("%s: tiene pasos numerados en los dos idiomas, sin huecos por rellenar", (servicio) => {
    const guia = COMO_FUNCIONA[servicio]!;
    expect(guia.pasos.length).toBeGreaterThanOrEqual(3);
    for (const idioma of ["es", "en"] as const) {
      for (const paso of guia.pasos) {
        const texto = traducir(idioma, paso, { servicio: "X", consola: "Terminal" });
        expect(texto).not.toBe(paso);
        expect(texto).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it("los servicios con web llevan su enlace real, por https", () => {
    expect(COMO_FUNCIONA.zernio!.enlace).toBe("https://zernio.com/dashboard/api-keys");
    expect(COMO_FUNCIONA.scrapecreators!.enlace).toBe("https://app.scrapecreators.com/keys");
    expect(COMO_FUNCIONA.pexels!.enlace).toBe("https://www.pexels.com/api/");
    expect(COMO_FUNCIONA.pixabay!.enlace).toBe("https://pixabay.com/api/docs/");
    expect(COMO_FUNCIONA.blender!.enlace).toBe("https://www.blender.org/download/");
  });

  it("el panel pinta «Paso 1», «Paso 2»… y el enlace se abre en otra pestaña", () => {
    const html = pintar(createElement(PasosComoFunciona, { servicio: "zernio" }));
    expect(html).toContain(traducir("es", "onb.como_paso", { n: 1 }));
    expect(html).toContain(traducir("es", "onb.como_paso", { n: COMO_FUNCIONA.zernio!.pasos.length }));
    expect(html).toContain('href="https://zernio.com/dashboard/api-keys"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("Pexels avisa de que hoy no da claves nuevas", () => {
    expect(pintar(createElement(PasosComoFunciona, { servicio: "pexels" }))).toContain(traducir("es", "onb.como_pexels_aviso"));
  });
});
