// Bonus por hitos de vistas (V2): la cuenta pura y la validación de la lista de hitos.
import { describe, expect, it } from "vitest";
import { HITOS_POR_DEFECTO, bonusDePublicacion, validarHitos } from "@/lib/bonus";
import { hitosDeFormulario, validarAjustesGlobales } from "@/lib/pagos-ui";

describe("bonusDePublicacion", () => {
  it("por defecto: 100.000 → $20, 500.000 → $75, 1.000.000 → $200, y se suman", () => {
    expect(bonusDePublicacion(99_999, HITOS_POR_DEFECTO)).toBe(0);
    expect(bonusDePublicacion(100_000, HITOS_POR_DEFECTO)).toBe(20);
    expect(bonusDePublicacion(500_000, HITOS_POR_DEFECTO)).toBe(95);
    expect(bonusDePublicacion(1_000_000, HITOS_POR_DEFECTO)).toBe(295);
  });

  it("sin hitos no hay bonus", () => {
    expect(bonusDePublicacion(5_000_000, [])).toBe(0);
  });
});

describe("validarHitos", () => {
  it("los devuelve ordenados por vistas; la lista vacía vale", () => {
    expect(validarHitos([{ vistas: 500, importe: 2 }, { vistas: 100, importe: 0 }])).toEqual([{ vistas: 100, importe: 0 }, { vistas: 500, importe: 2 }]);
    expect(validarHitos([])).toEqual([]);
  });

  it.each([
    ["vistas repetidas", [{ vistas: 100, importe: 1 }, { vistas: 100, importe: 2 }]],
    ["vistas negativas", [{ vistas: -1, importe: 1 }]],
    ["cero vistas", [{ vistas: 0, importe: 1 }]],
    ["vistas con decimales", [{ vistas: 1.5, importe: 1 }]],
    ["vistas en texto", [{ vistas: "cien", importe: 1 }]],
    ["importe negativo", [{ vistas: 100, importe: -1 }]],
    ["importe NaN", [{ vistas: 100, importe: NaN }]],
    ["más de 10", Array.from({ length: 11 }, (_, i) => ({ vistas: i + 1, importe: 1 }))],
    ["no es una lista", "100000"],
    ["un elemento nulo", [null]],
  ])("rechaza: %s", (_que, valor) => {
    expect(validarHitos(valor)).toBeNull();
  });
});

describe("los hitos en Ajustes globales", () => {
  const bueno = { tarifa_por_mil: 1, umbral_pegando: 10000, meta_clips_dia: 5, meta_trials_dia: 10, ubicacion_modo: "por_cuenta", trials_cuentan_pago: true };

  it("si vienen se validan; si no vienen no se tocan", () => {
    expect(validarAjustesGlobales({ ...bueno, hitos_bonus: [{ vistas: 100, importe: 1 }] })).toEqual({ ok: true, valores: { ...bueno, hitos_bonus: [{ vistas: 100, importe: 1 }] } });
    expect(validarAjustesGlobales({ ...bueno, hitos_bonus: "x" })).toEqual({ ok: false, campo: "hitos_bonus" });
    expect(validarAjustesGlobales(bueno)).toEqual({ ok: true, valores: bueno });
  });

  it("lo escrito a mano: «100.000» son cien mil, no cien; un importe raro no cuela", () => {
    expect(validarHitos(hitosDeFormulario([{ vistas: "100.000", importe: "20,5" }, { vistas: "1,000,000", importe: "200" }]))).toEqual([{ vistas: 100_000, importe: 20.5 }, { vistas: 1_000_000, importe: 200 }]);
    expect(validarHitos(hitosDeFormulario([{ vistas: "100000", importe: "1.000" }]))).toBeNull();
    expect(validarHitos(hitosDeFormulario([{ vistas: "1.5", importe: "1" }]))).toBeNull();
    expect(validarHitos(hitosDeFormulario([{ vistas: "", importe: "" }]))).toBeNull();
  });
});
