"use client";
// Pantalla Métricas (zona C; D.7, docs/maqueta-nueva.html `metricas`): cómo voy (3 cifras de 7 días), las vistas de cada día, lo
// que mejor va, metas y ganadores; lo demás (tabla, ganchos, gráficos, umbral), plegado. «Mis reels» es su otra pestaña.
// Lo que Zernio no entrega llega como null y se muestra «no disponible» (nunca como 0).
// Ganadores (FR-032) y «pegando» (FR-030) salen de GET /api/ganadores; marcar a mano es POST /api/ganadores { publicacion_id }.
// «Tus ganchos» (decisión 3.6) sale de GET /api/ganchos/aprenden (TarjetaTusGanchos, el mismo bloque que Ajustes).
import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { llamar } from "@/lib/llamar";
import { formatoMetrica, formatoRetencion, marcasPublicacion, filasConBotonGanador, textoIdioma, leerUmbral, type DatosGanadores } from "@/lib/publicar-ui";
import { Bell, ChartColumn, ChartLine, ChevronDown, ChevronUp, Clock, RefreshCw, Repeat, Sparkles, TrendingDown, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { MiniLinea } from "./MiniLinea";
import { AvisoFallo, Vacio } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga, useCargaConPermiso } from "./useCarga";
import { Pantalla } from "./Pantalla";
import { PosterReel } from "./PosterReel";
import { MetasDelMes } from "./InicioMetas";
import { AnaliticaZernio, GraficosMetricas, VistasPorDia } from "./CGraficosMetricas";
import { GraficosMas } from "./CGraficosMas";
import { diaLocal, fechasDe, type FechasPublicacion } from "@/lib/crecimiento";
import type { AnaliticaZernio as AnaliticaZernioDatos } from "@/lib/metricas";
import { agruparLecturas, trozo, PASO_HISTORIAL, TOPE_PUBLICACIONES, type GrupoLecturas } from "@/lib/metricas-tabla";
import { ultimaPorVideo } from "@/lib/metricas-graficos";
import { horasLocales } from "@/lib/metricas-mas";
import { resumenPeriodo } from "@/lib/rendimiento";
import { actualMes, type Metas } from "@/lib/metas-calculos";
import { localDe, numero, porcentaje } from "@/lib/formato-graficos";
import { useIdioma } from "./Idioma";
import { TarjetaTusGanchos, type DatosGanchos } from "./TusGanchos";
import { BotonReintentar, useFalloRed } from "./Conexion";

interface Metrica { id: string; publicacion_id: string; leida_en: string; vistas: number | null; likes: number | null; comentarios: number | null; compartidos: number | null; guardados: number | null; retencion: number | null }
interface Pub { id: string; estado: string; version_id: string | null; cuenta_social_id: string; publicada_en: string | null; creado_en: string; gancho?: string | null }
interface ResultadoLectura { lecturas: number; sin_datos: string[]; actualizadas: number }
type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** FR-034: las publicadas, cada una con su enlace para resubirla en Publicar (null si no tiene versión, p. ej. un carrusel). */
export function publicadasParaResubir(pubs: Pub[]): { id: string; enlace: string | null }[] {
  return pubs.filter((p) => p.estado === "publicada").map((p) => ({ id: p.id, enlace: p.version_id ? `/publicar?version=${encodeURIComponent(p.version_id)}` : null }));
}

/** Resultado de «Leer ahora»; si alguna pendiente cambió de estado en Zernio (regla 37), lo dice. */
export function textoResultadoLectura(r: ResultadoLectura, t: Traducir): string {
  let texto = t("c.met_resultado", { n: r.lecturas });
  if (r.sin_datos.length > 0) texto += ` ${t("c.met_sin_datos_pubs", { n: r.sin_datos.length })}`;
  if (r.actualizadas > 0) texto += ` ${t("n2.actualizadas", { n: r.actualizadas })}`;
  return texto;
}

/** B5 §7: «Próxima lectura: en …» (la lectura automática); null sin el dato (ninguna viva o modo central). */
export function textoProximaLectura(iso: string | null | undefined, ahora: Date, t: Traducir): string | null {
  if (!iso) return null;
  const min = (Date.parse(iso) - ahora.getTime()) / 60_000;
  if (min <= 0) return t("c.proxima_lectura_ya");
  const cuando =
    min < 60 ? t("c.proxima_min", { n: Math.max(1, Math.round(min)) }) : min < 48 * 60 ? t("c.proxima_h", { n: Math.round(min / 60) }) : t("c.proxima_dias", { n: Math.round(min / 1440) });
  return t("c.proxima_lectura", { cuando });
}

/** FR-034: «Resubir» y cómo pasarla al feed (siempre a mano: la app nunca lo hace sola). */
const SIGLA_RED: Record<string, string> = { instagram: "ig", tiktok: "tt", youtube: "yt", facebook: "fb" };

/** F7-46: `red` dice la red de cada publicación (antes todas salían como «IG» y con el consejo de Instagram). */
export function PublicadasVista({ pubs, nombre, red }: { pubs: Pub[]; nombre: (id: string) => string; red?: (id: string) => string | null }) {
  const { t } = useIdioma();
  const lista = publicadasParaResubir(pubs);
  if (!lista.length) return null;
  return (
    <details className="mas">
      <summary><Repeat aria-hidden="true" /><span>{t("d7.publicar.met_publicadas")}</span><ChevronDown aria-hidden="true" /></summary>
      <ul className="px-[18px] pb-[18px]">
        {lista.map((p) => {
          const sigla = SIGLA_RED[red?.(p.id) ?? "instagram"] ?? "ig";
          return (
          <li key={p.id} className="flex flex-wrap items-center gap-2 border-b border-[var(--borde)] py-3 last:border-b-0">
            <span className={`red ${sigla} flex-none`} aria-hidden="true">{sigla.toUpperCase()}</span>
            <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{nombre(p.id)}</span>
            {p.enlace && <Link className="btn btn-borde btn-peq" href={p.enlace} aria-label={t("n2.resubir_aria", { nombre: nombre(p.id) })}><Repeat className="i14" />{t("n2.resubir")}</Link>}
            {sigla === "ig" && <p className="sub basis-full [overflow-wrap:anywhere]">{t("d7.publicar.met_perfil")}</p>}
          </li>
          );
        })}
      </ul>
    </details>
  );
}

/** «Cómo voy» y «Mis reels»: las dos pestañas de Métricas (cada una es su ruta; Reels ya no está en el menú). */
export function PestanasMetricas({ actual }: { actual: "/metricas" | "/reels" }) {
  const { t } = useIdioma();
  return (
    <nav className="tabs" aria-label={t("d7.publicar.met_pestanas")}>
      {([["/metricas", "d7.publicar.met_como_voy"], ["/reels", "d7.publicar.met_mis_reels"]] as const).map(([ruta, nombre]) => (
        <Link key={ruta} href={ruta} aria-current={ruta === actual ? "page" : undefined}>{t(nombre)}</Link>
      ))}
    </nav>
  );
}

/** Una cifra de los últimos 7 días y su cambio frente a los 7 de antes (sin dato: «—», nunca 0). */
function Cifra({ valor, texto, cambio, antes }: { valor: string; texto: string; cambio: number | null; antes: number | null }) {
  const { t, idioma } = useIdioma();
  const igual = cambio !== null && Math.abs(cambio) < 0.0005;
  const nota =
    cambio === null ? t(antes === 0 ? "d7.publicar.met_desde_cero" : "d7.publicar.met_sin_antes")
    : igual ? t("d7.publicar.met_igual")
    : t(cambio > 0 ? "d7.publicar.met_mas" : "d7.publicar.met_menos", { pct: porcentaje(Math.abs(cambio), idioma, 0) });
  return (
    <section className="caja">
      <p className="cifra">{valor}</p>
      <p className="s mt-2.5">{texto}</p>
      <p className={`xs ${cambio === null || igual ? "" : cambio > 0 ? "!text-[var(--ok)]" : "!text-[var(--mal)]"}`}>{nota}</p>
    </section>
  );
}
interface Cuenta { id: string; usuario: string; red?: string }

/** Tarjeta KPI de la maqueta (`.kpi .rotulo .ico`). `valor` null mientras carga (esqueleto) y «—» si la lectura falló. */
/**
 * `tono`: la nota en verde (ok) o rojo (mal) con su flecha, p. ej. el cambio frente al periodo anterior en Inicio.
 * `tendencia`: valores por día para la mini gráfica (como en Arko; decorativa, null = día sin dato).
 */
export function Kpi({ icono: Icono, rotulo, valor, nota, tono, tendencia }: { icono: LucideIcon; rotulo: string; valor: string | null; nota: string; tono?: "ok" | "mal"; tendencia?: readonly (number | null)[] }) {
  const Flecha = tono === "ok" ? TrendingUp : tono === "mal" ? TrendingDown : null;
  return (
    <div className="vidrio tarjeta kpi">
      <div className="rotulo"><span className="ico"><Icono /></span>{rotulo}</div>
      {valor === null ? <span aria-hidden="true" className="esqueleto my-[10px] block h-[30px] w-20 !rounded-lg" /> : <b>{valor}</b>}
      <small className={tono}>{Flecha && <Flecha className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />}{nota}</small>
      {tendencia && valor !== null && <MiniLinea valores={tendencia} />}
    </div>
  );
}

function fecha(iso: string, idioma: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { dateStyle: "short", timeStyle: "short" });
}

/**
 * Tabla de lecturas (diseño 2026-12-14-tabla-lecturas): una fila por publicación con su última lectura; «Historial (n)»
 * abre las anteriores de PASO_HISTORIAL en PASO_HISTORIAL y se ven TOPE_PUBLICACIONES publicaciones de cada vez.
 * Escritorio (tabla) y móvil (tarjetas) comparten estado; tras un «Ver más» el foco va a la primera fila nueva.
 */
export function TablaLecturas({ lecturas, fechas, nombre, marcas }: { lecturas: Metrica[]; fechas?: FechasPublicacion; nombre: (id: string) => string; marcas: (m: Metrica) => ReactNode }) {
  const { t, idioma } = useIdioma();
  const grupos = useMemo(() => agruparLecturas(lecturas, fechas), [lecturas, fechas]);
  const [tope, setTope] = useState(TOPE_PUBLICACIONES);
  // Publicación abierta → cuántas lecturas anteriores se ven.
  const [abiertos, setAbiertos] = useState<ReadonlyMap<string, number>>(() => new Map());
  // Fila que recibe el foco tras el próximo pintado (dentro de la vista, tabla o tarjetas, donde se pulsó).
  const foco = useRef<{ vista: Element | null; clave: string } | null>(null);
  useEffect(() => {
    const f = foco.current;
    if (!f) return;
    foco.current = null;
    [...(f.vista?.querySelectorAll<HTMLElement>("[data-foco]") ?? [])].find((x) => x.dataset.foco === f.clave)?.focus();
  });

  const nd = <span className="sub">{t("c.met_no_disponible")}</span>;
  const num = (n: number | null) => formatoMetrica(n, idioma) ?? nd;
  const pubs = trozo(grupos, tope);

  const alternar = (id: string) =>
    setAbiertos((a) => {
      const b = new Map(a);
      if (b.has(id)) b.delete(id);
      else b.set(id, PASO_HISTORIAL);
      return b;
    });
  const masPubs = (e: MouseEvent<HTMLButtonElement>) => {
    const primera = grupos[tope];
    if (primera) foco.current = { vista: e.currentTarget.closest("[data-vista]"), clave: `pub:${primera.publicacion_id}` };
    setTope(tope + TOPE_PUBLICACIONES);
  };
  const masHistorial = (e: MouseEvent<HTMLButtonElement>, g: GrupoLecturas<Metrica>, vistas: number) => {
    const primera = g.anteriores[vistas];
    if (primera) foco.current = { vista: e.currentTarget.closest("[data-vista]"), clave: `lec:${primera.id}` };
    setAbiertos((a) => new Map(a).set(g.publicacion_id, vistas + PASO_HISTORIAL));
  };

  const botonHistorial = (g: GrupoLecturas<Metrica>) => {
    if (!g.anteriores.length) return null;
    const abierto = abiertos.has(g.publicacion_id);
    const Flecha = abierto ? ChevronUp : ChevronDown;
    return (
      <button
        type="button"
        className="btn btn-borde btn-peq"
        aria-expanded={abierto}
        aria-label={t("c.met_historial_aria", { nombre: nombre(g.publicacion_id), n: g.anteriores.length })}
        onClick={() => alternar(g.publicacion_id)}
      >
        <Flecha className="i14" />
        {t("c.met_historial_ver", { n: g.anteriores.length })}
      </button>
    );
  };
  /** Marcas y «Historial» en una sola línea flexible (se parte si no caben). */
  const fila = (a: ReactNode, b: ReactNode = null) => (a || b ? <div className="mt-1.5 flex flex-wrap items-center gap-2">{a}{b}</div> : null);
  const botonMas = (texto: string, alPulsar: (e: MouseEvent<HTMLButtonElement>) => void) => (
    <button type="button" className="btn btn-borde btn-peq" onClick={alPulsar}>
      <ChevronDown className="i14" />
      {texto}
    </button>
  );
  const foca = "outline-offset-[-2px]";

  return (
    <>
      <p className="sub mb-1">
        {t("c.met_tabla_sub")}
        {grupos.length > TOPE_PUBLICACIONES && <> · {t("c.met_pubs_cuenta", { n: pubs.visibles.length, total: grupos.length })}</>}
      </p>

      {/* Móvil (390 px): una tarjeta por publicación; su historial se abre dentro. */}
      <div data-vista="tarjetas" className="sm:hidden">
        <ul className="flex flex-col">
          {pubs.visibles.map((g) => {
            const m = g.ultima;
            const hist = abiertos.has(g.publicacion_id) ? trozo(g.anteriores, abiertos.get(g.publicacion_id) ?? 0) : null;
            return (
              <li key={g.publicacion_id} data-foco={`pub:${g.publicacion_id}`} tabIndex={-1} className={`border-b border-[var(--borde)] py-3 last:border-b-0 ${foca}`}>
                <p className="font-semibold [overflow-wrap:anywhere]">{nombre(g.publicacion_id)}</p>
                {fila(marcas(m))}
                <p className="sub">{t("c.met_col_leida")}: {fecha(m.leida_en, idioma)}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                  <dt className="sub">{t("c.met_col_vistas")}</dt><dd>{num(m.vistas)}</dd>
                  <dt className="sub">{t("c.met_col_likes")}</dt><dd>{num(m.likes)}</dd>
                  <dt className="sub">{t("c.met_col_comentarios")}</dt><dd>{num(m.comentarios)}</dd>
                  <dt className="sub">{t("c.met_col_compartidos")}</dt><dd>{num(m.compartidos)}</dd>
                  <dt className="sub">{t("c.met_col_guardados")}</dt><dd>{num(m.guardados)}</dd>
                  <dt className="sub">{t("d7.publicar.tri_vistos_3s")}</dt><dd>{formatoRetencion(m.retencion, idioma) ?? nd}</dd>
                </dl>
                {g.anteriores.length > 0 && <div className="mt-2">{botonHistorial(g)}</div>}
                {hist && (
                  <>
                    <ol className="mt-2 flex flex-col gap-2">
                      {hist.visibles.map((h) => (
                        <li key={h.id} data-historial="" data-foco={`lec:${h.id}`} tabIndex={-1} className={`rounded-xl border border-[var(--borde)] bg-[var(--panel-2)] p-2 text-[13px] ${foca}`}>
                          <p className="sub">{t("c.met_col_leida")}: {fecha(h.leida_en, idioma)}</p>
                          <dl className="mt-1 grid grid-cols-3 gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
                            <div><dt className="sub text-[11.5px]">{t("c.met_col_vistas")}</dt><dd>{num(h.vistas)}</dd></div>
                            <div><dt className="sub text-[11.5px]">{t("c.met_col_likes")}</dt><dd>{num(h.likes)}</dd></div>
                            <div><dt className="sub text-[11.5px]">{t("c.met_col_comentarios")}</dt><dd>{num(h.comentarios)}</dd></div>
                            <div><dt className="sub text-[11.5px]">{t("c.met_col_compartidos")}</dt><dd>{num(h.compartidos)}</dd></div>
                            <div><dt className="sub text-[11.5px]">{t("c.met_col_guardados")}</dt><dd>{num(h.guardados)}</dd></div>
                            <div><dt className="sub text-[11.5px]">{t("d7.publicar.tri_vistos_3s")}</dt><dd>{formatoRetencion(h.retencion, idioma) ?? nd}</dd></div>
                          </dl>
                        </li>
                      ))}
                    </ol>
                    {hist.quedan > 0 && <div className="mt-2">{botonMas(t("c.met_historial_mas", { n: hist.quedan }), (e) => masHistorial(e, g, hist.visibles.length))}</div>}
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {pubs.quedan > 0 && <div className="mt-2">{botonMas(t("c.met_pubs_mas", { n: pubs.quedan }), masPubs)}</div>}
      </div>

      <div data-vista="tabla" className="hidden sm:block">
        <div className="relative overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th scope="col">{t("c.met_col_publicacion")}</th>
                <th scope="col">{t("c.met_col_leida")}</th>
                <th scope="col">{t("c.met_col_vistas")}</th>
                <th scope="col">{t("c.met_col_likes")}</th>
                <th scope="col">{t("c.met_col_comentarios")}</th>
                <th scope="col">{t("c.met_col_compartidos")}</th>
                <th scope="col">{t("c.met_col_guardados")}</th>
                <th scope="col">{t("d7.publicar.tri_vistos_3s")}</th>
              </tr>
            </thead>
            <tbody>
              {pubs.visibles.map((g) => {
                const m = g.ultima;
                const hist = abiertos.has(g.publicacion_id) ? trozo(g.anteriores, abiertos.get(g.publicacion_id) ?? 0) : null;
                const celda = "bg-[var(--panel-2)] py-2 text-[13px] whitespace-nowrap";
                return (
                  <Fragment key={g.publicacion_id}>
                    <tr data-foco={`pub:${g.publicacion_id}`} tabIndex={-1} className={foca}>
                      <td className="min-w-[240px] [overflow-wrap:anywhere]"><b>{nombre(g.publicacion_id)}</b>{fila(marcas(m), botonHistorial(g))}</td>
                      <td className="sub whitespace-nowrap">{fecha(m.leida_en, idioma)}</td>
                      <td className="whitespace-nowrap">{num(m.vistas)}</td>
                      <td className="whitespace-nowrap">{num(m.likes)}</td>
                      <td className="whitespace-nowrap">{num(m.comentarios)}</td>
                      <td className="whitespace-nowrap">{num(m.compartidos)}</td>
                      <td className="whitespace-nowrap">{num(m.guardados)}</td>
                      <td className="whitespace-nowrap">{formatoRetencion(m.retencion, idioma) ?? nd}</td>
                    </tr>
                    {hist?.visibles.map((h) => (
                      <tr key={h.id} data-historial="" data-foco={`lec:${h.id}`} tabIndex={-1} className={foca}>
                        {/* La publicación solo para lectores de pantalla: a la vista ya está en su fila de arriba. */}
                        <td className={`${celda} pl-6`}><span className="sr-only">{nombre(g.publicacion_id)}</span></td>
                        <td className={`${celda} sub whitespace-nowrap`}>{fecha(h.leida_en, idioma)}</td>
                        <td className={celda}>{num(h.vistas)}</td>
                        <td className={celda}>{num(h.likes)}</td>
                        <td className={celda}>{num(h.comentarios)}</td>
                        <td className={celda}>{num(h.compartidos)}</td>
                        <td className={celda}>{num(h.guardados)}</td>
                        <td className={celda}>{formatoRetencion(h.retencion, idioma) ?? nd}</td>
                      </tr>
                    ))}
                    {hist && hist.quedan > 0 && (
                      <tr>
                        <td colSpan={8} className={`${celda} pl-6`}>{botonMas(t("c.met_historial_mas", { n: hist.quedan }), (e) => masHistorial(e, g, hist.visibles.length))}</td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {pubs.quedan > 0 && <div className="mt-3">{botonMas(t("c.met_pubs_mas", { n: pubs.quedan }), masPubs)}</div>}
      </div>
    </>
  );
}

export function CMetricas() {
  const { t, idioma } = useIdioma();
  const metricas = useCarga<{ metricas: Metrica[]; proxima_lectura_en?: string | null }>("/api/metricas");
  const pubs = useCarga<{ publicaciones: Pub[] }>("/api/publicaciones");
  const cuentas = useCarga<{ cuentas: Cuenta[] }>("/api/cuentas");
  // A5: si Zernio no da la analítica (sin contratar o falla), llega null o falla la carga y no sale nada.
  const zernio = useCarga<{ analitica: AnaliticaZernioDatos }>("/api/metricas/zernio");
  const metas = useCarga<{ metas: Metas }>("/api/metas"); // si falla, las metas no salen (como en Inicio)
  const ganchos = useCargaConPermiso<DatosGanchos>("/api/ganchos/aprenden");
  const [leyendo, setLeyendo] = useState(false);
  // Día local de hoy para las series por día; se recalcula tras «Leer ahora» (la visita puede cruzar la medianoche).
  const [hoy, setHoy] = useState(() => diaLocal(new Date().toISOString()));
  const [fallo, setFallo] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoLectura | null>(null);
  const ganadores = useCarga<DatosGanadores>("/api/ganadores");
  const [marcando, setMarcando] = useState<string | null>(null);
  const [marcada, setMarcada] = useState(false);
  // Las marcadas en esta visita se recuerdan aquí para enseñar el chip sin esperar a que GET /api/ganadores vuelva.
  const [marcadasAhora, setMarcadasAhora] = useState<string[]>([]);
  const falloRed = useFalloRed();
  const [reintentarLectura, setReintentarLectura] = useState(false);
  // FR-030 (regla 31): umbral de «pegando» de la marca; se edita aquí y se guarda con PUT /api/marca { umbral_pegando }.
  const umbralActual = ganadores.carga.cargando ? undefined : ganadores.carga.datos?.umbral_pegando;
  const [umbralTexto, setUmbralTexto] = useState("");
  const [guardandoUmbral, setGuardandoUmbral] = useState(false);
  const [umbralMensaje, setUmbralMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => {
    if (umbralActual !== undefined) setUmbralTexto(String(umbralActual));
  }, [umbralActual]);

  async function guardarUmbral() {
    const n = leerUmbral(umbralTexto);
    if (n === null) return setUmbralMensaje({ ok: false, texto: t("pub3.umbral_invalido") });
    setGuardandoUmbral(true);
    setUmbralMensaje(null);
    const r = await llamar<{ umbral_pegando: number }>("/api/marca", { metodo: "PUT", cuerpo: { umbral_pegando: n } });
    setGuardandoUmbral(false);
    if (r.error) return setUmbralMensaje({ ok: false, texto: r.error.codigo === "error_red" ? t("app.error_red") : r.error.codigo === "datos_invalidos" ? t("pub3.umbral_invalido") : r.error.mensaje });
    setUmbralMensaje({ ok: true, texto: t("pub3.umbral_guardado", { n: formatoMetrica(r.datos.umbral_pegando, idioma) ?? String(n) }) });
    ganadores.recargar();
  }

  async function leerAhora() {
    setLeyendo(true);
    setFallo(null);
    setReintentarLectura(false);
    setResultado(null);
    const r = await llamar<ResultadoLectura>("/api/metricas/leer-ahora", { metodo: "POST" });
    setLeyendo(false);
    if (r.error) {
      const f = falloRed(r.error, r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
      setReintentarLectura(f.sinRed);
      return setFallo(f.texto);
    }
    setResultado(r.datos);
    setHoy(diaLocal(new Date().toISOString()));
    metricas.recargar();
    if (r.datos.actualizadas > 0) pubs.recargar();
    ganadores.recargar();
  }

  async function marcarGanador(publicacion_id: string) {
    setMarcando(publicacion_id);
    setFallo(null);
    setMarcada(false);
    const r = await llamar("/api/ganadores", { metodo: "POST", cuerpo: { publicacion_id } });
    setMarcando(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setMarcada(true);
    setMarcadasAhora((a) => [...a, publicacion_id]);
    ganadores.recargar();
  }

  // Búsquedas por id en Map (no un find por fila): la tabla y las gráficas las llaman una vez por lectura.
  const listaPubs = pubs.carga.cargando ? undefined : pubs.carga.datos?.publicaciones;
  const listaCuentas = cuentas.carga.cargando ? undefined : cuentas.carga.datos?.cuentas;
  const pubPorId = useMemo(() => new Map((listaPubs ?? []).map((p) => [p.id, p])), [listaPubs]);
  const cuentaPorId = useMemo(() => new Map((listaCuentas ?? []).map((c) => [c.id, c])), [listaCuentas]);
  // Fechas de publicación: con ellas, un reel antiguo leído por primera vez no infla las series por día.
  const fechas = useMemo(() => (listaPubs ? fechasDe(listaPubs) : undefined), [listaPubs]);
  const publicadas = useMemo(() => (listaPubs ?? []).filter((p) => p.estado === "publicada"), [listaPubs]);

  const redPub = (id: string): string | null => {
    const cuenta = pubs.carga.cargando ? undefined : pubs.carga.datos?.publicaciones.find((p) => p.id === id)?.cuenta_social_id;
    return (cuentas.carga.cargando ? undefined : cuentas.carga.datos?.cuentas.find((c) => c.id === cuenta)?.red) ?? null;
  };
  const nombrePub = (id: string): string => {
    const p = pubPorId.get(id);
    if (!p) return id;
    const c = cuentaPorId.get(p.cuenta_social_id);
    return `${c ? `@${c.usuario}` : "—"} · ${fecha(p.publicada_en ?? p.creado_en, idioma)}`;
  };

  /** Etiqueta corta para el eje de barras: solo la fecha de publicación (la cuenta suele ser la misma en todas). */
  const fechaPub = (id: string): string => {
    const p = pubPorId.get(id);
    if (!p) return id;
    const d = new Date(p.publicada_en ?? p.creado_en);
    return Number.isNaN(d.getTime()) ? id : d.toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const fallido = metricas.carga.cargando ? undefined : metricas.carga.fallo;
  const lista: Metrica[] = metricas.carga.cargando ? [] : (metricas.carga.datos?.metricas ?? []);
  // B5: se calcula al pintar; la línea se pone al día al recargar Métricas (p. ej. tras «Leer ahora»).
  const proximaLectura = metricas.carga.cargando ? null : textoProximaLectura(metricas.carga.datos?.proxima_lectura_en, new Date(), t as Traducir);
  const datosGan: DatosGanadores | null = ganadores.carga.cargando ? null : (ganadores.carga.datos ?? null);
  const conBoton = filasConBotonGanador(lista, datosGan);

  const num = (n: number | null) => numero(n, idioma);
  const umbral = formatoMetrica(umbralActual ?? 10_000, idioma) ?? "10.000";
  // Con las publicaciones aún cargando no se sabe su fecha y un reel antiguo inflaría las cifras: se espera a tenerlas.
  const semana = metricas.carga.cargando || pubs.carga.cargando || !lista.length ? null : resumenPeriodo({ lecturas: lista, publicaciones: listaPubs ?? null, hoy, dias: 7 });
  const ganchoPub = (id: string) => pubPorId.get(id)?.gancho?.trim() || nombrePub(id);

  // «Lo que mejor te va»: solo lo que ya dicen los datos; lo que falte, no sale.
  const mejorHora = zernio.carga.cargando ? undefined : horasLocales(zernio.carga.datos?.analitica?.horas ?? [])[0];
  const mejorGancho = ganchos.carga.cargando ? undefined : ganchos.carga.datos?.mejores[0];
  const mejorVideo = ultimaPorVideo(lista).filter((x) => x.vistas !== null).sort((a, b) => (b.vistas as number) - (a.vistas as number))[0];
  // El 1 de enero de 2024 fue lunes, y `dia` 0 es lunes.
  const diaSemana = (dia: number) => {
    const d = new Date(Date.UTC(2024, 0, 1 + dia)).toLocaleDateString(localDe(idioma), { weekday: "long", timeZone: "UTC" });
    return d.charAt(0).toUpperCase() + d.slice(1);
  };

  /** Chips de ganador y «pegando» de una publicación y, en su lectura más reciente, el botón para marcarla a mano (sin caja: la pone la tabla). */
  const marcas = (m: Metrica) => {
    const propias = marcasPublicacion(m.publicacion_id, datosGan);
    const ganador = propias.ganador ?? (marcadasAhora.includes(m.publicacion_id) ? "manual" : null);
    const pegando = propias.pegando;
    const boton = conBoton.has(m.id) && !ganador;
    if (!ganador && !pegando && !boton) return null;
    return (
      <>
        {ganador && <span className="chip ok">{t(ganador === "p80" ? "p.gan_chip_p80" : "p.gan_chip_manual")}</span>}
        {pegando && <span className="chip aviso">{t("d7.publicar.tri_despegando")}</span>}
        {boton && (
          <button className="btn btn-borde btn-peq" disabled={marcando !== null} onClick={() => void marcarGanador(m.publicacion_id)}>
            <Trophy className="i14" />
            {marcando === m.publicacion_id ? t("p.gan_marcando") : t("p.gan_marcar")}
          </button>
        )}
      </>
    );
  };

  return (
    <Pantalla
      titulo="c.titulo_metricas"
      texto={proximaLectura ? `${t("d7.publicar.met_sub")} ${proximaLectura}.` : t("d7.publicar.met_sub")}
      acciones={<button type="button" className="btn btn-primario" disabled={leyendo} onClick={() => void leerAhora()}><RefreshCw />{t(leyendo ? "d7.publicar.met_actualizando" : "d7.publicar.met_actualizar")}</button>}
    >
      <PestanasMetricas actual="/metricas" />
      {resultado && <p role="status" className="aviso-caja info">{textoResultadoLectura(resultado, t as Traducir)}</p>}
      {fallo && (
        <div role="alert" className="aviso-caja flex flex-wrap items-center gap-3 [overflow-wrap:anywhere]">
          <span className="min-w-0 flex-1">{fallo}</span>
          {reintentarLectura && <BotonReintentar alPulsar={() => void leerAhora()} desactivado={leyendo} />}
        </div>
      )}
      {marcada && <p role="status" className="aviso-caja info">{t("p.gan_marcado")}</p>}

      {metricas.carga.cargando ? (
        <>
          <div className="tres" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="esqueleto h-[140px]" />)}</div>
          <div className="esqueleto h-[290px]" aria-hidden="true" />
        </>
      ) : fallido ? (
        <AvisoFallo tipo={fallido} reintentar={metricas.recargar} />
      ) : lista.length === 0 ? (
        <Vacio texto={t("c.met_vacio")} boton={t("vacio.ir_publicar")} href="/publicar" />
      ) : (
        <>
          {semana && (
            <div className="tres" role="group" aria-label={t("d7.publicar.met_semana")}>
              <Cifra valor={num(semana.actual.vistas)} texto={t("d7.publicar.met_vistas")} cambio={semana.cambio.vistas} antes={semana.anterior.vistas} />
              <Cifra valor={num(semana.actual.interacciones)} texto={t("d7.publicar.met_reacciones")} cambio={semana.cambio.interacciones} antes={semana.anterior.interacciones} />
              <Cifra valor={semana.actual.engagement === null ? "—" : porcentaje(semana.actual.engagement, idioma)} texto={t("d7.publicar.met_reaccion")} cambio={semana.cambio.engagement} antes={semana.anterior.engagement} />
            </div>
          )}
          <div className={mejorHora || mejorGancho || mejorVideo ? "dos a" : undefined}>
            <VistasPorDia lecturas={lista} hoy={hoy} fechas={fechas} />
            {(mejorHora || mejorGancho || mejorVideo) && (
              <section className="caja" aria-labelledby="titulo-mejor">
                <h2 id="titulo-mejor">{t("d7.publicar.met_mejor")}</h2>
                <ul className="lista mt">
                  {mejorHora && (
                    <li><Clock aria-hidden="true" /><div className="crece"><b>{t("d7.publicar.met_mejor_hora", { dia: diaSemana(mejorHora.dia), hora: `${mejorHora.hora}:00` })}</b><p className="xs">{t("d7.publicar.met_mejor_hora_linea")}</p></div></li>
                  )}
                  {mejorGancho && (
                    <li><Sparkles aria-hidden="true" /><div className="crece [overflow-wrap:anywhere]"><b>{mejorGancho.gancho}</b><p className="xs">{t("d7.publicar.met_mejor_gancho", { n: num(mejorGancho.vistas_24h) })}</p></div></li>
                  )}
                  {mejorVideo && (
                    <li><Trophy aria-hidden="true" /><div className="crece [overflow-wrap:anywhere]"><b>{ganchoPub(mejorVideo.publicacion_id)}</b><p className="xs">{t("d7.publicar.met_mejor_video", { n: num(mejorVideo.vistas) })}</p></div></li>
                  )}
                </ul>
                <Link className="btn btn-borde mt w-full" href="/calendario">{t("d7.publicar.met_ir_calendario")}</Link>
              </section>
            )}
          </div>
        </>
      )}

      {/* La key rehace el estado local si las metas guardadas cambian (como en Inicio). */}
      {!metas.carga.cargando && metas.carga.datos?.metas && !metricas.carga.cargando && !fallido && !pubs.carga.cargando && (
        <MetasDelMes key={JSON.stringify(metas.carga.datos.metas)} metas={metas.carga.datos.metas} actual={actualMes({ lecturas: lista, publicaciones: listaPubs ?? null, hoy })} hoy={hoy} />
      )}

      <section className="caja" aria-labelledby="titulo-ganadores">
        <h2 id="titulo-ganadores">{t("p.gan_titulo")}</h2>
        <p className="xs">{t("d7.publicar.met_ganadores_linea")}</p>
        <div className="mt">
          {ganadores.carga.cargando ? (
            <Esqueleto filas={2} />
          ) : ganadores.carga.fallo ? (
            <AvisoFallo tipo={ganadores.carga.fallo} reintentar={ganadores.recargar} />
          ) : (
            <>
              {ganadores.carga.datos.aviso && <p className="aviso-caja info mb-2 [overflow-wrap:anywhere]" role="note">{textoIdioma(ganadores.carga.datos.aviso, ganadores.carga.datos.aviso_en, idioma)}</p>}
              {ganadores.carga.datos.ganadores.length === 0 ? (
                <p className="vacio !py-5">{t("p.gan_vacio")}</p>
              ) : (
                <ul className="lista">
                  {ganadores.carga.datos.ganadores.map((g) => {
                    const version = g.publicacion_id ? (pubPorId.get(g.publicacion_id)?.version_id ?? null) : null;
                    const nombre = g.publicacion_id ? ganchoPub(g.publicacion_id) : t("pub3.gan_sin_pub");
                    return (
                      <li key={`${g.huella_dhash}-${g.motivo}`}>
                        <PosterReel versionId={version} className="h-[78px] w-[44px] rounded-[var(--r-campo)]" />
                        <div className="crece [overflow-wrap:anywhere]">
                          <b>{nombre}</b>
                          <p className="xs">{[g.vistas !== null && t("p.gan_vistas", { n: num(g.vistas) }), g.publicacion_id && nombre !== nombrePub(g.publicacion_id) && nombrePub(g.publicacion_id)].filter(Boolean).join(" · ")}</p>
                        </div>
                        <span className="chip ok">{t(g.motivo === "p80" ? "d7.publicar.met_ganador" : "d7.publicar.met_marcado")}</span>
                        {g.pegando && <span className="chip aviso">{t("d7.publicar.tri_despegando")}</span>}
                        {version && <Link className="btn btn-borde btn-peq" href={`/publicar?version=${encodeURIComponent(version)}`} aria-label={t("d7.publicar.met_volver_subir_aria", { nombre })}>{t("d7.publicar.met_volver_subir")}</Link>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {Object.keys(ganadores.carga.datos.p80).length > 0 && <p className="ay">{t("p.gan_umbral", { n: Object.entries(ganadores.carga.datos.p80).map(([red, v]) => `${formatoMetrica(v, idioma) ?? "—"} (${red})`).join(" · ") })}</p>}
            </>
          )}
        </div>
      </section>

      <div className="pila j">
        {lista.length > 0 && (
          <details className="mas">
            <summary><ChartColumn aria-hidden="true" /><span>{t("d7.publicar.met_todas")} <small>{t("d7.publicar.met_todas_nota")}</small></span><ChevronDown aria-hidden="true" /></summary>
            <div><TablaLecturas lecturas={lista} fechas={fechas} nombre={nombrePub} marcas={marcas} /></div>
          </details>
        )}
        {/* Decisión 3.6 (diseño 2026-12-16-ganchos-que-aprenden §6): «Tus ganchos», el mismo bloque que Ajustes. Solo lee. */}
        <TarjetaTusGanchos {...ganchos} />
        {!metricas.carga.cargando && !fallido && (
          <details className="mas">
            <summary><ChartLine aria-hidden="true" /><span>{t("d7.publicar.met_graficos")}</span><ChevronDown aria-hidden="true" /></summary>
            <div className="flex flex-col gap-4">
              <AnaliticaZernio datos={zernio.carga.cargando ? null : (zernio.carga.datos?.analitica ?? null)} />
              <GraficosMetricas lecturas={lista} nombre={nombrePub} corto={fechaPub} />
              <GraficosMas lecturas={lista} pubs={publicadas} hoy={hoy} fechas={fechas} nombre={nombrePub} corto={fechaPub} />
            </div>
          </details>
        )}
        {listaPubs && <PublicadasVista pubs={listaPubs} nombre={nombrePub} red={redPub} />}
        <details className="mas">
          <summary><Bell aria-hidden="true" /><span>{t("d7.publicar.met_umbral")} <small>{t("d7.publicar.met_umbral_nota", { n: umbral })}</small></span><ChevronDown aria-hidden="true" /></summary>
          <div>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!guardandoUmbral) void guardarUmbral(); }}>
              <label className="flex min-w-0 flex-col">
                <span className="et">{t("d7.publicar.met_umbral_campo")}</span>
                <input type="text" inputMode="numeric" className="campo !w-40" value={umbralTexto} onChange={(e) => { setUmbralTexto(e.target.value); setUmbralMensaje(null); }} aria-describedby="ayuda-umbral" disabled={umbralActual === undefined} />
              </label>
              <button type="submit" className="btn btn-borde" disabled={guardandoUmbral || umbralActual === undefined}>{guardandoUmbral ? t("pub3.umbral_guardando") : t("pub3.umbral_guardar")}</button>
              <span id="ayuda-umbral" className="xs basis-full">{t("d7.publicar.met_umbral_ayuda")}</span>
              {umbralMensaje && <span role={umbralMensaje.ok ? "status" : "alert"} className={`basis-full ${umbralMensaje.ok ? "sub" : "aviso-caja"}`}>{umbralMensaje.texto}</span>}
            </form>
          </div>
        </details>
      </div>
    </Pantalla>
  );
}
