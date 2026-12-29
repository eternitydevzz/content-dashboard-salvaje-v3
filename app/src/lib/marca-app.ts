// 5B.8 · La marca que enseña la app: la del cliente (nombre, logo y color de «Mi marca») o, sin ella, la de Salvaje.
// Sin "use client" ni imports: la usan el servidor (layout.tsx, rutas), los textos ({app}) y las pantallas.
export interface MarcaApp {
  nombre: string;
  logo: string;
  color: string;
  /** El cliente ha puesto logo o color: se quita la bandera. Solo con el nombre, se queda el fondo de Salvaje. */
  propia: boolean;
  /** D.8 · Dirección de su imagen de fondo, o null. Va aparte de `propia`: solo con el fondo, los colores y el logo siguen siendo los de Salvaje. */
  fondo: string | null;
}

export const MARCA_MAESTRIA: MarcaApp = { nombre: "Salvaje Central", logo: "/marca/logo.png", color: "#14233f", propia: false, fondo: null };
/** 5B.9 · Firma fija, igual en los dos idiomas: ni es un texto de i18n ni la cambia la marca del cliente. */
export const FIRMA = "by Salvaje";
/** El nombre con el que se crea la marca de una cuenta nueva (sesion): no lo ha puesto el cliente. El de Salvaje, por los datos traídos de aquella app. */
const NOMBRES_DE_SERIE = ["Salvaje", "Maestria"];
/** El de la app y el de sus vídeos («Colores de Salvaje», el primero del onboarding): guardarlos no hace propia la marca. */
const COLORES_DE_SERIE = ["#14233f", "#f5b544"];
const HEX = /^#[0-9a-f]{6}$/i;
/** Solo la ruta de esta app: nada de internet ni nada que rompa el url("…"). */
const fondoValido = (f: unknown) => (typeof f === "string" && /^\/api\/marca\/fondo\?v=\w+$/.test(f) ? f : null);

/** Lo que el cliente ha escrito como nombre de su marca: el de serie de una cuenta nueva cuenta como vacío. */
export function nombrePuesto(nombre: string | null | undefined): string {
  const n = nombre?.trim() ?? "";
  return NOMBRES_DE_SERIE.includes(n) ? "" : n;
}

export function marcaApp(p: { nombre: string | null; tiene_logo: boolean; color: string | null; fondo?: string | null } | null): MarcaApp {
  const color = p?.color && HEX.test(p.color) && !COLORES_DE_SERIE.includes(p.color.toLowerCase()) ? p.color : null;
  return {
    nombre: nombrePuesto(p?.nombre) || MARCA_MAESTRIA.nombre,
    logo: p?.tiene_logo ? "/api/marca/logo" : MARCA_MAESTRIA.logo,
    color: color ?? MARCA_MAESTRIA.color,
    propia: !!color || !!p?.tiene_logo,
    fondo: fondoValido(p?.fondo),
  };
}

const canales = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Luminancia relativa (WCAG). */
function luminancia(c: string): number {
  const [r, g, b] = canales(c).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Blanco o negro, el que más contraste dé sobre `color` (siempre 4,58:1 o más). */
export function textoSobre(color: string): "#ffffff" | "#000000" {
  const l = luminancia(color);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

/** Luminancia a la que se llevan las luces del fondo: la que deja leer los grises en los dos temas. */
const CLARIDAD_LUZ = 0.1836;

/** El color con una claridad fija, para las luces del fondo: ni un amarillo ni un negro estropean el texto de encima. */
export function luzDe(color: string): string {
  const meta = CLARIDAD_LUZ;
  const hacia = luminancia(color) > meta ? 0 : 255;
  const mezcla = (k: number) => "#" + canales(color).map((c) => Math.round(c + (hacia - c) * k).toString(16).padStart(2, "0")).join("");
  let [a, b] = [0, 1];
  for (let i = 0; i < 10; i++) {
    const k = (a + b) / 2;
    if (luminancia(mezcla(k)) > meta === (hacia === 0)) a = k;
    else b = k;
  }
  return mezcla(b);
}

/** Variables que la marca pone en <html>. Las de Salvaje ya están en globals.css: sin color propio no se toca ninguna de color. */
export function variablesMarca(m: MarcaApp): Record<string, string> {
  return {
    ...(m.logo !== MARCA_MAESTRIA.logo ? { "--logo": `url("${m.logo}")` } : {}),
    ...(m.color !== MARCA_MAESTRIA.color ? { "--primario": m.color, "--sobre-primario": textoSobre(m.color), "--luz": luzDe(m.color) } : {}),
    ...(m.fondo ? { "--bandera": `url("${m.fondo}")` } : {}),
  };
}

export const CLAVE_MARCA = "mclips_marca";
/** En <html>: con marca propia (marca.css quita la bandera) y mientras React no pinta aún el nombre y el logo guardados. */
export const ATRIBUTO_PROPIA = "data-marca-propia";
/** En <html>: hay fondo propio y --bandera lleva su imagen (Fondo.tsx). */
export const ATRIBUTO_FONDO = "data-fondo-propio";
export const ATRIBUTO_MARCA_PENDIENTE = "data-marca-pendiente";
const VARIABLES = ["--logo", "--primario", "--sobre-primario", "--luz", "--bandera"];

export function aplicarMarca(raiz: HTMLElement, m: MarcaApp): void {
  const vars = variablesMarca(m);
  for (const v of VARIABLES) {
    if (vars[v]) raiz.style.setProperty(v, vars[v]);
    else raiz.style.removeProperty(v);
  }
  raiz.toggleAttribute(ATRIBUTO_PROPIA, m.propia);
  raiz.toggleAttribute(ATRIBUTO_FONDO, !!m.fondo);
}

export function guardarMarcaApp(almacen: Pick<Storage, "setItem">, m: MarcaApp): void {
  try {
    almacen.setItem(CLAVE_MARCA, JSON.stringify({ ...m, vars: variablesMarca(m) }));
  } catch {
    // Sin almacén (modo privado estricto): vale para esta visita.
  }
}

/** La marca guardada en este navegador, o la de Salvaje si no hay o no se entiende. */
export function leerMarcaApp(almacen: Pick<Storage, "getItem"> | null | undefined): MarcaApp {
  try {
    const m = JSON.parse(almacen?.getItem(CLAVE_MARCA) ?? "null");
    if (typeof m?.nombre === "string" && typeof m.logo === "string" && HEX.test(m.color) && typeof m.propia === "boolean") {
      return { nombre: m.nombre, logo: m.logo, color: m.color, propia: m.propia, fondo: fondoValido(m.fondo) };
    }
  } catch {
    // datos rotos o sin permiso para leer
  }
  return MARCA_MAESTRIA;
}

/** En el <head>, como SCRIPT_TEMA: color y fondo antes de pintar, y el nombre y el logo tapados hasta que React pinta los guardados (3 s como mucho). */
export const SCRIPT_MARCA = `(function(){try{var m=JSON.parse(localStorage.getItem(${JSON.stringify(CLAVE_MARCA)}));if(!m||typeof m.nombre!=="string"||typeof m.logo!=="string"||!/^#[0-9a-f]{6}$/i.test(m.color)||typeof m.propia!=="boolean"||!m.vars)return;var r=document.documentElement;${JSON.stringify(VARIABLES)}.forEach(function(v){if(typeof m.vars[v]==="string")r.style.setProperty(v,m.vars[v])});if(m.propia)r.setAttribute(${JSON.stringify(ATRIBUTO_PROPIA)},"");if(m.fondo)r.setAttribute(${JSON.stringify(ATRIBUTO_FONDO)},"");r.setAttribute(${JSON.stringify(ATRIBUTO_MARCA_PENDIENTE)},"");setTimeout(function(){r.removeAttribute(${JSON.stringify(ATRIBUTO_MARCA_PENDIENTE)})},3000)}catch(e){}})()`;
