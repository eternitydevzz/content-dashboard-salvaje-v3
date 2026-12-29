"use client";
// Marco de la app (D.7, como docs/maqueta-nueva.html): con sesión, menú lateral flotante (5B.4) + barra de arriba
// (buscador, tema, avisos y ayuda); por debajo de 1024 px el menú va en un cajón que abre ☰. Sin sesión, solo una barra con el logo, el idioma y el tema.
import { Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CircleHelp, LogOut, Menu, Settings, X } from "lucide-react";
import { MascotaMaestro } from "./Maestro";
import { llamar } from "@/lib/llamar";
import { ZONA_APP } from "@/lib/fechas";
import type { ClaveTexto, IdiomaInterfaz } from "@/i18n/textos";
import { SelectorIdioma, useIdioma } from "./Idioma";
import { BotonTema } from "./Tema";
import { Campana } from "./Campana";
import { AJUSTES, GRUPOS_NAVEGACION, NAVEGACION, SUELTOS, entradaDelMenu, enlaceActivo, tituloDocumento, type EnlaceNav, type GrupoNav } from "./navegacion";
import { menuDe, pantallasDe, sinMontar } from "./navegacion-v2";
import { OnboardingV2 } from "./OnboardingV2";
import { Buscador } from "./Buscador";
import { SelectorCliente } from "./EqClientes";
import { FIRMA, MARCA_MAESTRIA, marcaApp, type MarcaApp } from "@/lib/marca-app";
import { ROLES, type Rol } from "@/lib/central/tipos";
import { puede } from "@/lib/permisos";

/** Aviso de Mi marca a la cabecera para que vuelva a pedir el logo al subirlo o quitarlo (regla 23) y el nombre al guardarlo (FR-006). */
export const EVENTO_LOGO = "mclips:logo";
const LOGO_MAESTRIA = "/maestria-m.png";
/** Aviso del onboarding a la cabecera al entrar o recuperar el acceso: vuelve a leer la sesión y el nombre sin cambiar de pantalla. */
export const EVENTO_SESION = "mclips:sesion";
/** H21 (FR-038): aviso de Logs al marcar un error como arreglado, para que el número de la campana baje sin cambiar de pantalla. */
export const EVENTO_ERRORES = "mclips:errores";
/** D.6: el botón de ayuda pide abrir el recorrido guiado. Quien lo escuche pone `data-recorrido` en <html>: sin él, el botón no se ve (globals.css). */
export const EVENTO_RECORRIDO = "mclips:recorrido";
export function avisarSesion(): void {
  window.dispatchEvent(new Event(EVENTO_SESION));
}

/**
 * U1 (V2-FR-006): marca «has entrado sin red» (POST /api/sesion con `sin_red: true`). Va en sessionStorage, como el aviso
 * de la meta: dura lo que la sesión del navegador; entrar con red o «Salir» la quitan.
 */
export const CLAVE_ENTRADA_SIN_RED = "mclips.entrada_sin_red";
interface AlmacenSesion {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export function anotarEntradaSinRed(almacen: AlmacenSesion, sinRed: boolean): void {
  try {
    if (sinRed) almacen.setItem(CLAVE_ENTRADA_SIN_RED, "1");
    else almacen.removeItem(CLAVE_ENTRADA_SIN_RED);
  } catch {
    /* sin sessionStorage (modo privado estricto): no hay aviso */
  }
}
function leerEntradaSinRed(): boolean {
  try {
    return window.sessionStorage.getItem(CLAVE_ENTRADA_SIN_RED) === "1";
  } catch {
    return false;
  }
}

/** U1: aviso discreto bajo la cabecera tras entrar sin red. Se vuelve a leer cuando el formulario avisa de la sesión. */
function AvisoEntradaSinRed() {
  const { t } = useIdioma();
  const [sinRed, setSinRed] = useState(false);
  useEffect(() => {
    const leer = () => setSinRed(leerEntradaSinRed());
    leer();
    window.addEventListener(EVENTO_SESION, leer);
    return () => window.removeEventListener(EVENTO_SESION, leer);
  }, []);
  if (!sinRed) return null;
  return (
    <p role="status" data-entrada-sin-red className="aviso-caja info">
      {t("v2.e1.entrada_sin_red")}
    </p>
  );
}

/**
 * La marca del cliente (GET /api/marca/publica, regla 39, sin sesión), o null si no se sabe: se queda la que había. El logo lleva
 * `?v=` para que el navegador no reutilice el anterior, y solo se pide si lo tiene (sin logo da 404 y ensucia la consola, A3).
 */
export async function pedirMarcaApp(): Promise<MarcaApp | null> {
  const r = await llamar<{ nombre?: unknown; tiene_logo?: unknown; color?: unknown }>("/api/marca/publica");
  if (r.error) return null;
  const { nombre, tiene_logo, color } = r.datos;
  const m = marcaApp({ nombre: typeof nombre === "string" ? nombre : null, tiene_logo: tiene_logo === true, color: typeof color === "string" ? color : null });
  return tiene_logo === true ? { ...m, logo: `${m.logo}?v=${Date.now()}` } : m;
}

/**
 * Logo de la marca (reglas 23 y 39) y quien pone la marca en toda la app (5B.8): la pide al cambiar de pantalla o al avisar Mi marca.
 * El logo se precarga aparte para no pintar nunca una imagen rota; si no carga, se queda el de Maestria.
 */
function LogoMarca({ ruta }: { ruta: string }) {
  const { marca, ponerMarca } = useIdioma();
  const [aviso, setAviso] = useState(0);
  useEffect(() => {
    const f = () => setAviso((n) => n + 1);
    window.addEventListener(EVENTO_LOGO, f);
    return () => window.removeEventListener(EVENTO_LOGO, f);
  }, []);
  useEffect(() => {
    let vivo = true;
    void pedirMarcaApp().then((m) => {
      if (!vivo || !m) return;
      if (m.logo === MARCA_MAESTRIA.logo) return ponerMarca(m);
      const img = new window.Image();
      img.onload = () => vivo && ponerMarca(m);
      img.onerror = () => vivo && ponerMarca({ ...m, logo: MARCA_MAESTRIA.logo });
      img.src = m.logo;
    });
    return () => {
      vivo = false;
    };
  }, [ruta, aviso, ponerMarca]);
  // El de Maestria (F0): la M blanca sobre el cuadro azul de la maqueta (clase logo-maestria en globals.css).
  if (marca.logo === MARCA_MAESTRIA.logo) return <LogoMaestria className="h-10 w-10" />;
  return <LogoPropio src={marca.logo} className="h-10 w-10" onError={() => ponerMarca({ ...marca, logo: MARCA_MAESTRIA.logo }, false)} />;
}

/** Logo por defecto de Maestria (F0): la M blanca sobre el cuadro azul degradado de docs/maqueta-v1.html (clase logo-maestria). */
export function LogoMaestria({ className = "", etiqueta }: { className?: string; etiqueta?: string }) {
  return (
    <span className={`logo-maestria ${className}`}>
      <img src={LOGO_MAESTRIA} alt={etiqueta ?? ""} width={255} height={185} />
    </span>
  );
}

/**
 * Tono del recuadro del logo propio (diseño 2026-12-18-logo-sin-placa-blanca): «fondo» si el logo trae su propio fondo (el recuadro
 * toma el color de su borde y el logo lo llena), «claro» si es claro sobre transparente (recuadro marino) y «oscuro» en el resto
 * (recuadro teñido de su color). Nunca una placa blanca.
 */
export type TonoLogo = "fondo" | "oscuro" | "claro";

/** Canal sRGB (0-255) a lineal, como la luminancia relativa de WCAG. */
const lineal = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const luminancia = ([r, g, b]: number[]) => 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
const contraste = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const hexDe = (r: number, g: number, b: number) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();

/**
 * Tono y color de un logo a partir de sus píxeles RGBA de `lado`×`lado`: cuentan solo los visibles (alfa ≥ 50 %); si casi no hay
 * transparencia (≥ 90 %), «fondo» con el color medio del borde visible; si no, el tono cuyo recuadro contrasta más con la
 * luminancia media («oscuro»: tinte de su color; «claro»: marino), con el color medio de lo visible. Sin nada visible: «oscuro» sin color (el recuadro usa el primario).
 */
export function tonoDeLogo(pixeles: Uint8ClampedArray, lado = 24): { tono: TonoLogo; color: string | null } {
  const total = Math.floor(pixeles.length / 4);
  let visibles = 0, lum = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    if (pixeles[o + 3] < 128) continue;
    visibles++;
    r += pixeles[o]; g += pixeles[o + 1]; b += pixeles[o + 2];
    lum += luminancia([pixeles[o], pixeles[o + 1], pixeles[o + 2]]);
  }
  if (visibles === 0) return { tono: "oscuro", color: null };
  if (visibles >= total * 0.9 && total === lado * lado) {
    let n = 0, br = 0, bg = 0, bb = 0;
    for (let i = 0; i < total; i++) {
      const x = i % lado, y = Math.floor(i / lado);
      // Las esquinas transparentes (canvas: 0,0,0,0) no cuentan: oscurecerían el color.
      if ((x !== 0 && y !== 0 && x !== lado - 1 && y !== lado - 1) || pixeles[i * 4 + 3] < 128) continue;
      n++; br += pixeles[i * 4]; bg += pixeles[i * 4 + 1]; bb += pixeles[i * 4 + 2];
    }
    return { tono: "fondo", color: n ? hexDe(br / n, bg / n, bb / n) : hexDe(r / visibles, g / visibles, b / visibles) };
  }
  const medio = [r / visibles, g / visibles, b / visibles];
  // El recuadro con más contraste en su peor extremo (globals.css): el tinte al 38 % con blanco («oscuro») o #1c2e6a («claro»).
  const l = lum / visibles;
  const tinte = luminancia(medio.map((c) => c * 0.38 + 255 * 0.62));
  const tono = contraste(l, tinte) >= contraste(l, luminancia([0x1c, 0x2e, 0x6a])) ? "oscuro" : "claro";
  return { tono, color: hexDe(medio[0], medio[1], medio[2]) };
}

type MedidaLogo = ReturnType<typeof tonoDeLogo>;
const SIN_MEDIDA: MedidaLogo = { tono: "oscuro", color: null };

/** Mide el logo ya cargado en un canvas de 24×24 (mismo origen: no queda contaminado); si algo falla, tono oscuro sin color. */
function medirLogo(img: HTMLImageElement): MedidaLogo {
  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 24;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    if (!ctx || !img.naturalWidth) return SIN_MEDIDA;
    ctx.drawImage(img, 0, 0, 24, 24);
    return tonoDeLogo(ctx.getImageData(0, 0, 24, 24).data);
  } catch {
    return SIN_MEDIDA;
  }
}

/**
 * Logo propio de la marca: llena su recuadro redondeado (.logo-propio en globals.css), como el de Maestria, sin placa blanca, sin
 * deformarlo, recortarlo ni recolorearlo. Lo usan la barra lateral, Mi marca, la entrada y la bienvenida.
 */
export function LogoPropio({ src, className = "", alt = "", onError }: { src: string; className?: string; alt?: string; onError?: () => void }) {
  const [medida, setMedida] = useState<{ src: string } & MedidaLogo>();
  const ref = useRef<HTMLImageElement>(null);
  // Si la imagen ya venía cargada (caché) antes de enganchar onLoad, se mide igual.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth) setMedida({ src, ...medirLogo(img) });
  }, [src]);
  const { tono, color } = medida?.src === src ? medida : SIN_MEDIDA;
  return (
    <span className={`logo-propio ${className}`.trim()} data-tono={tono} style={color ? ({ "--logo-color": color } as CSSProperties) : undefined}>
      {/* lazy, como hacía next/image: sin él React 19 añade un <link rel="preload"> al pintarlo en el servidor. */}
      <img ref={ref} src={src} alt={alt} loading="lazy" onLoad={(e) => setMedida({ src, ...medirLogo(e.currentTarget) })} onError={onError} />
    </span>
  );
}

/** Lo que el marco necesita saber: si hay sesión (barra lateral y «Salir»), el nombre de la marca (FR-006), el email y los errores (campana). */
export interface EstadoCabecera {
  sesion: boolean;
  /** `marca.nombre` de GET /api/marca (o de GET /api/marca/publica sin sesión, regla 39); null sin cuenta o si falla: se enseña el nombre de la app. */
  nombre: string | null;
  /** `persona.email` de GET /api/sesion (tarjeta de abajo de la barra lateral); null sin sesión. */
  email: string | null;
  /** Errores sin arreglar (GET /api/errores?estado=pendientes); en modo local los enseña la campana; 0 si falla. */
  errores: number;
  /** Modo central (v2): el rol en el cliente elegido (GET /api/sesion); con él la barra pinta menuDe(rol). Sin él, la de la v1. */
  rol?: Rol;
  /** Modo central (GET /api/sesion `modo`), con o sin rol todavía: en modo local, las pantallas solo del central no se montan (L17). */
  central?: boolean;
  /** D1: nombre de la persona del central (`nombre` de GET /api/sesion), para «Buenas tardes, <nombre>» en Inicio. Sin él, solo el saludo. */
  quien?: string;
  /** F4-3: /api/sesion no contestó: no se sabe si hay sesión. */
  sin_respuesta?: boolean;
}

export async function cargarEstadoCabecera(): Promise<EstadoCabecera> {
  const s = await llamar<{ hay_cuenta: boolean; sesion_abierta: boolean; persona?: { email?: unknown } | null; modo?: unknown; rol?: unknown; nombre?: unknown }>(
    "/api/sesion",
  );
  // F4-3: no saber si hay sesión (sin red, 5xx) no es no tenerla: el menú se queda como estaba y se reintenta.
  if (s.error) return { sesion: false, nombre: null, email: null, errores: 0, sin_respuesta: true };
  if (!s.datos.sesion_abierta && !s.datos.hay_cuenta) return { sesion: false, nombre: null, email: null, errores: 0 };
  // Sin sesión, el nombre sale de GET /api/marca/publica (regla 39), que no pide sesión.
  const sesion = s.datos.sesion_abierta;
  const central = s.datos.modo === "central";
  const rol = sesion && central && ROLES.includes(s.datos.rol as Rol) ? (s.datos.rol as Rol) : undefined;
  // En modo central, /api/errores solo responde a quien tiene `ver_logs`: sin él daría 403 en cada carga.
  const pideErrores = sesion && (!central || puede(rol ?? null, "ver_logs"));
  const [m, e] = await Promise.all([
    llamar<{ nombre?: string | null }>(sesion ? "/api/marca" : "/api/marca/publica"),
    pideErrores ? llamar<{ errores?: unknown }>("/api/errores?estado=pendientes") : null,
  ]);
  const nombre = !m.error && typeof m.datos.nombre === "string" && m.datos.nombre.trim() ? m.datos.nombre.trim() : null;
  const email = sesion && typeof s.datos.persona?.email === "string" ? s.datos.persona.email : null;
  const errores = e && !e.error && Array.isArray(e.datos.errores) ? e.datos.errores.length : 0;
  const quien = sesion && s.datos.modo === "central" && typeof s.datos.nombre === "string" && s.datos.nombre.trim() ? s.datos.nombre.trim() : undefined;
  return { sesion, nombre, email, errores, ...(central ? { central } : {}), ...(rol ? { rol } : {}), ...(quien ? { quien } : {}) };
}

/** Repaso visual A5: el enlace activo del menú lateral se ve entero (el menú se desplaza lo justo; la página no se mueve). */
export function verEnlaceActivo(nav: HTMLElement | null): void {
  const a = nav?.querySelector<HTMLElement>("a.on");
  if (!nav || !a) return;
  const n = nav.getBoundingClientRect();
  const r = a.getBoundingClientRect();
  if (r.bottom > n.bottom) nav.scrollTop += r.bottom - n.bottom;
  else if (r.top < n.top) nav.scrollTop -= n.top - r.top;
}

/**
 * Dónde se queda el menú lateral al cambiar de pantalla. C3: el menú del rol (v2, modo central) se queda arriba como en
 * docs/maqueta-v2.html, para que «Inicio» se vea siempre (aunque el activo, p. ej. «Ajustes», quede por debajo); como el <nav>
 * no se vuelve a montar entre pantallas, hay que devolverlo arriba. El de la v1 (modo local) enseña el activo (A5).
 */
export function colocarMenu(nav: HTMLElement | null, menuDelRol: boolean): void {
  if (!nav) return;
  if (menuDelRol) nav.scrollTop = 0;
  else verEnlaceActivo(nav);
}

/** Botón «Salir» (A4): DELETE /api/sesion y a /bienvenida. Solo se pinta con la sesión abierta. */
function BotonSalir() {
  const { t } = useIdioma();
  const [saliendo, setSaliendo] = useState(false);
  const [fallo, setFallo] = useState(false);

  return (
    <>
      <button
        type="button"
        className="ic"
        aria-label={t("app.salir")}
        title={t("app.salir")}
        disabled={saliendo}
        onClick={async () => {
          setSaliendo(true);
          setFallo(false);
          const r = await llamar("/api/sesion", { metodo: "DELETE" });
          if (r.error) {
            setSaliendo(false);
            return setFallo(true);
          }
          anotarEntradaSinRed(window.sessionStorage, false);
          // Recarga completa: ninguna pantalla se queda con datos de la sesión cerrada.
          window.location.assign("/bienvenida");
        }}
      >
        <LogOut />
      </button>
      {fallo && <span role="alert" className="chip mal basis-full !whitespace-normal">{t("g.salir_fallo")}</span>}
    </>
  );
}

/**
 * E1: tarjeta «yo» del pie de la barra lateral (docs/maqueta-v2.html): avatar con la inicial, el nombre de la persona y, debajo,
 * su rol; con Ajustes y Salir. En modo central sin nombre, el email con el rol; en modo local, el email, como antes.
 * El selector de idioma sigue debajo (no hay otro sitio con él cuando hay sesión).
 */
function TarjetaYo({ estado, nombreMarca }: { estado: EstadoCabecera; nombreMarca: string }) {
  const { t } = useIdioma();
  const quien = estado.quien ?? estado.email;
  return (
    <div className="yo">
      <div className="ava" aria-hidden="true">{(quien ?? nombreMarca).charAt(0).toUpperCase()}</div>
      <span className="txt min-w-0 flex-1 leading-tight">
        {quien && (
          <b className={`block ${estado.quien ? "truncate" : "break-all"}`} title={estado.email ?? quien}>
            {quien}
          </b>
        )}
        {estado.rol && <small className="block">{t(`v2.f2.rol.${estado.rol}`)}</small>}
      </span>
      <Link href="/ajustes" className="ic" aria-label={t("nav.ajustes")} title={t("nav.ajustes")}>
        <Settings />
      </Link>
      <BotonSalir />
      <span className="basis-full" aria-hidden="true" />
      <span className="idioma-yo">
        <SelectorIdioma compacto />
      </span>
    </div>
  );
}

/** El menú por bloques: lo suelto de arriba y los grupos (Ajustes va aparte, al final). Sin rol (modo local), el de navegacion.ts. */
function bloquesDe(rol: Rol | undefined): { sueltos: EnlaceNav[]; grupos: GrupoNav[] } {
  if (!rol) return { sueltos: SUELTOS, grupos: GRUPOS_NAVEGACION };
  const sueltos: EnlaceNav[] = [];
  const grupos: GrupoNav[] = [];
  for (const i of menuDe(rol)) {
    if ("grupo" in i) grupos.push({ clave: i.grupo, enlaces: [] });
    else if (i.href !== AJUSTES.href) (grupos.at(-1)?.enlaces ?? sueltos).push(i);
  }
  return { sueltos, grupos };
}

function MenuLateral({ rol, activo }: { rol?: Rol; activo: string | null }) {
  const { t } = useIdioma();
  const { sueltos, grupos } = bloquesDe(rol);
  const enlace = (e: EnlaceNav) => <EnlaceLateral key={e.href} e={e} activo={activo === e.href} />;
  return (
    <>
      {sueltos.map(enlace)}
      {grupos.map((g) => (
        <div key={g.clave} role="group" aria-labelledby={`grupo-${g.clave}`}>
          <p id={`grupo-${g.clave}`} className="grupo">{t(g.clave)}</p>
          {g.enlaces.map(enlace)}
        </div>
      ))}
      <div className="m-pie" aria-hidden="true" />
      {enlace(AJUSTES)}
    </>
  );
}

/** Un enlace del menú lateral. Con el menú cerrado (5B.4) solo se ve el icono; aria-label lleva siempre el nombre. */
function EnlaceLateral({ e, activo }: { e: EnlaceNav; activo: boolean }) {
  const { t } = useIdioma();
  const Icono = e.icono;
  const nombre = t(e.clave);
  return (
    <Link href={e.href} aria-current={activo ? "page" : undefined} className={activo ? "on" : undefined} aria-label={nombre}>
      <Icono />
      <span className="txt">{nombre}</span>
    </Link>
  );
}

/**
 * Selector de cliente de la barra lateral (V2-FR-013). Solo en el navegador: sus datos llegan por fetch y usa el router de
 * Next, que no existe al pintar fuera de la app (pruebas con renderToStaticMarkup).
 */
function SelectorLateral({ rol }: { rol: Rol }) {
  const [enNavegador, setEnNavegador] = useState(false);
  useEffect(() => setEnNavegador(true), []);
  return enNavegador ? <SelectorCliente rol={rol} /> : null;
}

/** Fecha de la cabecera en la hora de este equipo: «miércoles, 10 de diciembre» / «Wednesday, December 10». */
export function fechaCabecera(fecha: Date, idioma: IdiomaInterfaz): string {
  return new Intl.DateTimeFormat(idioma === "en" ? "en-US" : "es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA_APP }).format(fecha);
}

/** Saludo de Inicio según la hora de este equipo, con los cortes de la maqueta (13 h y 20 h). */
export function claveSaludo(fecha: Date): ClaveTexto {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: ZONA_APP }).format(fecha));
  return h < 13 ? "f6.saludo_manana" : h < 20 ? "f6.saludo_tarde" : "f6.saludo_noche";
}

/**
 * Marco ya con su estado. `estado` null = aún no se sabe si hay sesión: se pinta el hueco de la barra lateral (salvo en la
 * entrada) para que no salte. Los hijos van siempre en el mismo sitio del árbol, así la pantalla no se vuelve a montar al saberlo.
 */
export function CabeceraVista({
  ruta,
  pestana = null,
  estado,
  children,
}: {
  ruta: string;
  pestana?: string | null;
  estado: EstadoCabecera | null;
  children?: React.ReactNode;
}) {
  const { t, idioma } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState("");
  const [saludo, setSaludo] = useState<ClaveTexto>("nav.bienvenida");
  const botonMenu = useRef<HTMLButtonElement>(null);
  const lateral = useRef<HTMLElement>(null);
  // Al cerrar el cajón con Escape, ✕ o el fondo, el foco vuelve a ☰ (después de quitar `inert`, si no, no se puede enfocar).
  const devolverFoco = useRef(false);
  const sesion = estado?.sesion ?? false;
  function cerrarCajon() {
    devolverFoco.current = true;
    setAbierto(false);
  }
  // La bienvenida va a pantalla completa, también cuando la sesión se abre a mitad del onboarding.
  const conMarco = ruta !== "/bienvenida" && (estado?.sesion ?? true);
  const nombre = estado?.nombre ? marcaApp({ nombre: estado.nombre, tiene_logo: false, color: null }).nombre : t("app.nombre");
  // Todo lo que se puede abrir (con rol, lo de su rol), salga o no en el menú: para el título, el buscador y la entrada que se marca.
  const enlaces = estado?.rol ? pantallasDe(estado.rol) : NAVEGACION;
  const menu = useRef<HTMLElement>(null);
  const hayMenu = !!(sesion && estado);
  const conMenuRol = !!estado?.rol;
  const bloqueo = sinMontar(estado, ruta);
  const activo = bloqueo ? null : entradaDelMenu(enlaceActivo(ruta, pestana, enlaces));
  useEffect(() => colocarMenu(menu.current, conMenuRol), [ruta, activo, hayMenu, conMenuRol]);
  // D1: en modo central, el saludo de Inicio lleva el nombre de la persona (no antes de saber la hora).
  const conQuien = saludo !== "nav.bienvenida" && estado?.quien ? t("v2.d1.saludo_nombre", { saludo: t(saludo), nombre: estado.quien }) : t(saludo);

  // La fecha y el saludo solo en el navegador: en el servidor saldrían los del momento de compilar.
  useEffect(() => {
    const ahora = new Date();
    setFecha(fechaCabecera(ahora, idioma));
    setSaludo(claveSaludo(ahora));
  }, [idioma, ruta]);
  useEffect(() => setAbierto(false), [ruta, pestana]);
  useEffect(() => {
    if (!abierto) {
      if (devolverFoco.current) botonMenu.current?.focus();
      devolverFoco.current = false;
      return;
    }
    lateral.current?.querySelector<HTMLElement>("nav a")?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrarCajon();
    // Si la ventana se ensancha con el cajón abierto, se cierra (si no, el contenido se quedaría inerte).
    const ancho = window.matchMedia("(min-width: 1024px)");
    const alAnchar = () => ancho.matches && setAbierto(false);
    window.addEventListener("keydown", tecla);
    ancho.addEventListener("change", alAnchar);
    return () => {
      window.removeEventListener("keydown", tecla);
      ancho.removeEventListener("change", alAnchar);
    };
  }, [abierto]);


  return (
    <div className={conMarco ? "app" : "app app-sin-sesion"}>
      {/* Opción d: el título de la pestaña nombra la pantalla (VoiceOver lo anuncia al cambiar). React lo sube al <head>;
          por eso el layout no fija metadata.title (Next lo volvería a poner al hidratar). */}
      {hayMenu && ruta !== "/maestro" && ruta !== "/bienvenida" && <MascotaMaestro hrefs={enlaces.map((e) => e.href)} />}
      <title>{tituloDocumento(ruta, pestana, (c) => t(c, { app: nombre }), enlaces)}</title>
      {/* Opción d: con el menú lateral, el primer Tab salta directo a la pantalla (main#contenido). */}
      {conMarco && <a href="#contenido" className="saltar">{t("d.saltar")}</a>}
      {conMarco ? (
        <aside id="lateral" ref={lateral} className={`lateral vidrio${abierto ? " abierta" : ""}`}>
          <div className="marca">
            <Link href="/" className="flex min-w-0 flex-1 items-center gap-[11px]" aria-label={nombre} data-de-marca>
              <LogoMarca ruta={ruta} />
              <b className="txt line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{nombre}</b>
            </Link>
            <button type="button" className="ic cerrar-cajon" aria-label={t("f1.cerrar_menu")} onClick={cerrarCajon}>
              <X />
            </button>
          </div>
          {sesion && estado && (
            <>
              {/* v2 (pintar() de la maqueta): el selector de cliente encima del menú, solo en modo central. */}
              {estado.rol && (
                <div className="selector-lateral">
                  <SelectorLateral rol={estado.rol} />
                </div>
              )}
              <nav ref={menu} className="nav" aria-label={t("a3.nav_principal")}>
                <MenuLateral rol={estado.rol} activo={activo} />
              </nav>
              <TarjetaYo estado={estado} nombreMarca={nombre} />
              {/* F9: en modo central, el onboarding de la v2 se abre solo hasta acabarlo o pulsar «Luego» (A12). */}
              {estado.rol && <OnboardingV2 automatico />}
            </>
          )}
          <p className="firma">{FIRMA}</p>
        </aside>
      ) : null}
      {abierto ? <div className="fondo-cajon" aria-hidden="true" onClick={cerrarCajon} /> : null}
      <div className="principal" inert={abierto || undefined}>
        {conMarco ? (
          // El título de cada pantalla lo pinta la propia pantalla (Pantalla.tsx): aquí solo van los botones, en una fila en cualquier ancho.
          <header className="cabecera">
            <button
              ref={botonMenu}
              type="button"
              className="redondo boton-menu"
              aria-label={t("f1.abrir_menu")}
              aria-expanded={abierto}
              aria-controls="lateral"
              onClick={() => setAbierto(true)}
            >
              <Menu />
            </button>
            {/* E1: el buscador (paleta de órdenes, ⌘K); luego el tema y, junto a él, la campana de avisos y la ayuda. */}
            {hayMenu && <Buscador rol={estado?.rol} enlaces={enlaces} />}
            <BotonTema />
            <Campana ruta={ruta} rol={estado?.rol} errores={hayMenu ? estado?.errores : undefined} />
            {hayMenu && (
              <button type="button" className="redondo boton-ayuda" aria-label={t("f1.ver_recorrido")} title={t("f1.ver_recorrido")} onClick={() => window.dispatchEvent(new Event(EVENTO_RECORRIDO))}>
                <CircleHelp />
              </button>
            )}
          </header>
        ) : (
          <header className="barra-entrada">
            <Link href={sesion ? "/" : "/bienvenida"} className="flex min-w-0 items-center gap-3" data-de-marca>
              <LogoMarca ruta={ruta} />
              <b className="min-w-0 break-words text-[15px]">{nombre}</b>
            </Link>
            <span className="sp" />
            <SelectorIdioma />
            <BotonTema className="btn btn-borde !px-2.5" />
          </header>
        )}
        {sesion && estado && <AvisoEntradaSinRed />}
        {conMarco && ruta === "/" && (
          <div className="saludo">
            {/* Para lectores de pantalla, el título es el <h1> de Inicio. */}
            <p className="titulo" aria-hidden="true">{conQuien}</p>
            <p className="fecha">{fecha}</p>
          </div>
        )}
        {/* §6.3 y L17: una pantalla de otro rol (o solo del central, en modo local) escrita a mano no se monta: su API daría
            403 o 404. Mientras no se sabe el rol, las de la tabla v2 esperan. */}
        {bloqueo ? (
          <main id="contenido" className="contenido" tabIndex={-1}>
            {bloqueo !== "esperar" && (
              <p role="alert" className="aviso-caja info">
                {bloqueo === "rol" ? <>{t("v2.sin_pantalla")} <Link href="/">{t("v2.sin_pantalla_inicio")}</Link></> : <>{t("v2.e3.conecta_servidor")} <Link href="/ajustes">{t("v2.e3.conecta_ir")}</Link></>}
              </p>
            )}
          </main>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/** Lee ?pestana= aparte (pide Suspense) para que el marco y la pantalla no esperen por él. */
function LectorPestana({ alLeer }: { alLeer: (p: string | null) => void }) {
  const ruta = usePathname();
  const busqueda = useSearchParams();
  const p = busqueda?.get("pestana") ?? null;
  // Guiones vive en /guiones (marca su entrada por la ruta); /videos#guiones y ?guion= redirigen allí (destinoGuiones).
  useEffect(() => alLeer(p), [ruta, p, alLeer]);
  return null;
}

/** Se vuelve a leer al cambiar de pantalla, cuando Mi marca avisa (EVENTO_LOGO), al entrar en el onboarding (EVENTO_SESION) y al
 * marcar un error como arreglado (EVENTO_ERRORES). */
export function Cabecera({ children }: { children?: React.ReactNode }) {
  const ruta = usePathname();
  const [pestana, setPestana] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoCabecera | null>(null);
  const [aviso, setAviso] = useState(0);
  useEffect(() => {
    const f = () => setAviso((n) => n + 1);
    window.addEventListener(EVENTO_LOGO, f);
    window.addEventListener(EVENTO_SESION, f);
    window.addEventListener(EVENTO_ERRORES, f);
    return () => {
      window.removeEventListener(EVENTO_LOGO, f);
      window.removeEventListener(EVENTO_SESION, f);
      window.removeEventListener(EVENTO_ERRORES, f);
    };
  }, []);
  useEffect(() => {
    let vivo = true;
    let otra: ReturnType<typeof setTimeout> | undefined;
    void cargarEstadoCabecera().then((e) => {
      if (!vivo) return;
      if (!e.sin_respuesta) return setEstado(e);
      setEstado((antes) => antes ?? e);
      otra = setTimeout(() => setAviso((n) => n + 1), 5000);
    });
    return () => {
      vivo = false;
      clearTimeout(otra);
    };
  }, [ruta, pestana, aviso]);
  return (
    <>
      <Suspense fallback={null}>
        <LectorPestana alLeer={setPestana} />
      </Suspense>
      <CabeceraVista ruta={ruta} pestana={pestana} estado={estado}>
        {children}
      </CabeceraVista>
    </>
  );
}
