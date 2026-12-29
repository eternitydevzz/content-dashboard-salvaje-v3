// Enlaces del menú lateral en modo local (D.7, como docs/maqueta-nueva.html). Cada ruta tiene su carpeta en src/app/<ruta>/page.tsx
// (lo comprueba pruebas/lib/navegacion.test.ts). Fuera de v1 no hay entrada aunque la maqueta la tenga (roles, clientes, pagos…).
import {
  BadgeCheck,
  Building2,
  GraduationCap,
  Scissors,
  Users,
  Wallet,
  CalendarDays,
  ChartLine,
  Clapperboard,
  FileText,
  Film,
  FlaskConical,
  GalleryHorizontal,
  Pin,
  Citrus,
  KeyRound,
  LayoutDashboard,
  Link2,
  Palette,
  Radar,
  ScrollText,
  Send,
  Settings,
  TriangleAlert,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";

export type EnlaceNav = { href: string; clave: ClaveTexto; icono: LucideIcon };
export type IdGrupoNav = "ideas" | "crear" | "publicar" | "equipo";
export type GrupoNav = { clave: ClaveTexto; enlaces: EnlaceNav[] };

export const INICIO: EnlaceNav = { href: "/", clave: "nav.bienvenida", icono: LayoutDashboard };
/** Al final del menú, aparte, en los dos modos. Dentro están Cuentas, Mi marca, Sistema y Logs. */
export const AJUSTES: EnlaceNav = { href: "/ajustes", clave: "nav.ajustes", icono: Settings };

/** Arriba, sin grupo (D.7, orden decidido por Cristian el 28-dic: Métricas, justo debajo de Calendario). */
export const SUELTOS: EnlaceNav[] = [
  INICIO,
  { href: "/calendario", clave: "nav.calendario", icono: CalendarDays },
  { href: "/metricas", clave: "nav.metricas", icono: ChartLine },
];

export const GRUPOS_NAVEGACION: (GrupoNav & { id: IdGrupoNav })[] = [
  {
    id: "ideas",
    clave: "f1.grupo_ideas",
    enlaces: [
      { href: "/competencia", clave: "nav.competencia", icono: Radar },
      // Front fácil · Fase 3: Guiones tiene pantalla propia (/videos#guiones redirige aquí).
      { href: "/guiones", clave: "f1.guiones", icono: FileText },
    ],
  },
  {
    id: "crear",
    clave: "nav.grupo_crear",
    enlaces: [
      { href: "/videos", clave: "f1.videos", icono: Video },
      { href: "/estilos", clave: "f1.estilos", icono: Palette },
      { href: "/carruseles", clave: "nav.carruseles", icono: GalleryHorizontal },
      { href: "/fijados", clave: "nav.fijados", icono: Pin },
      // «Sacar todo el jugo»: vuelve al menú por decisión del dueño (28-dic); el 22-dic se había quitado.
      { href: "/jugo", clave: "nav.jugo", icono: Citrus },
    ],
  },
  {
    id: "publicar",
    clave: "nav.grupo_publicar",
    enlaces: [
      { href: "/publicar", clave: "nav.publicar", icono: Send },
      { href: "/trials", clave: "f1.trial_reels", icono: FlaskConical },
    ],
  },
  {
    // V3 · menú único (decisión de Cristian, 29-dic): «Equipo» sale siempre; sin servidor, sus pantallas invitan a conectarlo.
    id: "equipo",
    clave: "nav.grupo_equipo",
    enlaces: [
      { href: "/clientes", clave: "v2.nav.clientes", icono: Building2 },
      { href: "/equipo", clave: "nav.personas", icono: Users },
      { href: "/clippers", clave: "v2.nav.clippers", icono: Scissors },
      { href: "/pagos", clave: "v2.nav.pagos", icono: Wallet },
      { href: "/formacion", clave: "v2.nav.formacion", icono: GraduationCap },
    ],
  },
];

/** Lo que se ve en el menú, en orden. */
export const ENLACES_MENU: EnlaceNav[] = [...SUELTOS, ...GRUPOS_NAVEGACION.flatMap((g) => g.enlaces), AJUSTES];

/** Pantallas que existen y se abren, pero no salen en el menú (D.7): las encuentra el buscador. */
export const FUERA_DEL_MENU: EnlaceNav[] = [
  { href: "/versiones", clave: "nav.versiones", icono: Clapperboard },
  { href: "/reels", clave: "nav.reels", icono: Film },
  { href: "/cuentas", clave: "nav.cuentas", icono: Link2 },
  { href: "/marca", clave: "nav.marca", icono: BadgeCheck },
  { href: "/sistema", clave: "f1.claude_mcp", icono: KeyRound },
  { href: "/logs", clave: "nav.logs", icono: ScrollText },
  { href: "/logs?pestana=errores", clave: "f1.errores", icono: TriangleAlert },
];

/** Todas las pantallas: las del menú y las que no salen en él. */
export const NAVEGACION: EnlaceNav[] = [...ENLACES_MENU, ...FUERA_DEL_MENU];

/** La entrada del menú que se marca cuando la pantalla abierta no tiene la suya. */
const DENTRO_DE: Record<string, string> = {
  "/versiones": "/videos",
  "/reels": "/metricas",
  "/cuentas": "/ajustes",
  "/marca": "/ajustes",
  "/sistema": "/ajustes",
  "/logs": "/ajustes",
};

/** De la pantalla abierta (enlaceActivo) a la entrada del menú que se marca. */
export function entradaDelMenu(activo: string | null): string | null {
  return activo && (DENTRO_DE[rutaDe(activo)] ?? activo);
}

/** La ruta de la página de un enlace, sin `?pestana=` ni `#ancla`. */
export function rutaDe(href: string): string {
  return href.split(/[?#]/)[0];
}

/**
 * El enlace que se marca con aria-current: el de la ruta, salvo Logs con la pestaña Errores (P4), que marca «Errores».
 * `enlaces`: las pantallas en uso (v2: las que puede abrir el rol).
 */
export function enlaceActivo(ruta: string, pestana: string | null, enlaces: EnlaceNav[] = NAVEGACION): string | null {
  if (ruta === "/logs" && pestana === "errores") return "/logs?pestana=errores";
  const exacto = enlaces.find((e) => e.href === ruta)?.href;
  if (exacto) return exacto;
  // El detalle de una pantalla del menú (/carruseles/<id>) marca su entrada. Inicio («/») no cuenta.
  return enlaces.find((e) => e.href !== "/" && !/[?#]/.test(e.href) && ruta.startsWith(`${e.href}/`))?.href ?? null;
}

/**
 * La clave del nombre de la pantalla (título de la pestaña y de la cabecera). Primero el menú en uso; si la pantalla no está en
 * él (C3: /sistema con un admin, cuyo menú v2 no la trae), la lista completa de la v1, que nombra todas las rutas de la app.
 * Solo nombra: no marca ningún enlace del menú como activo.
 */
export function claveTitulo(ruta: string, pestana: string | null, enlaces: EnlaceNav[] = NAVEGACION): ClaveTexto | null {
  for (const lista of enlaces === NAVEGACION ? [enlaces] : [enlaces, NAVEGACION]) {
    const activo = enlaceActivo(ruta, pestana, lista);
    const clave = lista.find((e) => e.href === activo)?.clave;
    if (clave) return clave;
  }
  return null;
}

/**
 * Título de la pestaña del navegador (opción d): «<pantalla> · <nombre de la app>», así VoiceOver dice en qué pantalla estás.
 * Inicio usa «Inicio» (no el saludo de la cabecera); una ruta sin entrada en el menú, solo el nombre de la app.
 */
export function tituloDocumento(ruta: string, pestana: string | null, t: (clave: ClaveTexto) => string, enlaces: EnlaceNav[] = NAVEGACION): string {
  const app = t("app.nombre");
  const clave = ruta === "/bienvenida" ? "f6.titulo_bienvenida" : ruta === "/maestro" ? "d7.maestro.nav" : claveTitulo(ruta, pestana, enlaces);
  return clave ? `${t(clave)} · ${app}` : app;
}
