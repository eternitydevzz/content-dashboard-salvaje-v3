// Opción d) del prompt 25 (2026-12-11): contraste AA (4,5:1 para texto normal) de los colores que axe-core y la medida por
// píxeles dieron por malos. Lee globals.css (solo lectura). Los fondos de referencia de Salvaje están medidos en Chrome sobre la
// app, píxel a píxel y en 6 ventanas (de 500×812 a 1920×1080): #ddd4c9 es el punto más oscuro del fondo claro y #373a40, el más claro del oscuro.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");

function regla(selector: string): string {
  const m = css.match(new RegExp(`(?:^|[}\\s])${selector.replace(/[.:[\]"=]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`falta la regla ${selector}`);
  return m[1];
}
const token = (bloque: string, v: string) => {
  const m = bloque.match(new RegExp(`${v}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!m) throw new Error(`falta ${v}`);
  return m[1];
};
const CLARO = regla(":root");
const OSCURO = regla(".dark");

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const L = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Un color con transparencia encima de otro opaco. */
const encima = (c: RGB, alfa: number, fondo: RGB): RGB => c.map((v, i) => v * alfa + fondo[i] * (1 - alfa)) as RGB;

/** Un token con transparencia (rgb(r g b / a)) de ese modo, encima de un fondo opaco. */
function alfa(modo: string, v: string, fondo: RGB): RGB {
  const m = modo.match(new RegExp(`${v}: rgb\\((\\d+) (\\d+) (\\d+) / ([\\d.]+)\\)`));
  if (!m) throw new Error(`falta ${v} con transparencia`);
  return encima([+m[1], +m[2], +m[3]], +m[4], fondo);
}

/** Color de `propiedad` en una regla; si es var(--x), el token de ese modo. */
function colorDe(selector: string, modo: string): RGB {
  const valor = regla(selector).match(/(?:^|[;\s])color:\s*([^;]+)/)?.[1].trim() ?? "";
  const v = valor.match(/^var\((--[\w-]+)\)$/);
  return rgb(v ? token(modo, v[1]) : valor);
}

const AA = 4.5;

describe("contraste AA en claro", () => {
  const FONDO_MAS_OSCURO = rgb("#ddd4c9");
  it("--texto-3, --texto-2 y --enfasis sobre el fondo más oscuro calculado", () => {
    expect(contraste(rgb(token(CLARO, "--texto-3")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--texto-2")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--enfasis")), FONDO_MAS_OSCURO)).toBeGreaterThanOrEqual(AA);
  });
  it("--ok, --mal y --aviso sobre un panel (--panel, leído del CSS) en ese mismo punto", () => {
    for (const v of ["--ok", "--mal", "--aviso"]) expect(contraste(rgb(token(CLARO, v)), alfa(CLARO, "--panel", FONDO_MAS_OSCURO)), v).toBeGreaterThanOrEqual(AA);
  });
  it("chips verde (.chip.ok) y rojo (.chip.mal)", () => {
    expect(contraste(rgb(token(CLARO, "--ok")), rgb(token(CLARO, "--ok-suave")))).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(CLARO, "--mal")), rgb(token(CLARO, "--mal-suave")))).toBeGreaterThanOrEqual(AA);
  });
});

describe("contraste AA en oscuro", () => {
  it("chips verde y rojo (ya pasaban: que no empeoren)", () => {
    expect(contraste(rgb(token(OSCURO, "--ok")), rgb(token(OSCURO, "--ok-suave")))).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(token(OSCURO, "--mal")), rgb(token(OSCURO, "--mal-suave")))).toBeGreaterThanOrEqual(AA);
  });
  it("botón activo de .periodos sobre --primario-suave", () => {
    const color = colorDe('.dark .periodos button[aria-pressed="true"]', OSCURO);
    expect(contraste(color, rgb(token(OSCURO, "--primario-suave")))).toBeGreaterThanOrEqual(AA);
  });
  it("números de los pasos (.paso i: blanco al 10 % sobre --panel-2 encima de --panel)", () => {
    const fondo = encima([255, 255, 255], 0.1, alfa(OSCURO, "--panel-2", alfa(OSCURO, "--panel", rgb(token(OSCURO, "--fondo-2")))));
    expect(contraste(colorDe(".dark .paso i", OSCURO), fondo)).toBeGreaterThanOrEqual(AA);
  });
});

describe("contraste AA de la etiqueta «IG» (.red.ig, igual en claro y en oscuro)", () => {
  it("el texto de .red llega a 4,5:1 contra cada color del degradado de .red.ig", () => {
    const hex = regla(".red").match(/(?:^|[;\s])color:\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i)?.[1] ?? "";
    expect(hex, "falta el color del texto de .red").not.toBe("");
    const texto = rgb(hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex);
    const paradas = regla(".red.ig").match(/#[0-9a-f]{6}/gi) ?? [];
    expect(paradas.length, "el degradado de .red.ig tiene que tener sus colores en hex").toBeGreaterThanOrEqual(2);
    for (const p of paradas) expect(contraste(texto, rgb(p)), `blanco sobre ${p}`).toBeGreaterThanOrEqual(AA);
  });
});

describe.each([
  ["claro", CLARO, alfa(CLARO, "--panel", rgb(token(CLARO, "--fondo")))],
  ["oscuro", OSCURO, alfa(OSCURO, "--panel", rgb(token(OSCURO, "--fondo")))],
] as const)("5B.2 · contraste AA de la marca en %s", (_modo, modo, panel) => {
  const de = (v: string) => rgb(token(modo, v));
  it("--texto sobre --fondo y la letra de los botones sobre el relleno --primario", () => {
    expect(contraste(de("--texto"), de("--fondo"))).toBeGreaterThanOrEqual(AA);
    expect(contraste(de("--sobre-primario"), de("--primario"))).toBeGreaterThanOrEqual(AA);
  });
  it("--enfasis (el color de letra de la marca) sobre --fondo, --panel y --primario-suave", () => {
    for (const fondo of [de("--fondo"), panel, de("--primario-suave")]) expect(contraste(de("--enfasis"), fondo)).toBeGreaterThanOrEqual(AA);
  });
});

describe.each([
  // El peor punto medido de cada fondo.
  ["claro", CLARO, rgb("#ddd4c9")],
  ["oscuro", OSCURO, rgb("#373a40")],
] as const)("D.7 · colores y piezas de la maqueta en %s", (_modo, modo, fondo) => {
  const de = (v: string) => rgb(token(modo, v));
  const caja = alfa(modo, "--panel", fondo);
  const mide = (letra: RGB, sobre: RGB, que: string) => expect(contraste(letra, sobre), que).toBeGreaterThanOrEqual(AA);
  it("letra dentro de una caja, también al pasar el ratón (--sobre) y en --panel-2", () => {
    for (const v of ["--texto", "--texto-2", "--texto-3", "--enfasis", "--ok", "--mal", "--aviso"])
      for (const [n, f] of [["caja", caja], ["--sobre", alfa(modo, "--sobre", caja)], ["--panel-2", alfa(modo, "--panel-2", caja)], ["--solido", de("--solido")]] as const) mide(de(v), f, `${v} en ${n}`);
  });
  it("cada estado sobre su tinte, y el texto normal sobre cualquier tinte (franjas .aviso-fila)", () => {
    for (const [v, s] of [["--ok", "--ok-suave"], ["--mal", "--mal-suave"], ["--aviso", "--aviso-suave"], ["--enfasis", "--primario-suave"], ["--morado", "--morado-suave"]]) {
      mide(de(v), de(s), `${v} sobre ${s}`);
      mide(de("--texto-3"), de(s), `--texto-3 sobre ${s}`);
    }
  });
  it("menú: nombres y grupos sobre --solido; lo elegido, --activo-tx sobre --activo", () => {
    const menu = de("--solido");
    for (const v of ["--texto-2", "--texto-3"]) mide(de(v), menu, v);
    mide(de("--texto"), alfa(modo, "--sobre", menu), "al pasar el ratón");
    const [activo, letra] = modo === CLARO ? ["#14233f", "#ffffff"] : ["#ffffff", "#081224"];
    expect(modo).toContain(`--activo: ${activo}; --activo-tx: ${letra};`);
    mide(rgb(letra), rgb(activo), "elegido");
  });
  it("la red social sobre el color de su cuenta (.redsoc)", () => {
    for (const v of ["--c1", "--c2", "--c3", "--c4"]) mide(modo === CLARO ? [255, 255, 255] : de("--fondo"), de(v), v);
  });
});

describe("5B.2 · el relleno y la letra no se mezclan", () => {
  it("--primario y --primario-2 no son color de letra, y --primario-2 no va debajo de texto blanco", () => {
    expect(css).not.toMatch(/(?:^|[;{\s])color:\s*var\(--primario(-2)?\)/);
    for (const [, cuerpo] of css.matchAll(/\{([^{}]*)\}/g)) if (/background:[^;]*--primario-2/.test(cuerpo)) expect(cuerpo).not.toMatch(/color:\s*#fff/);
  });
  it("el botón primario mantiene el relleno al pasar el ratón, en claro y en oscuro", () => {
    expect(regla(".btn-primario:hover:not(:disabled)".replace(/[()]/g, "\\$&"))).not.toMatch(/background/);
    expect(css).not.toMatch(/\.dark \.btn-primario/);
  });
});

describe("texto encima del verde --ok (pasos hechos y .btn-ok)", () => {
  const VERDES = [".btn-ok", ".paso.hecho i", ".gui3-recorrido button.hecho i", ".pub3-recorrido button.hecho i", ".est3-recorrido li.hecho i"];
  it("lista completa: toda regla con fondo --ok y letra", () => {
    const reglas = [...css.matchAll(/\n([^\n{}]+) \{ background: var\(--ok\); color: #fff; \}/g)].map((m) => m[1]);
    expect(reglas).toEqual(VERDES);
  });
  it("en claro, blanco; en oscuro, letra oscura: los dos llegan a 4,5:1", () => {
    expect(contraste([255, 255, 255], rgb(token(CLARO, "--ok")))).toBeGreaterThanOrEqual(AA);
    const oscura = css.match(/\n([^\n{}]+) \{ color: (#06210f); \}/);
    expect(oscura?.[1].split(", ")).toEqual(VERDES.map((s) => `.dark ${s}`));
    expect(contraste(rgb(oscura![2]), rgb(token(OSCURO, "--ok")))).toBeGreaterThanOrEqual(AA);
    expect(css).not.toMatch(/\.dark \.btn-ok \{ background/);
  });
});
