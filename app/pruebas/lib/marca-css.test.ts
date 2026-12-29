// 5B.1 · Las piezas de la marca Salvaje viven en el repo (public/marca y marca.css) y no se carga nada de internet.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const APP = path.resolve(__dirname, "../..");
const leer = (ruta: string) => fs.readFileSync(path.join(APP, ruta), "utf8");
const variables = (css: string) => new Set([...css.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((m) => m[1]));

const FIRMAS: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  woff2: (b) => b.toString("latin1", 0, 4) === "wOF2",
};

describe("5B.1 · piezas de la marca", () => {
  it.each(["logo.png", "bandera.webp", "login-fondo.webp", "dm-sans.woff2", "jetbrains-mono.woff2", "figtree-400.woff2", "figtree-500.woff2", "figtree-600.woff2", "figtree-700.woff2", "sora-600.woff2", "sora-700.woff2"])("%s existe y es de su formato", (nombre) => {
    const ruta = path.join(APP, "public/marca", nombre);
    expect(fs.existsSync(ruta)).toBe(true);
    expect(FIRMAS[nombre.split(".")[1]](fs.readFileSync(ruta))).toBe(true);
  });

  it("marca.css no carga nada de internet (el xmlns del grano no carga nada)", () => {
    const css = leer("src/app/marca.css").replaceAll("xmlns='http://www.w3.org/2000/svg'", "");
    expect(css).not.toMatch(/https?:\/\/|url\(\s*["']?\/\//);
  });

  it("todo archivo que pide marca.css está en public/", () => {
    const rutas = [...leer("src/app/marca.css").matchAll(/url\(["']?(\/[^"')]+)/g)].map((m) => m[1]);
    expect(rutas).toHaveLength(11);
    for (const r of rutas) expect(fs.existsSync(path.join(APP, "public", r)), r).toBe(true);
  });

  it("trae las letras, las variables y las clases acordadas", () => {
    const css = leer("src/app/marca.css");
    for (const letra of ["Figtree", "Sora", "JetBrains Mono"]) expect(css).toMatch(new RegExp(`@font-face \\{ font-family: "${letra}"`));
    for (const v of ["--logo", "--bandera", "--login", "--curva"]) expect(variables(css)).toContain(v);
    for (const c of ["fondo", "bandera", "carga"]) expect(css).toMatch(new RegExp(`^\\.${c} \\{`, "m"));
  });

  it("no pisa ninguna variable de globals.css", () => {
    const deGlobals = variables(leer("src/app/globals.css"));
    expect(deGlobals).toContain("--primario");
    expect([...variables(leer("src/app/marca.css"))].filter((v) => deGlobals.has(v))).toEqual([]);
  });

  it("layout.tsx la carga después de globals.css, que fija el orden de las capas", () => {
    const layout = leer("src/app/layout.tsx");
    expect(layout).toContain('import "./marca.css";');
    expect(layout.indexOf('"./marca.css"')).toBeGreaterThan(layout.indexOf('"./globals.css"'));
  });
});

describe("5B.2 · los colores y las letras de la marca en globals.css", () => {
  const css = leer("src/app/globals.css");
  const bloque = (s: string) => css.match(new RegExp(`(?:^|\\n)${s} \\{([^}]*)\\}`))![1];
  it.each([
    [":root", { "--primario": "#14233f", "--primario-2": "#2b4a7a", "--fondo": "#f4ede1", "--solido": "#fffbf4", "--texto": "#081224", "--texto-2": "#33415a", "--texto-3": "#45526a", "--ok": "#0a5a3e", "--mal": "#9b1c1c", "--aviso": "#6f4600", "--c1": "#2b4a7a", "--c2": "#7a4a30", "--c3": "#9b2c5e", "--c4": "#0e6b4b", "--enfasis": "#274570" }],
    ["\\.dark", { "--primario": "#ffffff", "--primario-2": "#eceff4", "--fondo": "#081224", "--solido": "#0f1d36", "--texto": "#f7f2e8", "--texto-2": "#cdd6e5", "--texto-3": "#afbcd1", "--ok": "#5ee0a5", "--mal": "#ff9a8c", "--aviso": "#f5b544", "--c1": "#e6cda6", "--c2": "#8cc4ff", "--c3": "#ff9fc4", "--c4": "#5ee0a5", "--enfasis": "#e6cda6" }],
  ])("%s trae cada valor", (selector, valores) => {
    for (const [v, color] of Object.entries(valores)) expect(bloque(selector)).toContain(`${v}: ${color};`);
  });
  it("Figtree para el texto y JetBrains Mono (--mono) para el código", () => {
    expect(bloque(":root")).toMatch(/--sans: "Figtree",/);
    expect(css).toContain("--font-mono: var(--mono);");
    expect(css).not.toMatch(/ui-monospace|Menlo/);
  });
});

describe("5B.6 · movimientos de la marca", () => {
  const marca = leer("src/app/marca.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const globals = leer("src/app/globals.css");
  it("las cajas entran subiendo 10 px con la curva de la marca, una cada 0,08 s", () => {
    expect(marca).toContain("--curva: cubic-bezier(.22, 1, .36, 1);");
    // backwards, no both: al acabar no deja la pantalla en una capa propia, que taparía sus ventanas con la cabecera.
    expect(globals).toMatch(/\n\.entra \{ animation: entra \.7s var\(--curva\) backwards; \}/);
    expect(globals).toMatch(/@keyframes entra \{ from \{ opacity: 0; transform: translateY\(10px\); \}/);
    const retrasos = [...marca.matchAll(/\n\.d(\d) \{ animation-delay: ([\d.]+)s; \}/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(retrasos.map(([n]) => n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const [n, s] of retrasos) expect(s).toBeCloseTo(n * 0.08);
  });
  it("las ventanas salen en 0,4 s y .late hace latir el botón", () => {
    expect(globals).toMatch(/\n\.ventana \{[^}]*animation: sube \.4s var\(--curva\) both;/);
    expect(marca).toMatch(/\n\.late \{ animation: late [\d.]+s [^;]*infinite; \}/);
    expect(marca).toMatch(/@keyframes late \{/);
  });
  it("«reducir movimiento» para todo lo que se anima en marca.css, y globals.css el resto de la app", () => {
    const corte = marca.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(corte).toBeGreaterThan(0);
    const parados = marca.slice(corte).match(/\{\s*([^{}]+?) \{ animation: none !important; \}/)?.[1].split(/,\s*/) ?? [];
    const animados = [...marca.slice(0, corte).matchAll(/\n([^\n{}@]+) \{[^{}]*animation: /g)].map((m) => m[1].replace(/:nth-child\(\d\)/, ""));
    expect(new Set(animados)).toEqual(new Set([".fondo > i", ".carga", ".carga::before", ".carga::after", ".late"]));
    for (const s of animados) expect(parados).toContain(s);
    expect(globals).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important;/);
  });
});

describe("el azul de antes de la marca (#2b59d1) ya no está escrito a mano", () => {
  it.each(["src/app/globals.css", "src/app/marca.css", "src/app/onboarding-app.css", ...["EFichaEstilo", "Formacion", "PDescripciones", "InicioEquipoPortada", "CFichaReel"].map((c) => `src/componentes/${c}.tsx`)])("%s", (ruta) => {
    expect(leer(ruta)).not.toMatch(/#2b59d1|43[ _,]+89[ _,]+209/i);
  });
});
