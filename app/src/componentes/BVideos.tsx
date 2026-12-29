"use client";
// Pantalla Vídeos (D.7, sección «videos» de docs/maqueta-nueva.html): soltar un vídeo, elegir un clip (lleva a Editar, /versiones) y,
// debajo, los originales (transcribir, recortar; lo demás, plegado en «Opciones de este vídeo»). Los guiones viven en /guiones.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Clapperboard, File, FileAudio, FileText, FileVideo, Film, Folder, Link2, Palette, Scissors, Settings2, Trash2, Upload, X } from "lucide-react";
import { llamar } from "@/lib/llamar";
import type { TrabajoVisto } from "@/lib/seguir-trabajo";
import { cuerpoSubirBruto, cuerpoRecortar, resumenSubida, claveMotivoSaltado, type TipoSubida, type Saltado, minutosSegundos, errorDeResultado, tituloBruto, conAyudaDescarga, pideAceptarGrande, conAceptarGrande, gbDeMensaje, conGuion, escucharSubirBruto, type GuionDeSubida } from "@/lib/pantallas-b";
import { subirArchivoBruto } from "@/lib/edicion-ui";
import { destinoGuiones, guionDeGrabar } from "@/lib/guiones-ui";
import { chipEstado, duracion, filtrarGaleria, leerGaleria, nombreBruto, tramo, type BrutoGaleria, type ClipGaleria, type FiltroGaleria } from "@/lib/galeria-vista";
import { iniciarSonidos, sonar } from "@/lib/sfx";
import { Pantalla } from "./Pantalla";
import { AvisoFallo, Vacio } from "./Estados";
import { Foto } from "./Inicio";
import { SeguirTrabajo } from "./SeguirTrabajo";
import { EsqueletoFilas } from "./PBiblioteca";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { VMarco } from "./VTarjetaVideo";

/** F3 · Fila de una lista dentro de una tarjeta (separadas por una línea, como las filas de tabla de la maqueta). */
const FILA = "border-t border-[var(--borde)] py-3.5 first:border-t-0 first:pt-0 last:pb-0";

/** F3 · Pestaña de la pieza «pestanas» hecha con un radio (`.pestanas` solo da estilo a <button>): el radio sigue
 *  siendo el control (flechas del teclado, lector de pantalla) y el foco se ve en la pestaña. */
const PESTANA =
  "relative inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--r-campo)] px-[13px] py-[7px] text-[13px] font-semibold text-[var(--texto-2)] transition-all has-[:checked]:bg-[var(--solido)] has-[:checked]:text-[var(--texto)] has-[:checked]:shadow-[0_1px_3px_rgb(15_26_51/.12)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--enfasis)]";
const ICONO_TIPO = { archivo: File, carpeta: Folder, enlace: Link2 } as const;

interface Bruto { id: string; origen: "archivo" | "youtube" | "url" | "grabacion"; url: string | null; nombre: string | null; creado_en: string; ruta?: string | null; duracion_s: number | null; transcripcion_ruta: string | null; guion_id?: string | null; guion_tema?: string | null }
interface Clip { id: string; inicio_s: number; fin_s: number; puntuacion: number | null }
interface Seguido { id: string; etiqueta: "b.vid.descarga" | "b.vid.transcripcion" | "b.vid.recorte" | "b.vid.completo_trabajo"; bruto?: string; url?: string }

function useTextoError() {
  const { t } = useIdioma();
  return (e: { codigo: string; mensaje: string }) => (e.codigo === "error_red" ? t("app.error_red") : e.mensaje);
}

function Clips({ brutoId }: { brutoId: string }) {
  const { t } = useIdioma();
  const { carga, recargar } = useCarga<{ clips: Clip[] }>(`/api/brutos/${brutoId}/clips`);
  if (carga.cargando) return <EsqueletoFilas filas={2} />;
  if (carga.fallo) return <AvisoFallo tipo={carga.fallo} reintentar={recargar} />;
  if (carga.datos.clips.length === 0) return <p className="sub">{t("b.vid.vacio_clips")}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {carga.datos.clips.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--borde)] bg-[var(--solido)] px-3 py-2">
          <span className="ff-e2-mini" aria-hidden="true">
            <VMarco poster={`/api/clips/${encodeURIComponent(c.id)}/poster`} video={null} vivo={false} play={false} respaldo={`${minutosSegundos(c.inicio_s)}–${minutosSegundos(c.fin_s)}`} />
          </span>
          <span className="font-semibold tabular-nums">{minutosSegundos(c.inicio_s)}–{minutosSegundos(c.fin_s)}</span>
          <span className={`chip ${c.puntuacion === null ? "gris" : "ok"}`}>{c.puntuacion === null ? t("b.vid.sin_puntuacion") : t("b.vid.puntuacion", { n: Math.round(c.puntuacion * 100) / 100 })}</span>
          <Link className="btn btn-borde btn-peq ml-auto" href={`/versiones?clip=${encodeURIComponent(c.id)}`}><Clapperboard className="i14" />{t("b.vid.hacer_versiones")}</Link>
        </li>
      ))}
    </ul>
  );
}

const FILTROS_CLIPS = [
  { id: "todos", clave: "v2.filtro.todos" },
  { id: "sin_editar", clave: "v2.filtro.sin_editar" },
  { id: "con_versiones", clave: "d7.inicio.filtro_listos" },
] as const satisfies readonly { id: FiltroGaleria; clave: string }[];

type TrabajoClip = { tipo: string; estado: string; progreso: number; dominio?: { clip_id?: unknown } | null };

/** «Tus clips» (GET /api/galeria): los de todos los vídeos, con su estado; pulsar uno lo abre en Editar. */
function MisClips({ galeria, alOpciones, alCambiar }: { galeria: BrutoGaleria[]; alOpciones: (bruto: string) => void; alCambiar: () => void }) {
  const { t, idioma } = useIdioma();
  const [filtro, setFiltro] = useState<FiltroGaleria>("todos");
  /** Lo que lleva cada edición en marcha, en %, por clip. */
  const [montando, setMontando] = useState<Record<string, number>>({});
  const hayMontando = galeria.some((b) => b.clips.some((c) => c.estado === "editando"));
  const cambiar = useRef(alCambiar);
  useEffect(() => {
    cambiar.current = alCambiar;
  });
  // Mientras se monta alguno, se relee la cola cada 5 s (como en Inicio); al acabar una edición, también los clips.
  useEffect(() => {
    if (!hayMontando) return;
    let vivo = true;
    let antes: number | null = null;
    const leer = async () => {
      const r = await llamar<{ trabajos?: TrabajoClip[] }>("/api/trabajos");
      if (!vivo || r.error) return;
      const enMarcha = (r.datos.trabajos ?? []).filter((x) => x.tipo === "reelkit" && (x.estado === "en_curso" || x.estado === "en_cola") && typeof x.dominio?.clip_id === "string");
      const pct: Record<string, number> = {};
      for (const x of enMarcha) pct[x.dominio!.clip_id as string] = Math.max(pct[x.dominio!.clip_id as string] ?? 0, Math.round(Math.min(Math.max(x.progreso || 0, 0), 1) * 100));
      setMontando(pct);
      if (enMarcha.length === 0 || (antes !== null && enMarcha.length < antes)) cambiar.current();
      antes = enMarcha.length;
    };
    void leer();
    const reloj = setInterval(() => void leer(), 5000);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [hayMontando]);

  const estado = (c: ClipGaleria) => {
    if (c.estado === "versiones") return t("d7.inicio.estado_listo");
    if (c.estado === "editando" && montando[c.id] !== undefined) return t("d7.inicio.estado_montando", { n: montando[c.id] });
    return t(chipEstado(c.estado).clave);
  };
  const vista = filtrarGaleria(galeria, { filtro, orden: "recientes", q: "" });
  return (
    <section className="flex flex-col gap-4" aria-labelledby="vid-tus-clips">
      <div className="fila e">
        <h2 id="vid-tus-clips">{t("d7.inicio.tus_clips")}</h2>
        <div className="tabs" role="group" aria-label={t("d7.inicio.clips_ver")}>
          {FILTROS_CLIPS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === filtro} onClick={() => setFiltro(f.id)}>{t(f.clave)}</button>
          ))}
        </div>
      </div>
      {vista.length === 0 && <p className="vacio" role="status">{t("d7.inicio.clips_vacio")}</p>}
      {vista.map((b) => {
        const nombre = nombreBruto(b, idioma, t("v2.bruto_sin_nombre"));
        return (
          <section key={b.id} aria-label={nombre}>
            <div className="fila">
              <b className="min-w-0 font-semibold [overflow-wrap:anywhere]">{nombre}</b>
              <span className="xs">
                {b.duracion_s !== null && `${duracion(b.duracion_s)} · `}
                {b.clips.length === 1 ? t("v2.un_clip") : t("v2.n_clips", { n: b.clips.length })}
              </span>
              <button type="button" className="btn btn-texto btn-peq der-a" aria-label={t("d7.inicio.opciones_de", { video: nombre })} onClick={() => alOpciones(b.id)}>{t("d7.inicio.opciones_video")}</button>
            </div>
            <ul className="rejilla-clips mt-2">
              {b.clips.map((c) => (
                <li key={c.id}>
                  {/* Como en Editar (F2-7): la foto es la del último editado y se abre ese. */}
                  <Link className="tarj" href={`/versiones?clip=${encodeURIComponent(c.clip_editado_id ?? c.id)}`}>
                    <Foto src={c.poster ?? `/api/clips/${encodeURIComponent(c.id)}/poster`}>
                      <span className="ar"><span className="chip">{estado(c)}</span></span>
                      <span className="dur">{duracion(c.duracion_s)}</span>
                    </Foto>
                    <span className="pie">
                      <b className="line-clamp-3">{c.primera_frase || tramo(c.inicio_s, c.fin_s)}</b>
                      {c.gancho_pt !== null && <span className="xs">{t("d7.inicio.gancho", { n: c.gancho_pt })}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

/** Mejoras 19-dic: «Vídeo completo» sirve hasta esto (el modo tramo del motor recortar). */
const COMPLETO_MAX_S = 90;

type PedidoBruto = "transcribir" | "recortar" | "completo";
/** Fase 4.3: `persona` = a quién sigue la cámara («izquierda» o «derecha»; sin ella, a quien habla). */
type CuerpoRecorte = { max_clips?: number; persona?: "izquierda" | "derecha" };

/** F5-5: los originales borrados, con «Recuperar». Vacía, no se ve. */
function Papelera({ alRecuperar }: { alRecuperar: () => void }) {
  const { t, idioma } = useIdioma();
  const textoError = useTextoError();
  const p = useCarga<{ brutos: Bruto[] }>("/api/brutos/papelera");
  const [fallo, setFallo] = useState<string | null>(null);
  const lista = p.carga.cargando || p.carga.fallo ? [] : p.carga.datos.brutos;
  if (!lista.length) return null;
  async function recuperar(id: string) {
    const r = await llamar(`/api/brutos/${encodeURIComponent(id)}/recuperar`, { metodo: "POST" });
    if (r.error) return setFallo(textoError(r.error));
    p.recargar();
    alRecuperar();
  }
  return (
    <details className="mas">
      <summary><Trash2 aria-hidden="true" /><span>{t("d7.inicio.papelera")} <small>{lista.length}</small></span><ChevronDown aria-hidden="true" /></summary>
      <div>
      <p className="xs">{t("b.vid.papelera_sub")}</p>
      <ul className="lista">
        {lista.map((b) => {
          const titulo = tituloBruto(b, idioma);
          return (
            <li key={b.id}>
              <span className="crece [overflow-wrap:anywhere]">{"texto" in titulo ? titulo.texto : t("b.vid.subido_el", { fecha: titulo.subido })}</span>
              <button type="button" className="btn btn-borde btn-peq" onClick={() => void recuperar(b.id)}>{t("b.vid.recuperar")}</button>
            </li>
          );
        })}
      </ul>
      {fallo && <p role="alert" className="aviso-caja mt-2">{fallo}</p>}
      </div>
    </details>
  );
}

function FilaBruto({ b, alPedir, alBorrado, claveClips, resaltado, pidiendo }: { b: Bruto; alPedir: (tipo: PedidoBruto, id: string, cuerpo?: CuerpoRecorte) => void; alBorrado: () => void; claveClips: number; /** Sube cada vez que se pide señalar esta fila; 0 = no. */ resaltado?: number; pidiendo?: boolean }) {
  const { t, idioma } = useIdioma();
  const textoError = useTextoError();
  const titulo = tituloBruto(b, idioma);
  const [verClips, setVerClips] = useState(false);
  /** N4 · SC-003: «Cuántos clips» opcional (vacío = según la duración). */
  const [cuantos, setCuantos] = useState("");
  const cuerpoCuantos = cuerpoRecortar(cuantos);
  const [persona, setPersona] = useState<"auto" | "izquierda" | "derecha">("auto");
  const conPersona = persona === "auto" ? {} : { persona };
  const transcrito = b.transcripcion_ruta !== null;
  /** Mejoras 19-dic: transcrito, «Transcribir» pasa a «Volver a transcribir» con confirmación; borrar el original, también. */
  const [confirmar, setConfirmar] = useState<"transcribir" | "borrar" | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [falloBorrar, setFalloBorrar] = useState<string | null>(null);
  /** Quien llega con ?bruto= (o desde «Opciones de este vídeo» de sus clips) las ve abiertas. */
  const [opciones, setOpciones] = useState(false);
  const largo = b.duracion_s !== null && b.duracion_s > COMPLETO_MAX_S;
  const fila = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (resaltado) {
      setOpciones(true);
      fila.current?.scrollIntoView?.({ block: "center" });
      fila.current?.focus();
    }
  }, [resaltado]);

  async function borrar() {
    setBorrando(true);
    setFalloBorrar(null);
    const r = await llamar(`/api/brutos/${encodeURIComponent(b.id)}`, { metodo: "DELETE" });
    setBorrando(false);
    // 404: ya no estaba (otra pestaña): la lista se pone al día igual.
    if (r.error && r.estado !== 404) return setFalloBorrar(textoError(r.error));
    setConfirmar(null);
    alBorrado();
  }

  return (
    <li ref={fila} id={`bruto-${b.id}`} tabIndex={resaltado ? -1 : undefined} className={`${FILA} ${resaltado ? "rounded-xl outline-2 outline-offset-4 outline-[var(--enfasis)]" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="ff-e2-mini" aria-hidden="true">
          <VMarco poster={`/api/brutos/${encodeURIComponent(b.id)}/poster`} video={null} vivo={false} play={false} respaldo={"texto" in titulo ? titulo.texto : t("b.vid.subido_el", { fecha: titulo.subido })} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip gris">{t(`b.vid.origen_${b.origen}`)}</span>
            <span className={`chip ${transcrito ? "ok" : "aviso"}`}>{transcrito ? t("b.vid.transcrito") : t("b.vid.sin_transcribir")}</span>
            <span className="sub">{t("b.vid.duracion", { d: minutosSegundos(b.duracion_s) })}</span>
          </div>
          {b.guion_tema && <p className="sub mt-1 flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]"><FileText className="i14 flex-none" aria-hidden="true" />{t("fr016.del_guion", { tema: b.guion_tema })}</p>}
          <p className="mt-1 font-medium [overflow-wrap:anywhere]">{"texto" in titulo ? titulo.texto : t("b.vid.subido_el", { fecha: titulo.subido })}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {!transcrito && <button className="btn btn-borde btn-peq" disabled={pidiendo} onClick={() => alPedir("transcribir", b.id)}><FileAudio className="i14" />{t("b.vid.transcribir")}</button>}
        {transcrito && (
          <>
            <button className="btn btn-borde btn-peq" disabled={!cuerpoCuantos || pidiendo} onClick={() => cuerpoCuantos && alPedir("recortar", b.id, { ...cuerpoCuantos, ...conPersona })}><Scissors className="i14" />{t("b.vid.recortar")}</button>
            <button className="btn btn-borde btn-peq" disabled={largo || pidiendo} aria-describedby={`completo-ayuda-${b.id}`} onClick={() => alPedir("completo", b.id, conPersona)}><Film className="i14" />{t("b.vid.completo")}</button>
          </>
        )}
        <button className="btn btn-texto btn-peq" aria-expanded={verClips} onClick={() => setVerClips(!verClips)}>{verClips ? <ChevronUp className="i14" /> : <ChevronDown className="i14" />}{verClips ? t("b.vid.ocultar_clips") : t("b.vid.ver_clips")}</button>
      </div>
      {!transcrito && <p className="xs mt-1">{t("b.vid.recortar_ayuda")}</p>}
      {transcrito && <p id={`completo-ayuda-${b.id}`} className="xs mt-1">{t(largo ? "b.vid.completo_largo" : "b.vid.completo_ayuda")}</p>}
      {/* Con un número mal escrito dentro, no se puede cerrar: si no, «En clips» saldría apagado sin decir por qué. */}
      <details className="mas mt-3" open={opciones || !cuerpoCuantos} onToggle={(e) => { if (!cuerpoCuantos) e.currentTarget.open = true; setOpciones(e.currentTarget.open); }}>
        <summary><Settings2 aria-hidden="true" />{t("d7.inicio.opciones_video")}<ChevronDown aria-hidden="true" /></summary>
        <div>
          {transcrito && (
            <>
              <label className="et !mt-0" htmlFor={`cuantos-${b.id}`}>{t("n4.cuantos")}</label>
              <input id={`cuantos-${b.id}`} className="!w-28" inputMode="numeric" pattern="[0-9]*" maxLength={2} autoComplete="off" value={cuantos} onChange={(e) => setCuantos(e.target.value)} aria-invalid={!cuerpoCuantos} aria-describedby={`cuantos-ayuda-${b.id}`} />
              <p id={`cuantos-ayuda-${b.id}`} className="ay">{t("n4.cuantos_ayuda")}</p>
              {!cuerpoCuantos && <p role="alert" className="aviso-caja mt-2">{t("n4.cuantos_invalido")}</p>}
              <label className="et" htmlFor={`persona-${b.id}`}>{t("b.vid.persona")}</label>
              <select id={`persona-${b.id}`} className="max-w-full" value={persona} onChange={(e) => setPersona(e.target.value as typeof persona)} aria-describedby={`persona-ayuda-${b.id}`}>
                <option value="auto">{t("b.vid.persona_auto")}</option>
                <option value="izquierda">{t("b.vid.persona_izquierda")}</option>
                <option value="derecha">{t("b.vid.persona_derecha")}</option>
              </select>
              <p id={`persona-ayuda-${b.id}`} className="ay">{t("b.vid.persona_ayuda")}</p>
            </>
          )}
          <div className={`flex flex-wrap gap-2${transcrito ? " mt-4" : ""}`}>
            {transcrito && confirmar !== "transcribir" && <button className="btn btn-borde btn-peq" onClick={() => setConfirmar("transcribir")}><FileAudio className="i14" />{t("b.vid.retranscribir")}</button>}
            {confirmar !== "borrar" && <button className="btn btn-peligro btn-peq" onClick={() => { setFalloBorrar(null); setConfirmar("borrar"); }}><Trash2 className="i14" aria-hidden="true" />{t("b.vid.borrar")}</button>}
          </div>
          {confirmar === "transcribir" && (
            <div role="group" aria-label={t("b.vid.retranscribir")} className="aviso-caja info mt-2 flex flex-col gap-2">
              <span>{t("b.vid.retranscribir_pregunta")}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-borde btn-peq" disabled={pidiendo} onClick={() => { setConfirmar(null); alPedir("transcribir", b.id); }}>{t("b.vid.retranscribir_si")}</button>
                <button type="button" className="btn btn-borde btn-peq" onClick={() => setConfirmar(null)}>{t("b.vid.cancelar")}</button>
              </div>
            </div>
          )}
          {confirmar === "borrar" && (
            <div role="group" aria-label={t("b.vid.borrar")} className="aviso-caja mt-2 flex flex-col gap-2">
              <span>{t("b.vid.borrar_pregunta")}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-peligro btn-peq" disabled={borrando} onClick={() => void borrar()}>{borrando ? t("b.vid.borrando") : t("b.vid.borrar_si")}</button>
                <button type="button" className="btn btn-borde btn-peq" disabled={borrando} onClick={() => setConfirmar(null)}>{t("b.vid.cancelar")}</button>
              </div>
              {falloBorrar && <p role="alert">{falloBorrar}</p>}
            </div>
          )}
        </div>
      </details>
      {verClips && (
        <div className="mt-3">
          <h3 className="titulo-seccion mb-2">{t("b.vid.clips")}</h3>
          <Clips key={claveClips} brutoId={b.id} />
        </div>
      )}
    </li>
  );
}

/** F4a · V2-FR-029: un bruto compartido por enlace (GET /api/central/brutos-enlace). */
export interface BrutoCompartidoVisto { id: string; url: string; titulo: string | null; de: string; creado_en: string }

/** F4a · lista de «Brutos del cliente»: título (o el enlace), quién lo compartió y «Descargar» a este equipo. */
export function ListaBrutosCliente({ brutos, bajando, alDescargar }: { brutos: BrutoCompartidoVisto[]; bajando: Record<string, "va" | "ok" | string>; alDescargar?: (b: BrutoCompartidoVisto) => void }) {
  const { t } = useIdioma();
  if (!brutos.length) return <div className="vacio"><Link2 className="mx-auto mb-2" /><p>{t("v2.f4a.brutos_vacio")}</p></div>;
  return (
    <ul className="flex flex-col">
      {brutos.map((b) => {
        const estado = bajando[b.id];
        const seguro = /^https?:\/\//i.test(b.url) ? b.url : null;
        return (
          <li key={b.id} className={FILA}>
            <div className="flex flex-wrap items-center gap-3">
              <span aria-hidden="true" className="grid size-[38px] flex-none place-items-center rounded-xl bg-[var(--primario-suave)] text-[var(--enfasis)]"><Link2 /></span>
              <div className="min-w-0 flex-1">
                <p className="font-medium [overflow-wrap:anywhere]">{b.titulo ?? b.url}</p>
                <p className="sub [overflow-wrap:anywhere]">
                  {seguro ? <a href={seguro} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">{b.url}</a> : b.url}
                  {b.de && <> · {t("v2.f4a.de", { quien: b.de })}</>}
                </p>
              </div>
              {alDescargar && (
                <button type="button" className="btn btn-borde btn-peq" disabled={estado === "va" || estado === "ok"} onClick={() => alDescargar(b)}>
                  <Upload className="i14 rotate-180" aria-hidden="true" />{estado === "va" ? t("v2.f4a.descargando") : t("v2.f4a.descargar")}
                </button>
              )}
            </div>
            {estado === "ok" && <p role="status" className="sub mt-1.5">{t("v2.f4a.bajado")}</p>}
            {estado && estado !== "va" && estado !== "ok" && <p role="alert" className="aviso-caja mt-1.5">{estado}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** F4a · sección «Brutos del cliente» (solo en modo central: en local la ruta da 404 y la sección no sale). Cualquiera
 *  con acceso al cliente comparte un enlace; «Descargar» lo baja con POST /api/brutos { url } (motor descargar).
 *  Sin `alBajar` («Mis brutos» del usuario, auditoría 18-dic) solo se comparte y se ve: sin «Descargar». */
export function BrutosCliente({ alBajar, pantallaPropia }: { alBajar?: (trabajo: string, url: string) => void; pantallaPropia?: boolean }) {
  const { t } = useIdioma();
  const textoError = useTextoError();
  const [lista, setLista] = useState<BrutoCompartidoVisto[] | null | "fallo">(null);
  const [visible, setVisible] = useState(false);
  /** Por qué no sale la sección (404: sin central; 409: sin cliente elegido): en «Mis brutos» se explica en vez de quedar en blanco. */
  const [oculta, setOculta] = useState<404 | 409 | null>(null);
  const [url, setUrl] = useState("");
  const [titulo, setTitulo] = useState("");
  const [compartiendo, setCompartiendo] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [bajando, setBajando] = useState<Record<string, string>>({});

  async function cargar() {
    // En local la ruta da 404 y ensuciaba la consola: si la sesión dice que no es central, se explica sin llamarla.
    const s = await llamar<{ modo?: unknown }>("/api/sesion");
    if (!s.error && s.datos.modo !== "central") {
      setOculta(404);
      return setVisible(false);
    }
    const r = await llamar<{ brutos: BrutoCompartidoVisto[] }>("/api/central/brutos-enlace");
    if (r.error && (r.estado === 404 || r.estado === 409)) {
      setOculta(r.estado);
      return setVisible(false);
    }
    setOculta(null);
    setVisible(true);
    setLista(r.error ? "fallo" : r.datos.brutos);
  }
  useEffect(() => {
    void cargar();
  }, []);

  async function compartir(ev: React.FormEvent) {
    ev.preventDefault();
    setCompartiendo(true);
    setAviso(null);
    const r = await llamar("/api/central/brutos-enlace", { metodo: "POST", cuerpo: { url: url.trim(), ...(titulo.trim() ? { titulo: titulo.trim() } : {}) } });
    setCompartiendo(false);
    if (r.error) return setAviso({ ok: false, texto: textoError(r.error) });
    setUrl("");
    setTitulo("");
    setAviso({ ok: true, texto: t("v2.f4a.compartido") });
    await cargar();
  }

  async function descargar(b: BrutoCompartidoVisto) {
    setBajando((x) => ({ ...x, [b.id]: "va" }));
    const r = await llamar<{ trabajo_id: string }>("/api/brutos", { metodo: "POST", cuerpo: { url: b.url } });
    if (r.error) return setBajando((x) => ({ ...x, [b.id]: textoError(r.error) }));
    setBajando((x) => ({ ...x, [b.id]: "ok" }));
    alBajar?.(r.datos.trabajo_id, b.url);
  }

  if (!visible) return pantallaPropia && oculta ? <p className="sub">{t(oculta === 409 ? "v2.f4a.brutos_sin_cliente" : "v2.f4a.brutos_solo_central")}</p> : null;
  return (
    <section className={pantallaPropia ? "contents" : "caja"} aria-labelledby={pantallaPropia ? "titulo-pantalla" : "brutos-cliente"}>
      {!pantallaPropia && (
        <>
          <h2 id="brutos-cliente">{t("v2.f4a.brutos")}</h2>
          <p className="xs mt-1">{t("v2.f4a.brutos_sub")}</p>
        </>
      )}
      <form onSubmit={compartir} className={pantallaPropia ? "caja pila" : "mt-3 flex flex-wrap items-end gap-3"}>
        <div className="min-w-0 flex-1 basis-56">
          <label className="et !mt-0" htmlFor="bc-url">{t("v2.f4a.compartir_url")}</label>
          <input id="bc-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        </div>
        <div className="min-w-0 flex-1 basis-40">
          <label className="et !mt-0" htmlFor="bc-titulo">{t("v2.f4a.compartir_titulo")}</label>
          <input id="bc-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} autoComplete="off" />
        </div>
        <button className={`btn ${pantallaPropia ? "btn-primario justify-self-start" : "btn-borde"}`} disabled={compartiendo || !/^https?:\/\/\S+$/i.test(url.trim())}><Link2 />{compartiendo ? t("v2.f4a.compartiendo") : t(pantallaPropia ? "d7.inicio.brutos_boton" : "v2.f4a.compartir")}</button>
      </form>
      {aviso && <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja ${pantallaPropia ? "" : "mt-3"} ${aviso.ok ? "info" : ""}`}>{aviso.texto}</p>}
      <div className={pantallaPropia ? "caja" : "mt-3"}>
        {pantallaPropia && <h2 className="mb-3">{t("d7.inicio.brutos_lista")}</h2>}
        {lista === null ? <EsqueletoFilas filas={2} /> : lista === "fallo" ? <AvisoFallo tipo="red" reintentar={() => void cargar()} /> : <ListaBrutosCliente brutos={lista} bajando={bajando} alDescargar={alBajar ? (b) => void descargar(b) : undefined} />}
      </div>
    </section>
  );
}

/** Pantalla «Mis vídeos» del cliente (D.7, sección «brutos»): un enlace y un botón. */
export function PantallaBrutos() {
  const { t } = useIdioma();
  return (
    <Pantalla titulo="d7.inicio.brutos" texto={t("d7.inicio.brutos_sub")}>
      <BrutosCliente pantallaPropia />
    </Pantalla>
  );
}

export function BVideos() {
  const { t, idioma } = useIdioma();
  const textoError = useTextoError();
  const brutos = useCarga<{ brutos: Bruto[] }>("/api/brutos");
  const galeria = useCarga<unknown>("/api/galeria");
  const clips = galeria.carga.cargando || galeria.carga.fallo ? [] : (leerGaleria(galeria.carga.datos) ?? []);
  const refrescar = () => {
    brutos.refrescar(); // F7-41: sin desmontar las filas (no se pierde el número de clips que se está escribiendo)
    galeria.refrescar();
  };
  /** Arrastrando un vídeo encima de la zona; y si «Pegar un enlace o subir una carpeta» está abierto. */
  const [encima, setEncima] = useState(false);
  const [otraForma, setOtraForma] = useState(false);
  const [ruta, setRuta] = useState("");
  /** N4 · FR-018: archivo, carpeta o enlace. */
  const [tipoSubida, setTipoSubida] = useState<TipoSubida>("archivo");
  const [resumen, setResumen] = useState<{ subidos: number; saltados: Saltado[] } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [seguidos, setSeguidos] = useState<Seguido[]>([]);
  /** §6.5: brutos con un POST en marcha; sus botones de pedir se desactivan (un doble clic no manda dos). */
  const [pidiendo, setPidiendo] = useState<string[]>([]);
  const [fallidos, setFallidos] = useState<Record<string, string>>({});
  const [claveClips, setClaveClips] = useState(0);
  /** Mejoras 19-dic: el clip que dejó «Vídeo completo» (por trabajo), para ir a editarlo con estilos. */
  const [completos, setCompletos] = useState<Record<string, string>>({});
  /** «Más clips de este vídeo» (galería) llega con ?bruto=<id>: esa fila se señala. */
  const [brutoPedido, setBrutoPedido] = useState<{ id: string | null; vez: number }>({ id: null, vez: 0 });
  const senalar = (id: string | null) => setBrutoPedido((p) => ({ id, vez: p.vez + 1 }));
  useEffect(() => senalar(new URLSearchParams(window.location.search).get("bruto")), []);
  /** FR-046: archivo o enlace de más de 5 GB pendiente de confirmar (se reenvía con aceptar_grande; H36 para enlaces). */
  const [grande, setGrande] = useState<{ cuerpo: { archivo: string } | { url: string }; gb: string | null; fichero?: globalThis.File } | null>(null);
  /** FR-016: el guion del que sale lo que se va a subir (lo pone «Subir el bruto» del guion o del teleprompter). */
  const [guionSubida, setGuionSubida] = useState<GuionDeSubida | null>(null);
  useEffect(() => escucharSubirBruto(window, setGuionSubida), []);
  // Front fácil · Fase 3: los guiones viven en /guiones (los enlaces de antes van allí) y «Grabar y editar» llega con
  // ?grabar=<guion>&tema= para poner el guion en «Subir un vídeo en bruto».
  useEffect(() => {
    const destino = destinoGuiones(window.location.search, window.location.hash);
    if (destino) return window.location.replace(destino);
    const g = guionDeGrabar(window.location.search);
    if (g) setGuionSubida(g);
  }, []);

  useEffect(() => iniciarSonidos(), []); // el primer clic abre el audio: sin él, el navegador no deja sonar

  const alTerminar = (s: Seguido) => (fin: TrabajoVisto) => {
    if (fin.estado === "fallido") {
      const texto = errorDeResultado(fin.resultado, idioma) ?? "";
      setFallidos((f) => ({ ...f, [s.id]: s.etiqueta === "b.vid.descarga" ? conAyudaDescarga(texto, t("n4.descarga_ayuda")) : texto }));
      // H36 (FR-046, regla 45): el enlace de más de 5 GB falla en su trabajo, no al pedirlo: misma confirmación que un archivo.
      const r = fin.resultado as { error?: unknown; codigo?: unknown } | null;
      if (s.url && r?.codigo === "archivo_grande") setGrande({ cuerpo: { url: s.url }, gb: typeof r.error === "string" ? gbDeMensaje(r.error) : null });
    }
    const clip = (fin.resultado as { datos?: { clip_id?: unknown } } | null)?.datos?.clip_id;
    if (s.etiqueta === "b.vid.completo_trabajo" && fin.estado === "hecho" && typeof clip === "string") {
      setCompletos((c) => ({ ...c, [s.id]: clip }));
      sonar("edicion", s.id);
    }
    refrescar();
    setClaveClips((n) => n + 1);
  };

  /** `aceptado`: el archivo o enlace de más de 5 GB que se confirmó; se reenvía tal cual con aceptar_grande. */
  async function subir(ev?: React.FormEvent, aceptado?: { archivo: string } | { url: string }) {
    ev?.preventDefault();
    const aceptarGrande = !!aceptado;
    const base = aceptado ?? cuerpoSubirBruto(ruta, tipoSubida);
    if (!base) return;
    const cuerpo = conGuion(aceptado ? conAceptarGrande(aceptado) : base, guionSubida);
    setFallo(null);
    setGrande(null);
    setResumen(null);
    setSubiendo(true);
    const r = await llamar<{ trabajo_id?: string; bruto?: unknown; brutos?: unknown[]; saltados?: Saltado[] }>("/api/brutos", { metodo: "POST", cuerpo });
    setSubiendo(false);
    if (r.error && !aceptarGrande && "archivo" in base && pideAceptarGrande(r.error, r.estado)) return setGrande({ cuerpo: base, gb: gbDeMensaje(r.error.mensaje) });
    if (r.error) return setFallo(textoError(r.error));
    setRuta("");
    setGuionSubida(null);
    if ("carpeta" in base) setResumen(resumenSubida(r.datos));
    if (r.datos.trabajo_id) setSeguidos((s) => [{ id: r.datos.trabajo_id!, etiqueta: "b.vid.descarga", ...("url" in base && !aceptarGrande ? { url: base.url } : {}) }, ...s]);
    brutos.refrescar(); // F7-41
  }

  /** F1-5: el vídeo elegido o soltado, sin escribir su ruta. */
  async function subirFichero(fichero: globalThis.File, aceptar = false) {
    setFallo(null);
    setGrande(null);
    setResumen(null);
    setSubiendo(true);
    const r = await subirArchivoBruto(fichero, guionSubida?.id, aceptar);
    setSubiendo(false);
    if ("grande" in r) return setGrande({ cuerpo: { archivo: fichero.name }, gb: (fichero.size / 1024 ** 3).toFixed(1), fichero });
    if ("error" in r) return setFallo(r.error ? textoError(r.error) : t("app.error_red"));
    setGuionSubida(null);
    brutos.refrescar(); // F7-41
  }

  async function pedir(tipo: PedidoBruto, id: string, cuerpoRecorte: CuerpoRecorte = {}) {
    setFallo(null);
    setPidiendo((p) => [...p, id]);
    const r =
      tipo === "transcribir"
        ? await llamar<{ trabajo_id: string }>("/api/transcripciones", { metodo: "POST", cuerpo: { video: id } })
        : await llamar<{ trabajo_id: string }>(`/api/brutos/${id}/recortar`, { metodo: "POST", cuerpo: tipo === "completo" ? { completo: true, ...cuerpoRecorte } : cuerpoRecorte });
    setPidiendo((p) => p.filter((x) => x !== id));
    if (r.error) return setFallo(textoError(r.error));
    const etiqueta = tipo === "transcribir" ? "b.vid.transcripcion" : tipo === "completo" ? "b.vid.completo_trabajo" : "b.vid.recorte";
    setSeguidos((s) => [{ id: r.datos.trabajo_id, etiqueta, bruto: id }, ...s]);
  }

  const hayTrabajo = seguidos.length > 0;
  return (
    <Pantalla
      titulo="d7.inicio.videos"
      texto={t("d7.inicio.videos_sub")}
      acciones={<Link className="btn btn-borde" href="/versiones"><Clapperboard aria-hidden="true" />{t("d7.inicio.ir_editar")}</Link>}
    >
      {fallo && <p role="alert" className="aviso-caja">{fallo}</p>}

      <div>
        <form onSubmit={subir} className="pila">
          <div
            className={`suelta-zona${encima ? " encima" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!subiendo) setEncima(true);
            }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => {
              e.preventDefault();
              setEncima(false);
              const f = e.dataTransfer.files?.[0];
              if (f && !subiendo) void subirFichero(f);
            }}
          >
            <Upload aria-hidden="true" />
            <h2>{t("d7.inicio.suelta")}</h2>
            <p className="s">{t("d7.inicio.suelta_sub")}</p>
            <label className={`btn btn-primario has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--enfasis)] ${subiendo ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
              <Upload aria-hidden="true" />
              {subiendo ? t("b.vid.subiendo") : t("d7.inicio.elegir_video")}
              <input
                type="file"
                accept="video/*,.mp4,.mov,.m4v,.mkv,.webm"
                className="sr-only"
                data-vid-archivo
                disabled={subiendo}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void subirFichero(f);
                }}
              />
            </label>
          </div>
          {guionSubida && (
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
              <span id="vid-guion" className="chip min-w-0 !whitespace-normal [overflow-wrap:anywhere]"><FileText className="i14 flex-none" aria-hidden="true" />{t("fr016.grabacion_guion", { tema: guionSubida.tema })}</span>
              <button type="button" className="btn btn-borde btn-peq" aria-describedby="vid-guion" onClick={() => { setGuionSubida(null); document.querySelector<HTMLElement>("[data-vid-archivo]")?.focus(); }}><X className="i14" />{t("fr016.quitar_guion")}</button>
            </div>
          )}
          <details className="mas" open={otraForma} onToggle={(e) => setOtraForma(e.currentTarget.open)}>
            <summary><Link2 aria-hidden="true" />{t("d7.inicio.otra_forma")}<ChevronDown aria-hidden="true" /></summary>
            <div className="flex flex-wrap items-end gap-3">
              <fieldset className="w-full min-w-0">
                <legend className="et">{t("n4.tipo")}</legend>
                <div className="pestanas flex-wrap">
                  {(["archivo", "carpeta", "enlace"] as const).map((tipo) => {
                    const Icono = ICONO_TIPO[tipo];
                    return (
                      <label key={tipo} className={PESTANA}>
                        <input type="radio" name="vid-tipo" className="sr-only" value={tipo} checked={tipoSubida === tipo} onChange={() => { setTipoSubida(tipo); setGrande(null); setResumen(null); }} />
                        <Icono className="i14" />
                        {t(`n4.tipo_${tipo}`)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="min-w-0 flex-1 basis-56">
                <label className="et !mt-0" htmlFor="vid-ruta">{t(tipoSubida === "carpeta" ? "n4.ruta_carpeta" : tipoSubida === "enlace" ? "n4.ruta_enlace" : "b.vid.ruta")}</label>
                <input id="vid-ruta" value={ruta} onChange={(e) => { setRuta(e.target.value); setGrande(null); }} autoComplete="off" aria-describedby="vid-ayuda" />
              </div>
              <button className="btn btn-borde" disabled={subiendo || !cuerpoSubirBruto(ruta, tipoSubida)}><Upload />{subiendo ? t("b.vid.subiendo") : t("b.vid.subir_boton")}</button>
              <p id="vid-ayuda" className="xs w-full">{t(tipoSubida === "carpeta" ? "n4.ayuda_carpeta" : tipoSubida === "enlace" ? "n4.ayuda_enlace" : "b.vid.ruta_ayuda")}</p>
            </div>
          </details>
        </form>
        {resumen && (
          <div role="status" className="aviso-caja info mt-4 flex flex-col gap-1">
            <p className="font-semibold">{resumen.subidos === 1 ? t("n4.subidos_uno") : t("n4.subidos", { n: resumen.subidos })}</p>
            {resumen.saltados.length > 0 && (
              <>
                <p className="font-normal">{t("n4.saltados", { n: resumen.saltados.length })}</p>
                <ul className="list-disc pl-5 font-normal">
                  {resumen.saltados.map((s) => {
                    const clave = claveMotivoSaltado(s.motivo);
                    return <li key={s.nombre} className="[overflow-wrap:anywhere]">{s.nombre}: {clave ? t(clave) : s.motivo}</li>;
                  })}
                </ul>
              </>
            )}
          </div>
        )}
        {grande && (
          <div role="alertdialog" aria-labelledby="grande-titulo" aria-describedby="grande-texto" className="aviso-caja info mt-4 flex flex-col gap-2">
            <p id="grande-titulo" className="font-semibold">{grande.gb ? t("cont5.grande_titulo", { gb: grande.gb }) : t("cont5.grande_titulo_sin")}</p>
            <p id="grande-texto" className="font-normal [overflow-wrap:anywhere]">{t("cont5.grande_texto", { archivo: "url" in grande.cuerpo ? grande.cuerpo.url : (grande.cuerpo.archivo.split("/").pop() ?? "") })}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primario" disabled={subiendo} onClick={() => void (grande.fichero ? subirFichero(grande.fichero, true) : subir(undefined, grande.cuerpo))}>{subiendo ? t("b.vid.subiendo") : t("cont5.grande_subir")}</button>
              <button className="btn btn-borde" disabled={subiendo} onClick={() => setGrande(null)}>{t("cont5.grande_cancelar")}</button>
            </div>
          </div>
        )}
      </div>

      {hayTrabajo && (
        <div>
          <h2 className="sr-only">{t("b.vid.trabajos")}</h2>
          <ul className="pila j">
            {seguidos.map((s) => (
              <li key={s.id} className="aviso-fila flex-wrap">
                <span className="font-medium">{t(s.etiqueta)}</span>
                <SeguirTrabajo id={s.id} alTerminar={alTerminar(s)} />
                {fallidos[s.id] && <span role="alert" className="aviso-caja w-full">{fallidos[s.id]}</span>}
                {completos[s.id] && <Link className="btn btn-borde btn-peq" href={`/versiones?clip=${encodeURIComponent(completos[s.id])}`}><Palette className="i14" />{t("b.vid.elegir_estilos")}</Link>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {galeria.carga.cargando ? <EsqueletoFilas filas={2} /> : galeria.carga.fallo ? <AvisoFallo tipo={galeria.carga.fallo} reintentar={galeria.recargar} /> : clips.length > 0 && <MisClips galeria={clips} alOpciones={senalar} alCambiar={galeria.refrescar} />}

      <section className="caja" aria-labelledby="vid-originales">
        <h2 id="vid-originales">{t("d7.inicio.originales")}</h2>
        <div className="mt-3">
          {brutos.carga.cargando ? (
            <EsqueletoFilas filas={2} />
          ) : brutos.carga.fallo ? (
            <AvisoFallo tipo={brutos.carga.fallo} reintentar={brutos.recargar} />
          ) : brutos.carga.datos.brutos.length === 0 ? (
            <Vacio icono={<FileVideo aria-hidden="true" />} texto={t("b.vid.vacio_brutos")} boton={t("vacio.subir_video")} onClick={() => document.querySelector<HTMLElement>("[data-vid-archivo]")?.focus()} />
          ) : (
            <ul className="flex flex-col">
              {brutos.carga.datos.brutos.map((b) => (
                <FilaBruto key={b.id} b={b} alPedir={(tipo, id, cuerpo) => void pedir(tipo, id, cuerpo)} alBorrado={refrescar} claveClips={claveClips} resaltado={brutoPedido.id === b.id ? brutoPedido.vez : 0} pidiendo={pidiendo.includes(b.id)} />
              ))}
            </ul>
          )}
        </div>
      </section>
      <Papelera key={brutos.carga.cargando ? "" : brutos.carga.datos?.brutos.length} alRecuperar={refrescar} />

      <BrutosCliente alBajar={(id, url) => setSeguidos((s) => [{ id, etiqueta: "b.vid.descarga", url }, ...s])} />
    </Pantalla>
  );
}
