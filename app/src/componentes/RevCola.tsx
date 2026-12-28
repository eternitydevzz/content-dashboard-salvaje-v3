"use client";
// F4a · Pantalla Revisión (V.revision de docs/maqueta-v2.html, V2-FR-030 y V2-FR-031). El director (o admin, o
// superadmin) ve lo que envían los clippers en prueba, de uno en uno (D.7): «Ver el vídeo en Drive», comentario, «Pedir
// cambios», «Aprobar y publicar» y, plegado, «Dar el visto bueno». El clipper ve aquí sus envíos y lo que le han dicho. Permisos con puede() en el servidor
// (GET /api/central/revision); la barrera de verdad es el central. R2: los dos enlaces del envío (V2-FR-030) y la
// lista de encargos con su estado (V2-FR-052, GET /api/central/encargos), bajo lo demás.
import { useCallback, useEffect, useRef, useState } from "react";
import { BadgeCheck, Check, ChevronDown, Clock, ExternalLink, FolderOpen, PartyPopper, Pencil, Send } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { enIdioma } from "@/lib/errores-ui";
import type { EnvioVisto, EstadoRevision } from "@/lib/central/revision";
import type { EncargoVisto } from "@/lib/central/encargos-lista";
import type { BrutoGaleria } from "@/lib/galeria-vista";
import { Pantalla } from "./Pantalla";
import { BotonEnviarRevision } from "./RevEnvio";
import { useCarga } from "./useCarga";
import { EsqueletoFilas } from "./PBiblioteca";
import { AvisoFallo } from "./Estados";
import { useIdioma } from "./Idioma";

export type AccionEnvio = "cambios" | "aprobar" | "check";

const RED: Record<string, [string, string]> = { instagram: ["ig", "IG"], tiktok: ["tt", "TT"], youtube: ["yt", "YT"], facebook: ["fb", "FB"] };

/** Cuánto hace de una fecha ISO, corto: «8 min», «3 h», «2 d». */
export function haceCuanto(iso: string, ahora: number): string {
  const min = Math.max(0, Math.floor((ahora - Date.parse(iso)) / 60_000));
  if (!Number.isFinite(min)) return "—";
  if (min < 60) return `${min} min`;
  if (min < 60 * 24) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / (60 * 24))} d`;
}

/** Solo se pinta como enlace lo que es http(s): nada de javascript: ni rutas raras. */
const enlaceSeguro = (url: string): string | null => (/^https?:\/\//i.test(url) ? url : null);

function Red({ red }: { red: string }) {
  const [clase, corto] = RED[red] ?? ["ig", red.slice(0, 2).toUpperCase()];
  return <span className={`red ${clase} flex-none`} role="img" aria-label={red} title={red}>{corto}</span>;
}

function Cuenta({ envio }: { envio: EnvioVisto }) {
  if (!envio.cuenta) return null;
  return <span className="inline-flex items-center gap-1.5"><Red red={envio.cuenta.red} />@{envio.cuenta.usuario}</span>;
}

/** Lo que se manda, en una frase: «3 versiones para @cuenta, como Trial Reel». */
function QueManda({ envio }: { envio: EnvioVisto }) {
  const { t } = useIdioma();
  const n = envio.version_ids.length;
  return (
    <>
      {n === 1 ? t("d7.publicar.rev_una") : t("d7.publicar.rev_n", { n })}
      {envio.cuenta && <> {t("d7.publicar.rev_para")} <Cuenta envio={envio} /></>}, {t(envio.tipo === "feed" ? "d7.publicar.rev_como_normal" : "d7.publicar.rev_como_prueba")}
    </>
  );
}

export function TarjetaEnvio({ envio, ahora, ocupado, alHacer }: { envio: EnvioVisto; ahora: number; ocupado: boolean; alHacer: (a: AccionEnvio, comentario: string) => void }) {
  const { t } = useIdioma();
  const [comentario, setComentario] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const drive = enlaceSeguro(envio.enlace_drive);
  const perfil = envio.carpeta_perfil ? enlaceSeguro(envio.carpeta_perfil) : null;
  const quien = envio.clipper.nombre;
  const idComentario = `rev-com-${envio.id}`;
  return (
    <article className="pila" aria-label={quien}>
      <div className="caja">
        <div className="fila">
          <span className="ava" aria-hidden="true">{quien.slice(0, 1).toUpperCase()}</span>
          <div className="crece">
            <b className="[overflow-wrap:anywhere]">{quien}</b>
            <p className="xs">{t("d7.publicar.rev_espera", { t: haceCuanto(envio.creado_en, ahora) })}</p>
          </div>
          {envio.clipper.en_prueba === false ? <span className="chip ok">{t("d7.publicar.rev_visto_bueno")}</span> : <span className="chip aviso">{t("v2.f4a.en_prueba")}</span>}
        </div>
        <p className="mt"><QueManda envio={envio} /></p>
        <div className="fila mt">
          {drive && (
            <a className="btn btn-borde" href={drive} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />{t("d7.publicar.rev_ver_drive")}</a>
          )}
          {perfil && perfil !== drive && (
            <a className="btn btn-texto" href={perfil} target="_blank" rel="noopener noreferrer"><FolderOpen aria-hidden="true" />{t("d7.publicar.rev_carpeta")}</a>
          )}
        </div>
        <div className="mt">
          <label htmlFor={idComentario} className="et !mt-0">{t("d7.publicar.rev_comentario", { quien })}</label>
          <textarea id={idComentario} className="campo" value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder={t("d7.publicar.rev_comentario_ej")} maxLength={2000} />
        </div>
        {/* F7-36: publica de verdad en la cuenta del cliente, así que se confirma antes. */}
        {confirmando ? (
          <div role="alertdialog" aria-label={t("v2.f4a.aprobar")} className="aviso-caja mt flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-[220px]">{t("v2.f4a.aprobar_seguro")} <QueManda envio={envio} />.</span>
            <button type="button" className="btn btn-primario" disabled={ocupado} onClick={() => { setConfirmando(false); alHacer("aprobar", comentario); }}><Check aria-hidden="true" />{t("v2.f4a.aprobar_si")}</button>
            <button type="button" className="btn btn-borde" autoFocus onClick={() => setConfirmando(false)}>{t("v2.f4a.cancelar")}</button>
          </div>
        ) : (
          <div className="fila mt">
            <button type="button" className="btn btn-primario" disabled={ocupado} onClick={() => setConfirmando(true)}><Check aria-hidden="true" />{t("v2.f4a.aprobar")}</button>
            <button type="button" className="btn btn-borde" disabled={ocupado} onClick={() => alHacer("cambios", comentario)}><Pencil aria-hidden="true" />{t("v2.f4a.pedir_cambios")}</button>
          </div>
        )}
      </div>
      {envio.clipper.en_prueba !== false && (
        <details className="mas">
          <summary><BadgeCheck aria-hidden="true" /><span>{t("d7.publicar.rev_solo", { quien })}</span><ChevronDown aria-hidden="true" /></summary>
          <div>
            <p className="s">{t("d7.publicar.rev_solo_linea")}</p>
            <button type="button" className="btn btn-borde mt" disabled={ocupado} onClick={() => alHacer("check", comentario)}>{t("d7.publicar.rev_dar", { quien })}</button>
          </div>
        </details>
      )}
    </article>
  );
}

const ESTADO_ENVIO = {
  pendiente: { chip: "aviso", texto: "d7.publicar.rev_en_revision", Icono: Clock },
  cambios: { chip: "mal", texto: "d7.publicar.rev_pide_cambios", Icono: Pencil },
  aprobado: { chip: "ok", texto: "d7.publicar.rev_aprobado", Icono: Check },
} as const;

export function ListaMisEnvios({ envios, ahora }: { envios: EnvioVisto[]; ahora: number }) {
  const { t } = useIdioma();
  if (!envios.length) return <p className="sub">{t("v2.f4a.sin_envios")}</p>;
  return (
    <ul className="lista">
      {envios.map((e) => {
        const { chip, texto, Icono } = ESTADO_ENVIO[e.estado];
        return (
          <li key={e.id}>
            <div className="crece [overflow-wrap:anywhere]">
              <b><QueManda envio={e} /></b>
              {e.comentario && <p className="s">{t("v2.f4a.comentario_director", { texto: e.comentario })}</p>}
              <p className="xs">{t("d7.publicar.rev_enviado", { t: haceCuanto(e.creado_en, ahora) })}</p>
            </div>
            <span className={`chip ${chip}`}><Icono className="i14" aria-hidden="true" />{t(texto)}</span>
          </li>
        );
      })}
    </ul>
  );
}

const CHIP_ENCARGO = { pendiente: "aviso", en_curso: "morado", hecho: "ok", fallido: "mal" } as const;

/** F7-48: un encargo mío que se quedó a medias. Se confirma: puede que el vídeo sí llegara a publicarse. */
function MarcarFallido({ alMarcar }: { alMarcar: () => Promise<void> }) {
  const { t } = useIdioma();
  const [seguro, setSeguro] = useState(false);
  const [enviando, setEnviando] = useState(false);
  if (!seguro) return <button type="button" className="btn btn-borde btn-peq mt-1.5" onClick={() => setSeguro(true)}>{t("v2.f4a.encargo_marcar")}</button>;
  return (
    <div role="alertdialog" aria-label={t("v2.f4a.encargo_marcar")} className="aviso-caja mt-1.5 flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-[200px]">{t("v2.f4a.encargo_marcar_seguro")}</span>
      <button type="button" className="btn btn-peligro btn-peq" disabled={enviando} onClick={async () => { setEnviando(true); await alMarcar(); setEnviando(false); setSeguro(false); }}>{t("v2.f4a.encargo_marcar_si")}</button>
      <button type="button" className="btn btn-borde btn-peq" autoFocus disabled={enviando} onClick={() => setSeguro(false)}>{t("v2.f4a.cancelar")}</button>
    </div>
  );
}

export function ListaEncargos({ encargos, ahora, alMarcarFallido }: { encargos: EncargoVisto[]; ahora: number; alMarcarFallido: (id: string) => Promise<void> }) {
  const { t, idioma } = useIdioma();
  if (!encargos.length) return <p className="sub">{t("v2.f4a.encargos_vacio")}</p>;
  return (
    <ul className="lista">
      {encargos.map((e) => {
        const esperando = e.estado === "pendiente" || e.estado === "en_curso";
        const para = e.para.soy_yo ? t("v2.f4a.encargo_para_ti") : t("v2.f4a.encargo_para", { quien: e.para.nombre ?? t("v2.f4a.encargo_alguien") });
        return (
          <li key={e.id}>
            <div className="crece [overflow-wrap:anywhere]">
              <b>{t(e.tipo === "crear_versiones" ? "v2.f4a.encargo_crear_versiones" : "v2.f4a.encargo_publicar")}</b> <span>{para}</span>
              {e.estado === "fallido" && e.motivo && <p className="s">{t("v2.f4a.encargo_motivo", { texto: e.motivo })}</p>}
              {e.avisos.map((a, i) => <p key={a} className="s">{t("v2.f4a.encargo_aviso", { texto: enIdioma(a, e.avisos_en[i], idioma) })}</p>)}
              <p className="xs">{esperando ? t("v2.f4a.encargo_esperando", { t: haceCuanto(e.creado_en, ahora) }) : t("v2.f4a.hace", { t: haceCuanto(e.actualizado_en, ahora) })}</p>
              {e.colgado && <MarcarFallido alMarcar={() => alMarcarFallido(e.id)} />}
            </div>
            <span className={`chip ${CHIP_ENCARGO[e.estado]}`}>{t(`v2.f4a.encargo_estado_${e.estado}`)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** «Enviar a revisión» también aquí, con los clips de la galería (el mismo botón que en Vídeos). */
function EnviarDesdeAqui({ alEnviado }: { alEnviado: () => void }) {
  const { carga, recargar } = useCarga<{ brutos: BrutoGaleria[] }>("/api/galeria");
  if (carga.cargando) return null;
  if (carga.fallo) return <AvisoFallo tipo={carga.fallo} reintentar={recargar} />;
  return <BotonEnviarRevision galeria={carga.datos.brutos} alEnviado={alEnviado} />;
}

export function RevCola() {
  const { t } = useIdioma();
  const [estado, setEstado] = useState<{ cargando: true } | { cargando: false; fallo: true; local: boolean } | { cargando: false; datos: EstadoRevision }>({ cargando: true });
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [encargos, setEncargos] = useState<EncargoVisto[] | "fallo" | null>(null);

  // El envío que se ve entero; null = el que más espera. Al pulsar «Revisar», el foco va a su tarjeta (el botón desaparece).
  const [elegido, setElegido] = useState<string | null>(null);
  const enfocar = useRef(false);
  useEffect(() => {
    if (!enfocar.current) return;
    enfocar.current = false;
    document.getElementById(`rev-envio-${elegido}`)?.focus();
  }, [elegido]);

  const cargar = useCallback(async () => {
    const [r, e] = await Promise.all([llamar<EstadoRevision>("/api/central/revision"), llamar<{ encargos: EncargoVisto[] }>("/api/central/encargos")]);
    setAhora(Date.now());
    setEstado(r.error ? { cargando: false, fallo: true, local: r.estado === 404 } : { cargando: false, datos: r.datos });
    setEncargos(e.error ? "fallo" : e.datos.encargos);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function hacer(envio: EnvioVisto, accion: AccionEnvio, comentario: string) {
    setOcupado(envio.id);
    setAviso(null);
    const r = await llamar<{ encargos?: number }>(`/api/central/revision/${encodeURIComponent(envio.id)}`, { metodo: "POST", cuerpo: accion === "check" ? { accion } : { accion, comentario } });
    setOcupado(null);
    if (r.error) return setAviso({ ok: false, texto: r.error.mensaje || t("app.error_red") });
    const quien = envio.clipper.nombre;
    setAviso({
      ok: true,
      texto: accion === "cambios" ? t("v2.f4a.hecho_cambios", { quien }) : accion === "aprobar" ? t("v2.f4a.hecho_aprobar", { quien, n: r.datos.encargos ?? 0 }) : t("d7.publicar.rev_dado", { quien }),
    });
    await cargar();
  }

  async function marcarFallido(id: string) {
    setAviso(null);
    const r = await llamar<{ estado: "hecho" | "fallido" }>(`/api/central/encargos/${encodeURIComponent(id)}/fallido`, { metodo: "POST" });
    setAviso(r.error ? { ok: false, texto: r.error.mensaje || t("app.error_red") } : { ok: true, texto: t(r.datos.estado === "hecho" ? "v2.f4a.encargo_estaba_hecho" : "v2.f4a.encargo_marcado") });
    await cargar();
  }

  if (estado.cargando) return <Pantalla titulo="v2.nav.revision"><EsqueletoFilas filas={3} /></Pantalla>;
  if ("fallo" in estado && estado.local) return <Pantalla titulo="v2.nav.revision"><p className="vacio">{t("v2.f4a.solo_central")}</p></Pantalla>;
  if ("fallo" in estado) return <Pantalla titulo="v2.nav.revision"><AvisoFallo tipo="red" reintentar={() => void cargar()} /></Pantalla>;
  const d = estado.datos;
  // Se revisa de uno en uno; la cola ya llega con el que más espera primero.
  const actual = d.cola.find((e) => e.id === elegido) ?? d.cola[0];
  const despues = d.cola.filter((e) => e !== actual);
  const lineaEnvios = d.cola.length === 1 ? t("d7.publicar.rev_uno") : t("d7.publicar.rev_varios", { n: d.cola.length });
  const fallidos = Array.isArray(encargos) ? encargos.filter((e) => e.estado === "fallido").length : 0;
  return (
    <Pantalla
      titulo={d.puede_revisar ? "v2.nav.revision" : "d7.publicar.rev_mis_envios"}
      texto={d.puede_revisar ? (d.cola.length ? lineaEnvios : undefined) : t(d.en_prueba === false ? "d7.publicar.rev_sub_mios_solo" : "d7.publicar.rev_sub_mios")}
      acciones={d.puede_enviar ? <EnviarDesdeAqui alEnviado={() => void cargar()} /> : undefined}
    >
      {aviso && <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja ${aviso.ok ? "info" : ""}`}>{aviso.texto}</p>}
      {d.puede_revisar && (
        <section aria-label={t("v2.f4a.cola")} className="flex flex-col gap-4">
          {/* Todas montadas y solo una a la vista: al cambiar de envío, el comentario a medias no se pierde. */}
          {d.cola.map((e) => (
            <div key={e.id} id={`rev-envio-${e.id}`} tabIndex={-1} hidden={e !== actual} className="scroll-mt-4">
              <TarjetaEnvio envio={e} ahora={ahora} ocupado={ocupado === e.id} alHacer={(a, c) => void hacer(e, a, c)} />
            </div>
          ))}
          {!d.cola.length && <div className="caja vacio"><PartyPopper className="mx-auto" aria-hidden="true" /><p className="mt-1.5">{t("v2.f4a.vacio")}</p></div>}
          {despues.length > 0 && (
            <div className="caja">
              <h2>{t("d7.publicar.rev_despues")}</h2>
              <ul className="lista mt">
                {despues.map((e) => (
                  <li key={e.id}>
                    <div className="crece [overflow-wrap:anywhere]"><b><QueManda envio={e} /></b><p className="xs">{e.clipper.nombre}, {t("v2.f4a.hace", { t: haceCuanto(e.creado_en, ahora) })}</p></div>
                    <button type="button" className="btn btn-borde btn-peq" aria-label={t("d7.publicar.rev_revisar_aria", { quien: e.clipper.nombre })} onClick={() => { enfocar.current = true; setElegido(e.id); }}>{t("d7.publicar.rev_revisar")}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {(!d.puede_revisar || d.mios.length > 0) && (
        <section className="caja" aria-labelledby={d.puede_revisar ? "rev-mios" : "titulo-pantalla"}>
          {d.puede_revisar && <h2 id="rev-mios">{t("d7.publicar.rev_mis_envios")}</h2>}
          <ListaMisEnvios envios={d.mios} ahora={ahora} />
        </section>
      )}
      {encargos === "fallo" ? (
        <p role="alert" className="aviso-caja">{t("v2.f4a.encargos_fallo")}</p>
      ) : (
        <details className="mas">
          <summary>
            <Send aria-hidden="true" />
            <span>{t("d7.publicar.rev_encargos")} {encargos && <small>{encargos.length}</small>}</span>
            {fallidos > 0 && <span className="chip mal">{t("d7.publicar.fallidas", { n: fallidos })}</span>}
            <ChevronDown aria-hidden="true" />
          </summary>
          <div>
            <p className="xs mb-3">{t("v2.f4a.encargos_sub")}</p>
            {encargos ? <ListaEncargos encargos={encargos} ahora={ahora} alMarcarFallido={marcarFallido} /> : <EsqueletoFilas filas={2} />}
          </div>
        </details>
      )}
    </Pantalla>
  );
}
