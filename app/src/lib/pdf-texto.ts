// F6-4 · Windows (y Linux): el texto de un PDF sin PDFKit (solo existe en macOS) ni dependencias, como docx-texto.ts.
// Se leen los objetos, se recorren las páginas en orden y se traduce cada letra con la fuente de la página (ToUnicode o
// su codificación). Un PDF escaneado, cifrado o que no se entienda entero → null: mejor sin texto que con letras cambiadas.
// shortcut: solo FlateDecode o sin comprimir (Word, Google Docs, Canva, Pages, Chrome); añadir ASCII85/LZW si llega uno así.
import zlib from "node:zlib";

const MAXIMO_FLUJO = 50 * 1024 * 1024;
const MAXIMO_TEXTO = 5 * 1024 * 1024; // como el maxBuffer de osascript en Mac
const MAXIMA_PROFUNDIDAD = 50;
/** Una letra que no se sabe cuál es (fuentes de iconos). Pocas se quitan; con más de 1 de cada 10, el texto no vale. */
const DESCONOCIDA = "\uFFFD";

class NoSeEntiende extends Error {}
class Ref { constructor(readonly n: number) {} }
class Nombre { constructor(readonly v: string) {} }
class Orden { constructor(readonly v: string) {} }
class Flujo { constructor(readonly dic: Dic, readonly crudo: string) {} }
/** Una cadena del PDF: cada carácter es un byte (0–255). Los números y los demás valores van tal cual. */
type Valor = string | number | boolean | null | Ref | Nombre | Orden | Flujo | Dic | Valor[] | undefined;
type Dic = Map<string, Valor>;
type Matriz = [number, number, number, number, number, number];

const FIN = new Orden("");
const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };

/** Lee valores y órdenes de PDF de un texto latin1. `p` es la posición. */
class Lector {
  constructor(readonly s: string, public p = 0) {}

  private saltar() {
    const re = /(?:[\0\t\n\f\r ]+|%[^\r\n]*)*/y;
    re.lastIndex = this.p;
    re.exec(this.s);
    this.p = re.lastIndex;
  }

  private con(re: RegExp): RegExpExecArray | null {
    re.lastIndex = this.p;
    const m = re.exec(this.s);
    if (m) this.p = re.lastIndex;
    return m;
  }

  valor(profundidad = 0): Valor {
    if (profundidad > MAXIMA_PROFUNDIDAD) throw new NoSeEntiende();
    this.saltar();
    if (this.p >= this.s.length) return FIN;
    const ref = this.con(/(\d+)[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![A-Za-z0-9])/y);
    if (ref) return new Ref(Number(ref[1]));
    const num = this.con(/[+-]?(?:\d+\.?\d*|\.\d+)/y);
    if (num) return Number(num[0]);
    const nombre = this.con(/\/([^\0\t\n\f\r ()<>[\]{}/%]*)/y);
    if (nombre) return new Nombre(nombre[1].replace(/#([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
    if (this.con(/<</y)) {
      const dic: Dic = new Map();
      for (;;) {
        const k = this.valor(profundidad + 1);
        if (k === FIN || (k instanceof Orden && k.v === ">>")) return dic;
        if (k instanceof Nombre) dic.set(k.v, this.valor(profundidad + 1));
      }
    }
    if (this.con(/\[/y)) {
      const lista: Valor[] = [];
      for (;;) {
        const v = this.valor(profundidad + 1);
        if (v === FIN || (v instanceof Orden && v.v === "]")) return lista;
        lista.push(v);
      }
    }
    const hex = this.con(/<([^>]*)>/y);
    if (hex) return (hex[1].replace(/[^0-9a-f]/gi, "").match(/..?/g) ?? []).map((h) => String.fromCharCode(parseInt(h.padEnd(2, "0"), 16))).join("");
    if (this.con(/\(/y)) return this.cadena();
    const palabra = this.con(/>>|[^\0\t\n\f\r ()<>[\]{}/%]+|[\s\S]/y)![0];
    return palabra === "true" ? true : palabra === "false" ? false : palabra === "null" ? null : new Orden(palabra);
  }

  private cadena(): string {
    let salida = "";
    for (let abiertos = 1; this.p < this.s.length; ) {
      const c = this.s[this.p++];
      if (c === "\\") {
        const octal = this.con(/[0-7]{1,3}/y);
        if (octal) salida += String.fromCharCode(parseInt(octal[0], 8) & 255);
        else if (!this.con(/\r\n|\r|\n/y)) {
          const e = this.s[this.p++] ?? "";
          salida += ESCAPES[e] ?? e;
        }
        continue;
      }
      if (c === "(") abiertos++;
      if (c === ")" && --abiertos === 0) break;
      salida += c;
    }
    return salida;
  }
}

const esDic = (v: Valor): v is Dic => v instanceof Map;

class Documento {
  private objetos = new Map<number, Valor>();
  raiz: Valor;

  constructor(s: string) {
    const re = /(?:^|[^\d])(\d+)[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+obj(?![A-Za-z])|\btrailer\b/g;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const l = new Lector(s, re.lastIndex);
      let v = l.valor();
      if (m[1] !== undefined) {
        const inicio = /[\0\t\n\f\r ]*stream(?:\r\n|\n|\r)/y;
        inicio.lastIndex = l.p;
        if (esDic(v) && inicio.test(s)) {
          const desde = inicio.lastIndex;
          const largo = v.get("Length");
          const bien = typeof largo === "number" && /^\s*endstream/.test(s.slice(desde + largo, desde + largo + 20));
          const hasta = bien ? desde + largo : s.indexOf("endstream", desde);
          if (hasta < 0) throw new NoSeEntiende();
          v = new Flujo(v, s.slice(desde, hasta));
          l.p = hasta;
        }
        this.objetos.set(Number(m[1]), v);
      }
      // El catálogo y el cifrado están en «trailer» o, desde PDF 1.5, en el flujo XRef.
      const dic = v instanceof Flujo ? v.dic : v;
      const tipo = v instanceof Flujo ? this.nombre(v.dic.get("Type")) : null;
      if (esDic(dic) && (m[1] === undefined || tipo === "XRef")) {
        if (dic.has("Encrypt")) throw new NoSeEntiende();
        this.raiz = dic.get("Root") ?? this.raiz;
      }
      if (v instanceof Flujo && tipo === "ObjStm") this.sacarObjetos(v); // en el orden del archivo: lo editado después gana
      re.lastIndex = l.p;
    }
  }

  private sacarObjetos(f: Flujo): void {
    const texto = this.contenido(f);
    const cabecera = new Lector(texto);
    const primero = Number(this.ver(f.dic.get("First")));
    const cuantos = Number(this.ver(f.dic.get("N")));
    for (let i = 0; i < cuantos; i++) {
      const n = cabecera.valor(), en = cabecera.valor();
      if (typeof n !== "number" || typeof en !== "number") break;
      this.objetos.set(n, new Lector(texto, primero + en).valor());
    }
  }

  ver(v: Valor): Valor {
    for (let i = 0; v instanceof Ref; i++) {
      if (i > MAXIMA_PROFUNDIDAD) throw new NoSeEntiende();
      v = this.objetos.get(v.n);
    }
    return v;
  }
  dic(v: Valor): Dic {
    const r = this.ver(v);
    return esDic(r) ? r : r instanceof Flujo ? r.dic : new Map();
  }
  lista(v: Valor): Valor[] {
    const r = this.ver(v);
    return Array.isArray(r) ? r : [];
  }
  nombre(v: Valor): string | null {
    const r = this.ver(v);
    return r instanceof Nombre ? r.v : null;
  }

  contenido(f: Flujo): string {
    const filtro = this.ver(f.dic.get("Filter"));
    const filtros = (Array.isArray(filtro) ? filtro : filtro ? [filtro] : []).map((x) => this.nombre(x));
    let datos: Buffer = Buffer.from(f.crudo, "latin1");
    for (const x of filtros) {
      if (x !== "FlateDecode") throw new NoSeEntiende();
      datos = zlib.inflateSync(datos, { maxOutputLength: MAXIMO_FLUJO, finishFlush: zlib.constants.Z_SYNC_FLUSH });
    }
    const p = this.ver(f.dic.get("DecodeParms"));
    if ((Array.isArray(p) ? p : [p]).some((x) => Number(this.ver(this.dic(x).get("Predictor")) ?? 1) > 1)) throw new NoSeEntiende();
    return datos.toString("latin1");
  }

  /** Las páginas en orden, con los recursos heredados de sus carpetas. */
  paginas(): { pagina: Dic; recursos: Valor }[] {
    const salida: { pagina: Dic; recursos: Valor }[] = [];
    const vistos = new Set<Dic>();
    const recorrer = (v: Valor, heredados: Valor, profundidad: number) => {
      const d = this.dic(v);
      if (vistos.has(d) || profundidad > MAXIMA_PROFUNDIDAD) return;
      vistos.add(d);
      const recursos = d.get("Resources") ?? heredados;
      if (d.has("Kids")) for (const k of this.lista(d.get("Kids"))) recorrer(k, recursos, profundidad + 1);
      else salida.push({ pagina: d, recursos });
    };
    recorrer(this.dic(this.raiz).get("Pages"), undefined, 0);
    return salida;
  }
}

// ---------- Fuentes: de los bytes de una cadena a letras y anchos ----------

interface Fuente { letras(bytes: string): { texto: string; ancho: number; espacio: boolean }[] }

const codigo = (bytes: string) => [...bytes].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
const utf16 = (bytes: string) => Buffer.from(bytes, "latin1").swap16().toString("utf16le");

/** La tabla ToUnicode: código → texto. */
function leerToUnicode(cmap: string): Map<number, string> {
  const tabla = new Map<number, string>();
  const l = new Lector(cmap);
  const texto = (v: Valor) => (typeof v === "string" && v.length % 2 === 0 ? utf16(v) : typeof v === "string" ? v : "");
  let pila: Valor[] = [];
  for (let v = l.valor(); v !== FIN; v = l.valor()) {
    if (!(v instanceof Orden)) { pila.push(v); continue; }
    if (v.v === "endbfchar") {
      for (let i = 0; i + 1 < pila.length; i += 2) if (typeof pila[i] === "string") tabla.set(codigo(pila[i] as string), texto(pila[i + 1]));
    } else if (v.v === "endbfrange") {
      for (let i = 0; i + 2 < pila.length; i += 3) {
        const [a, b, destino] = [pila[i], pila[i + 1], pila[i + 2]];
        if (typeof a !== "string" || typeof b !== "string") continue;
        const desde = codigo(a), hasta = Math.min(codigo(b), desde + 0xffff);
        const base = texto(destino);
        for (let n = desde; n <= hasta; n++) {
          if (Array.isArray(destino)) tabla.set(n, texto(destino[n - desde]));
          else if (base) tabla.set(n, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + n - desde));
        }
      }
    }
    pila = [];
  }
  return tabla;
}

const ACENTOS: Record<string, string> = { acute: "\u0301", grave: "\u0300", dieresis: "\u0308", tilde: "\u0303", circumflex: "\u0302", cedilla: "\u0327", ring: "\u030a", caron: "\u030c" };
const SIGNOS: Record<string, string> = {
  space: " ", exclam: "!", quotedbl: '"', numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", parenleft: "(", parenright: ")",
  asterisk: "*", plus: "+", comma: ",", hyphen: "-", period: ".", slash: "/", colon: ":", semicolon: ";", less: "<", equal: "=", greater: ">", question: "?", at: "@",
  bracketleft: "[", backslash: "\\", bracketright: "]", underscore: "_", bar: "|", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", quoteleft: "‘", quoteright: "’", quotedblleft: "“", quotedblright: "”", guillemotleft: "«", guillemotright: "»",
  endash: "–", emdash: "—", bullet: "•", ellipsis: "…", exclamdown: "¡", questiondown: "¿", ordfeminine: "ª", ordmasculine: "º", degree: "°", Euro: "€",
  fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", dotlessi: "ı", periodcentered: "·", trademark: "™", copyright: "©", registered: "®",
};
/** El texto de un nombre de letra («aacute», «uni00F1», «question»); undefined si no se conoce. */
function letraDeNombre(n: string): string | undefined {
  if (/^[A-Za-z]$/.test(n)) return n;
  if (SIGNOS[n]) return SIGNOS[n];
  const uni = /^uni([0-9A-F]{4})$/.exec(n);
  if (uni) return String.fromCharCode(parseInt(uni[1], 16));
  const acento = /^([A-Za-z])([a-z]+)$/.exec(n);
  return acento && ACENTOS[acento[2]] ? (acento[1] + ACENTOS[acento[2]]).normalize("NFC") : undefined;
}

function fuenteDe(doc: Documento, d: Dic): Fuente {
  const flujo = doc.ver(d.get("ToUnicode"));
  const unicode = flujo instanceof Flujo ? leerToUnicode(doc.contenido(flujo)) : null;
  const anchos = new Map<number, number>();

  if (doc.nombre(d.get("Subtype")) === "Type0") {
    // Códigos de 2 bytes (Identity-H, la de casi todos). Con otra codificación o sin ToUnicode no hay forma de saber la letra.
    const tabla = /^Identity-/.test(doc.nombre(d.get("Encoding")) ?? "") ? unicode : null;
    const hija = doc.dic(doc.lista(d.get("DescendantFonts"))[0]);
    const normal = Number(doc.ver(hija.get("DW")) ?? 1000);
    const w = doc.lista(hija.get("W")).map((x) => doc.ver(x));
    for (let i = 0; i + 1 < w.length; ) {
      const desde = Number(w[i]), segundo = w[i + 1];
      if (Array.isArray(segundo)) { segundo.forEach((x, k) => anchos.set(desde + k, Number(doc.ver(x)))); i += 2; }
      else { for (let n = desde; n <= Math.min(Number(segundo), 0xffff); n++) anchos.set(n, Number(w[i + 2])); i += 3; }
    }
    return {
      letras: (bytes) => (bytes.match(/[\s\S]{2}/g) ?? []).map((par) => {
        const n = codigo(par);
        return { texto: tabla?.get(n) ?? DESCONOCIDA, ancho: (anchos.get(n) ?? normal) / 1000, espacio: false };
      }),
    };
  }

  const cod = doc.ver(d.get("Encoding"));
  const base = cod instanceof Nombre ? cod.v : doc.nombre(doc.dic(cod).get("BaseEncoding"));
  const decodificador = new TextDecoder(base === "MacRomanEncoding" ? "macintosh" : "windows-1252");
  const distintas = new Map<number, string | undefined>();
  let n = 0;
  for (const x of doc.lista(doc.dic(cod).get("Differences")).map((y) => doc.ver(y))) {
    if (typeof x === "number") n = x;
    else if (x instanceof Nombre) distintas.set(n++, letraDeNombre(x.v));
  }
  const primero = Number(doc.ver(d.get("FirstChar")) ?? 0);
  doc.lista(d.get("Widths")).forEach((x, i) => anchos.set(primero + i, Number(doc.ver(x))));
  // Type3 mide sus letras con su propia matriz; las demás, en milésimas.
  const escala = doc.nombre(d.get("Subtype")) === "Type3" ? Math.abs(Number(doc.ver(doc.lista(d.get("FontMatrix"))[0]) ?? 0.001)) : 0.001;
  return {
    letras: (bytes) => [...bytes].map((c) => {
      const k = c.charCodeAt(0);
      const texto = unicode?.get(k) ?? (distintas.has(k) ? (distintas.get(k) ?? DESCONOCIDA) : decodificador.decode(Uint8Array.of(k)));
      return { texto, ancho: (anchos.get(k) ?? 500) * escala, espacio: k === 32 };
    }),
  };
}

// ---------- Contenido de la página: órdenes de texto con su posición ----------

const por = (a: Matriz, b: Matriz): Matriz => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const IGUAL: Matriz = [1, 0, 0, 1, 0, 0];

class Hoja {
  texto = "";
  private fuentes = new Map<Dic, Fuente>();
  /** Dónde acabó la última letra y en qué dirección va la línea. */
  private fin: { x: number; y: number; dx: number; dy: number } | null = null;
  constructor(private doc: Documento) {}

  pintar(contenido: string, recursos: Valor, inicial: Matriz, profundidad = 0): void {
    if (profundidad > 10) return;
    const doc = this.doc;
    let e = { ctm: inicial, fuente: null as Fuente | null, tam: 0, entreLetras: 0, entrePalabras: 0, ancho: 1, interlinea: 0 };
    const guardados: (typeof e)[] = [];
    let tm = IGUAL, linea = IGUAL;
    let pila: Valor[] = [];
    const num = (i: number) => (typeof pila[i] === "number" ? (pila[i] as number) : 0);
    const matriz = (): Matriz => [num(0), num(1), num(2), num(3), num(4), num(5)];
    const mover = (x: number, y: number) => { tm = linea = por([1, 0, 0, 1, x, y], linea); };
    const correr = (x: number) => { tm = por([1, 0, 0, 1, x * e.ancho, 0], tm); };
    const escribir = (v: Valor) => {
      if (typeof v !== "string" || !e.fuente) return;
      for (const l of e.fuente.letras(v)) {
        const m = por(tm, e.ctm);
        this.letra(l.texto, m, e.tam);
        correr(l.ancho * e.tam + e.entreLetras + (l.espacio ? e.entrePalabras : 0));
        const f = por(tm, e.ctm);
        if (l.texto) this.fin = { x: f[4], y: f[5], dx: m[0], dy: m[1] };
      }
    };
    const lector = new Lector(contenido);
    for (let v = lector.valor(); v !== FIN; v = lector.valor()) {
      if (!(v instanceof Orden)) { pila.push(v); continue; }
      switch (v.v) {
        case "q": guardados.push({ ...e }); break;
        case "Q": e = guardados.pop() ?? e; break;
        case "cm": e.ctm = por(matriz(), e.ctm); break;
        case "BT": tm = linea = IGUAL; break;
        case "Tf": {
          const f = pila[0] instanceof Nombre ? doc.ver(doc.dic(doc.dic(recursos).get("Font")).get(pila[0].v)) : null;
          if (esDic(f ?? null)) {
            const dic = f as Dic;
            if (!this.fuentes.has(dic)) this.fuentes.set(dic, fuenteDe(doc, dic));
            e.fuente = this.fuentes.get(dic)!;
          }
          e.tam = num(1);
          break;
        }
        case "Tc": e.entreLetras = num(0); break;
        case "Tw": e.entrePalabras = num(0); break;
        case "Tz": e.ancho = num(0) / 100; break;
        case "TL": e.interlinea = num(0); break;
        case "Td": mover(num(0), num(1)); break;
        case "TD": e.interlinea = -num(1); mover(num(0), num(1)); break;
        case "Tm": tm = linea = matriz(); break;
        case "T*": mover(0, -e.interlinea); break;
        case "Tj": escribir(pila[0]); break;
        case "'": mover(0, -e.interlinea); escribir(pila[0]); break;
        case '"': e.entrePalabras = num(0); e.entreLetras = num(1); mover(0, -e.interlinea); escribir(pila[2]); break;
        case "TJ":
          for (const x of Array.isArray(pila[0]) ? pila[0] : []) {
            if (typeof x === "number") correr((-x / 1000) * e.tam);
            else escribir(x);
          }
          break;
        case "Do": {
          const f = pila[0] instanceof Nombre ? doc.ver(doc.dic(doc.dic(recursos).get("XObject")).get(pila[0].v)) : null;
          if (f instanceof Flujo && doc.nombre(f.dic.get("Subtype")) === "Form") {
            const m = doc.lista(f.dic.get("Matrix")).map((x) => Number(doc.ver(x)));
            this.pintar(doc.contenido(f), f.dic.get("Resources") ?? recursos, m.length === 6 ? por(m as Matriz, e.ctm) : e.ctm, profundidad + 1);
          }
          break;
        }
        case "ID": { // imagen dentro del contenido: sus bytes no son órdenes
          const fin = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
          fin.lastIndex = lector.p;
          lector.p = fin.exec(contenido) ? fin.lastIndex : contenido.length;
          break;
        }
      }
      pila = [];
    }
  }

  /** Añade una letra; si está en otra línea va un salto y si hay un hueco, un espacio. */
  private letra(texto: string, m: Matriz, tam: number): void {
    if (!texto) return;
    if (this.fin) {
      const largo = Math.hypot(this.fin.dx, this.fin.dy) || 1;
      const alto = Math.abs(tam) * largo || 1;
      const x = m[4] - this.fin.x, y = m[5] - this.fin.y;
      const avance = (x * this.fin.dx + y * this.fin.dy) / largo;
      const salto = Math.abs(y * this.fin.dx - x * this.fin.dy) / largo;
      if (salto > alto * 0.5 || avance < -alto) this.texto += "\n";
      else if (avance > alto * 0.2 && !/\s$/.test(this.texto) && !/^\s/.test(texto)) this.texto += " ";
    }
    this.texto += texto;
    if (this.texto.length > MAXIMO_TEXTO) throw new NoSeEntiende();
  }
}

/** Texto de un PDF (en memoria); null si está escaneado, cifrado, dañado o usa algo que este lector no entiende. */
export function textoDePdfSinPdfkit(pdf: Buffer): string | null {
  try {
    const doc = new Documento(pdf.toString("latin1"));
    const paginas: string[] = [];
    for (const { pagina, recursos } of doc.paginas()) {
      const c = doc.ver(pagina.get("Contents"));
      const contenido = (Array.isArray(c) ? c.map((x) => doc.ver(x)) : [c]).map((x) => (x instanceof Flujo ? doc.contenido(x) : "")).join("\n");
      const hoja = new Hoja(doc);
      hoja.pintar(contenido, recursos, IGUAL);
      paginas.push(hoja.texto);
    }
    const leido = paginas.join("\n");
    const texto = leido.replace(/[\0\uFFFD]/g, "").replace(/[ \t]+$/gm, "").trim();
    const letras = leido.replace(/\s/g, "").length;
    const desconocidas = leido.split(DESCONOCIDA).length - 1;
    return texto && leido.length <= MAXIMO_TEXTO && desconocidas <= letras / 10 ? texto : null;
  } catch {
    return null;
  }
}
