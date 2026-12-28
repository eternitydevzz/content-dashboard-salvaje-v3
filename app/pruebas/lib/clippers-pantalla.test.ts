// F3b · pantalla Clippers (agente A3): filtros, KPIs, tabla y ficha como V.clippers y verClipper de la maqueta v2.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/clippers", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});

import { ClipTabla, FiltrosClippers, filtrarClippers, kpisClippers, notaCumplen, dinero } from "@/componentes/ClipLista";
import { ClipFichaCuerpo } from "@/componentes/ClipFicha";
import PaginaClippers from "@/app/clippers/page";
import { es, en } from "@/i18n/v2/f3b";
import type { ResumenClippers } from "@/app/api/central/clippers/datos";

const datos: ResumenClippers = {
  cliente: { id: "01JCJ0HN000000000000000000", nombre: "John · Digital Guidance" },
  rol: "director",
  metas: { clips: 5, trials: 10 },
  tarifa_por_mil: 1,
  a_pagar: 760.6,
  clippers: [
    { persona_id: "l", nombre: "Lucía", cuentas: 5, clips_hoy: 7, trials_hoy: 12, vistas_mes: 412300, importe: 432.3, en_prueba: false },
    { persona_id: "m", nombre: "Mateo", cuentas: 5, clips_hoy: 3, trials_hoy: 4, vistas_mes: 98500, importe: 101.25, en_prueba: true },
    { persona_id: "d", nombre: "Diego", cuentas: 3, clips_hoy: 5, trials_hoy: 9, vistas_mes: 221800, importe: 221.8, en_prueba: false },
  ],
};
const t = (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v);

describe("filtrarClippers", () => {
  it("Todos, En prueba, Con check y Bajo la meta (clips o trials de hoy por debajo de la meta)", () => {
    const nombres = (f: Parameters<typeof filtrarClippers>[1]) => filtrarClippers(datos.clippers, f, datos.metas).map((c) => c.nombre);
    expect(nombres("todos")).toEqual(["Lucía", "Mateo", "Diego"]);
    expect(nombres("en_prueba")).toEqual(["Mateo"]);
    expect(nombres("con_check")).toEqual(["Lucía", "Diego"]);
    expect(nombres("bajo_meta")).toEqual(["Mateo", "Diego"]);
  });
});

// C4 (pasada visual, 375 px): «Bajo la meta» se iba sola a una segunda línea. La pieza `.tabs` (globals.css) las deja en una
// línea y, si no caben, se desplaza en horizontal.
describe("FiltrosClippers", () => {
  const pintar = () => renderToStaticMarkup(createElement(FiltrosClippers, { filtro: "todos", alFiltro: () => undefined }));
  it("las cuatro pestañas, la elegida marcada", () => {
    const h = pintar();
    for (const f of ["todos", "en_prueba", "con_check", "bajo_meta"]) expect(h).toContain(t(`v2.f3b.filtro_${f}` as ClaveTexto));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Todos</);
  });
  it("en una sola línea, con desplazamiento horizontal y sin partir ninguna pestaña", () => {
    const h = pintar();
    expect(h).toMatch(/^<div class="tabs"/);
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\n\.tabs, \.pestanas \{[^}]*overflow-x: auto/);
    expect(css).toMatch(/\n\.tabs > \*, [^{]*\{[^}]*white-space: nowrap/);
  });
});

describe("kpisClippers", () => {
  it("clippers activos, cumplen la meta hoy, clips de hoy y lo que hay que pagar este mes según Pagos (F7-47)", () => {
    expect(kpisClippers(datos)).toEqual({ activos: 3, cumplen: 1, clipsHoy: 15, aPagar: 760.6 });
  });

  it("la nota de «Cumplen la meta hoy»: cuántos van por debajo, «todos» solo si hay alguno, nada sin clippers", () => {
    expect(notaCumplen(3, 1)).toEqual({ clave: "v2.f3b.kpi_por_debajo", n: 2, mal: true });
    expect(notaCumplen(2, 2)).toEqual({ clave: "v2.f3b.kpi_todos_cumplen", n: 0, mal: false });
    expect(notaCumplen(0, 0)).toBeNull();
  });

  it("dinero como la maqueta: $ y dos decimales", () => {
    expect(dinero(98.5, "es")).toBe("$98,50");
    expect(dinero(1465.2, "es")).toBe("$1465,20");
    expect(dinero(98.5, "en")).toBe("$98.50");
  });
});

describe("ClipTabla", () => {
  const h = renderToStaticMarkup(createElement(ClipTabla, { datos, filas: datos.clippers, alVer: () => undefined }));

  it("tiene las columnas de la maqueta", () => {
    for (const k of ["d7.inicio.col_persona", "d7.inicio.col_videos", "d7.inicio.col_trials", "d7.inicio.col_vistas", "v2.f3b.col_cobrar", "v2.f3b.col_estado"] as ClaveTexto[]) {
      expect(h).toContain(`>${t(k)}</th>`);
    }
  });

  it("pinta cada clipper con sus metas del día, vistas, a cobrar y estado", () => {
    expect(h).toContain("<b>Mateo</b>");
    expect(h).toContain("3 / 5");
    expect(h).toContain("4 / 10");
    expect(h).toContain("98.500");
    expect(h).toContain("$101,25"); // el importe de Pagos (con su bonus), no vistas × tarifa
    expect(h).not.toContain("$98,50");
    expect(h).toContain(`<span class="chip aviso">${t("v2.f3b.en_prueba")}</span>`);
    expect(h).toContain(`<span class="chip ok">${t("v2.f3b.con_check")}</span>`);
    // Lo que le falta hoy: Lucía cumple; a Mateo, 2 vídeos y 6 Trial Reels; a Diego, 1 Trial Reel.
    expect(h.match(/(Cumplida|Le faltan? \d+|Sin empezar)<\/span>/g)).toEqual(["Cumplida</span>", "Le faltan 8</span>", "Le falta 1</span>"]);
    expect((h.match(new RegExp(`>${t("v2.f3b.ver")}</button>`, "g")) ?? []).length).toBe(3);
  });

  // B8 (pasada visual, 375 px): las 9 columnas se apretaban en 320 px y el chip de la meta quedaba cortado.
  it("en móvil cada fila es una ficha (.tabla) con el nombre de cada dato, dentro de una caja que se desplaza", () => {
    expect(h).toMatch(/<div class="desliza relative"><table class="tabla">/);
    expect(h).toContain(`data-t="${t("d7.inicio.col_videos")}"`);
  });

  it("dice a lectores de pantalla si la meta se cumple (a la vista solo están los números)", () => {
    expect(h).toContain(t("v2.f3b.meta_ok"));
    expect(h).toContain(t("v2.f3b.meta_baja"));
  });
});

describe("ClipFichaCuerpo (verClipper)", () => {
  const mateo = datos.clippers[1];

  it("lista sus cuentas con la red y si está compartida", () => {
    const h = renderToStaticMarkup(
      createElement(ClipFichaCuerpo, {
        clipper: mateo,
        cliente: datos.cliente.nombre,
        metas: datos.metas,
        cuentas: [
          { id: "c1", red: "instagram", usuario: "john.clips.mateo", compartida: false },
          { id: "c2", red: "tiktok", usuario: "mateo.tt", compartida: true },
        ],
      }),
    );
    expect(h).toContain(t("v2.f3b.ficha_sub", { cliente: "John · Digital Guidance", n: 5, estado: t("v2.f3b.en_prueba") }));
    expect(h).toContain('<span class="red ig" aria-hidden="true">IG</span>');
    expect(h).toContain("john.clips.mateo");
    expect(h).toContain('<span class="red tt" aria-hidden="true">TT</span>');
    expect(h).toContain(t("v2.f3b.compartida"));
    expect(h).toContain("3/5");
    expect(h).toContain("4/10");
    expect(h).toContain("$101,25");
  });

  it("auditoría 18-dic: «Quitar el check» solo con el check y si quien mira puede revisar", () => {
    const pinta = (en_prueba: boolean, alQuitarCheck?: () => void) =>
      renderToStaticMarkup(createElement(ClipFichaCuerpo, { clipper: { ...mateo, en_prueba }, cliente: "John", metas: datos.metas, cuentas: [], alQuitarCheck }));
    expect(pinta(false, () => {})).toContain(t("v2.f3b.quitar_check"));
    expect(pinta(true, () => {})).not.toContain(t("v2.f3b.quitar_check"));
    expect(pinta(false)).not.toContain(t("v2.f3b.quitar_check"));
  });

  const base = { clipper: mateo, cliente: "John", metas: datos.metas, cuentas: [] };
  const pintaFicha = (extra: Partial<Parameters<typeof ClipFichaCuerpo>[0]>) => renderToStaticMarkup(createElement(ClipFichaCuerpo, { ...base, ...extra })).replace(/<!-- -->/g, "");

  it("V2: lo que ha subido, con cuenta, fecha, vistas y el hito que alcanzó; sin lectura de vistas, lo dice", () => {
    const h = pintaFicha({
      publicaciones: [
        { id: "P1", tipo: "feed", publicada_en: "2026-11-05T12:00:00Z", red: "instagram", usuario: "john.clips.mateo", gancho: "Nadie te lo cuenta", vistas: 520000, hitos: [{ vistas: 100000, importe: 20, mes: "2026-10-01" }, { vistas: 500000, importe: 75, mes: "2026-11-01" }] },
        { id: "P2", tipo: "trial", publicada_en: null, red: "tiktok", usuario: "mateo.tt", gancho: null, vistas: null, hitos: [] },
      ],
    });
    for (const x of ["Nadie te lo cuenta", "john.clips.mateo", "5 nov 2026", "520.000 vistas", "100.000 vistas: +$20,00", "500.000 vistas: +$75,00", "Trial Reel", "mateo.tt", t("v2.f3b.ficha_sin_vistas")]) expect(h).toContain(x);
    expect(h).not.toContain(t("v2.f3b.ficha_tope", { n: 200 }));
  });

  it("V2: lo ganado por vistas, por bonus, lo cobrado y lo pendiente, y cada mes con su estado", () => {
    const h = pintaFicha({
      meses: [
        { mes: "2026-12-01", vistas: 5000, importe: 5, bonus: 0, estado: "abierto" },
        { mes: "2026-11-01", vistas: 120000, importe: 140, bonus: 20, estado: "cerrado" },
        { mes: "2026-10-01", vistas: 30000, importe: 30, bonus: 0, estado: "pagado" },
      ],
    });
    // Por vistas 5 + 120 + 30; bonus 20; cobrado 30; pendiente 140 (cerrado sin pagar). El mes en curso va aparte.
    for (const [k, v] of [["ficha_por_vistas", "$155,00"], ["ficha_bonus", "$20,00"], ["ficha_cobrado", "$30,00"], ["ficha_pendiente", "$140,00"]]) {
      expect(h).toMatch(new RegExp(`<dt[^>]*>${t(`v2.f3b.${k}` as ClaveTexto)}</dt><dd[^>]*>\\${v}</dd>`));
    }
    for (const x of ["Noviembre 2026", "Pendiente", "Pagado", "En curso"]) expect(h).toContain(x);
  });

  it("V2: sin publicaciones ni meses, lo dice; mientras cargan, no", () => {
    const vacia = pintaFicha({ publicaciones: [], meses: [] });
    expect(vacia).toContain(t("v2.f3b.ficha_sin_subidas"));
    expect(vacia).toContain(t("v2.f3b.ficha_sin_pagos"));
    expect(pintaFicha({ publicaciones: null, meses: null })).not.toContain(t("v2.f3b.ficha_sin_subidas"));
  });

  it("sin cuentas, lo dice", () => {
    const h = renderToStaticMarkup(createElement(ClipFichaCuerpo, { clipper: mateo, cliente: "John", metas: datos.metas, cuentas: [] }));
    expect(h).toContain(t("v2.f3b.sin_cuentas"));
  });
});

describe("pantalla /clippers", () => {
  it("ya no es la reserva: h1 a la vista (D.7), subtítulo y esqueleto mientras carga", () => {
    const h = renderToStaticMarkup(createElement(PaginaClippers));
    expect(h).toMatch(new RegExp(`<h1 id="titulo-pantalla">${t("v2.nav.clippers")}</h1>`));
    expect(h).toContain(`<p>${t("d7.inicio.clippers_sub")}</p>`);
    expect(h).not.toContain(t("pantalla.en_construccion"));
    expect(h).toMatch(/class="esqueleto/);
  });

  it("todos los textos de la fase están en español y en inglés", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const k of Object.keys(es)) expect(k.startsWith("v2.f3b.")).toBe(true);
  });
});
