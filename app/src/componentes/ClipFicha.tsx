"use client";
// F3b · ficha de un clipper (verClipper de la maqueta v2): estado, metas de hoy, a cobrar y sus cuentas.
// V2 (sistema de clipping): lo que ha ganado, mes a mes, y lo que ha subido con sus vistas y sus hitos.
// Las cuentas vienen de GET /api/central/clippers/:id (la RLS de cuenta_social decide qué se ve).
// «Dar el check» es de Revisión (F4a). Aquí solo «Quitar el check» (auditoría 18-dic), para quien puede revisar.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Scissors, X } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { puede } from "@/lib/permisos";
import type { ErrorApi } from "@/lib/errores-ui";
import { dinero, nombreMes, numero } from "@/lib/pagos-ui";
import type { CuentaFicha, FilaClipper, MesFicha, PublicacionFicha, ResumenClippers } from "@/app/api/central/clippers/datos";
import { aCobrar } from "./ClipLista";
import { CHIP_PAGO } from "./PagMes";
import { Esqueleto } from "./Logs";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";

const RED: Record<CuentaFicha["red"], [string, string]> = { instagram: ["ig", "IG"], tiktok: ["tt", "TT"], youtube: ["yt", "YT"], facebook: ["fb", "FB"] };

/** Las publicaciones que trae como mucho el central (publicaciones_de_clipper). */
const TOPE = 200;

function Dinero({ meses }: { meses: MesFicha[] }) {
  const { t, idioma } = useIdioma();
  const suma = (f: (m: MesFicha) => number) => dinero(meses.reduce((s, m) => s + f(m), 0), idioma);
  const totales = [
    [t("v2.f3b.ficha_por_vistas"), suma((m) => m.importe - m.bonus)],
    [t("v2.f3b.ficha_bonus"), suma((m) => m.bonus)],
    [t("v2.f3b.ficha_cobrado"), suma((m) => (m.estado === "pagado" ? m.importe : 0))],
    [t("v2.f3b.ficha_pendiente"), suma((m) => (m.estado === "cerrado" ? m.importe : 0))],
  ];
  if (!meses.length) return <p className="sub">{t("v2.f3b.ficha_sin_pagos")}</p>;
  return (
    <>
      <dl className="my-3 grid grid-cols-2 gap-3">
        {totales.map(([rotulo, valor]) => (
          <div key={rotulo}><dt className="xs">{rotulo}</dt><dd className="font-semibold">{valor}</dd></div>
        ))}
      </dl>
      <ul className="lista">
        {meses.map((m) => (
          <li key={m.mes}>
            <span className="crece">
              {nombreMes(m.mes, idioma)}
              <span className="xs block">{t("v2.f3b.ficha_mes", { vistas: numero(m.vistas, idioma), dinero: dinero(m.bonus, idioma) })}</span>
            </span>
            <b>{dinero(m.importe, idioma)}</b>
            <span className={`chip ${CHIP_PAGO[m.estado]}`}>{t(`v2.f5b.estado_${m.estado}`)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Subidas({ publicaciones }: { publicaciones: PublicacionFicha[] }) {
  const { t, idioma } = useIdioma();
  if (!publicaciones.length) return <p className="sub">{t("v2.f3b.ficha_sin_subidas")}</p>;
  const fecha = (iso: string) => new Date(iso).toLocaleDateString(idioma === "en" ? "en-GB" : "es-ES", { day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      <ul className="lista">
        {publicaciones.map((p) => (
          <li key={p.id}>
            <span className={`red ${RED[p.red][0]}`} aria-hidden="true">{RED[p.red][1]}</span>
            <span className="sr-only">{p.red}</span>
            <span className="crece [overflow-wrap:anywhere]">
              {p.gancho ?? t("v2.f3b.ficha_sin_gancho")}
              <span className="xs block">{[p.usuario, t(`v2.f3b.tipo_${p.tipo}`), p.publicada_en && fecha(p.publicada_en)].filter(Boolean).join(" · ")}</span>
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <b>{p.vistas === null ? t("v2.f3b.ficha_sin_vistas") : t("v2.f3b.ficha_vistas", { n: numero(p.vistas, idioma) })}</b>
                {p.hitos.map((h) => (
                  <span key={h.vistas} className="chip ok">{t("v2.f3b.ficha_hito", { n: numero(h.vistas, idioma), dinero: dinero(h.importe, idioma) })}</span>
                ))}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {publicaciones.length >= TOPE && <p className="ay">{t("v2.f3b.ficha_tope", { n: TOPE })}</p>}
    </>
  );
}

export function ClipFichaCuerpo({
  clipper,
  cliente,
  metas,
  tarifa,
  cuentas,
  publicaciones,
  meses,
  alQuitarCheck,
}: {
  clipper: FilaClipper;
  cliente: string;
  metas: ResumenClippers["metas"];
  tarifa: number;
  cuentas: CuentaFicha[] | null;
  /** null: cargando. Sin ellos (no se pudieron leer), la sección no sale. */
  publicaciones?: PublicacionFicha[] | null;
  meses?: MesFicha[] | null;
  /** Solo si quien mira puede revisar: con él sale «Quitar el check» al clipper que lo tiene. */
  alQuitarCheck?: () => void;
}) {
  const { t, idioma } = useIdioma();
  const kpis: [string, string][] = [
    [t("v2.f3b.ficha_clips"), `${clipper.clips_hoy}/${metas.clips}`],
    [t("v2.f3b.ficha_trials"), `${clipper.trials_hoy}/${metas.trials}`],
    [t("v2.f3b.ficha_cobrar"), dinero(aCobrar(clipper.vistas_mes, tarifa), idioma)],
  ];
  return (
    <>
      <p className="s mb-4 mt-1">
        {t("v2.f3b.ficha_sub", { cliente, n: clipper.cuentas, estado: t(clipper.en_prueba ? "v2.f3b.en_prueba" : "v2.f3b.con_check") })}
      </p>
      <div className="tres">
        {kpis.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <p className="cifra m !text-[26px]">{valor}</p>
            <p className="xs mt-1">{rotulo}</p>
          </div>
        ))}
      </div>
      <h3 className="mt2">{t("v2.f3b.ficha_cuentas")}</h3>
      {cuentas === null ? (
        <Esqueleto filas={2} />
      ) : cuentas.length === 0 ? (
        <p className="sub">{t("v2.f3b.sin_cuentas")}</p>
      ) : (
        <ul className="lista">
          {cuentas.map((c) => (
            <li key={c.id}>
              <span className={`red ${RED[c.red][0]}`} aria-hidden="true">{RED[c.red][1]}</span>
              <span className="sr-only">{c.red}</span>
              <span className="crece [overflow-wrap:anywhere]">{c.usuario}</span>
              {c.compartida && <span className="chip gris">{t("v2.f3b.compartida")}</span>}
            </li>
          ))}
        </ul>
      )}
      {meses !== undefined && (
        <>
          <h3 className="mt2">{t("v2.f3b.ficha_dinero")}</h3>
          {meses ? <Dinero meses={meses} /> : <Esqueleto filas={2} />}
        </>
      )}
      {publicaciones !== undefined && (
        <>
          <h3 className="mt2">{t("v2.f3b.ficha_subidas")}</h3>
          {publicaciones ? <Subidas publicaciones={publicaciones} /> : <Esqueleto filas={3} />}
        </>
      )}
      {alQuitarCheck && !clipper.en_prueba && (
        <button type="button" className="btn btn-borde mt2 w-full" onClick={alQuitarCheck}>{t("v2.f3b.quitar_check")}</button>
      )}
    </>
  );
}

type DatosFicha = { cuentas: CuentaFicha[]; publicaciones: PublicacionFicha[]; meses: MesFicha[] };

export function ClipFicha({ clipper, datos, alCerrar }: { clipper: FilaClipper; datos: ResumenClippers; alCerrar: () => void }) {
  const { t } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const [ficha, setFicha] = useState<DatosFicha | null>(null);
  const [falloFicha, setFalloFicha] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enPrueba, setEnPrueba] = useState(clipper.en_prueba);
  const [quitado, setQuitado] = useState(false);

  async function quitarCheck() {
    setError(null);
    const r = await llamar(`/api/central/clippers/${encodeURIComponent(clipper.persona_id)}/quitar-check`, { metodo: "POST", cuerpo: {} });
    if (r.error) return setError(r.error);
    setEnPrueba(true);
    setQuitado(true);
  }

  useEffect(() => cerrarRef.current?.focus(), []);
  useEffect(() => {
    let vigente = true;
    void llamar<DatosFicha>(`/api/central/clippers/${encodeURIComponent(clipper.persona_id)}`).then((r) => {
      if (!vigente) return;
      if (r.error) {
        setFalloFicha(true);
        setError(r.error);
      } else setFicha(r.datos);
    });
    return () => {
      vigente = false;
    };
  }, [clipper.persona_id]);

  // En un portal: el vidrio (backdrop-filter) de la tarjeta encerraría la capa «fixed» dentro de ella.
  return createPortal(
    <div className="capa lado" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana" role="dialog" aria-modal="true" aria-labelledby="clip-ficha-titulo">
        <h2 id="clip-ficha-titulo">
          <Scissors aria-hidden="true" />
          {clipper.nombre}
          <button ref={cerrarRef} type="button" className="redondo cerrar" aria-label={t("v2.f3b.cerrar")} onClick={alCerrar}>
            <X aria-hidden="true" />
          </button>
        </h2>
        <ClipFichaCuerpo
          clipper={{ ...clipper, en_prueba: enPrueba }}
          cliente={datos.cliente.nombre}
          metas={datos.metas}
          tarifa={datos.tarifa_por_mil}
          cuentas={falloFicha ? [] : (ficha?.cuentas ?? null)}
          publicaciones={falloFicha ? undefined : (ficha?.publicaciones ?? null)}
          meses={falloFicha ? undefined : (ficha?.meses ?? null)}
          alQuitarCheck={puede(datos.rol, "revisar") ? () => void quitarCheck() : undefined}
        />
        {quitado && <p role="status" className="sub mt-2">{t("v2.f3b.check_quitado")}</p>}
        {error && <p role="alert" className="aviso-caja mt-3">{error.codigo === "error_red" ? t("app.error_red") : error.mensaje}</p>}
      </div>
    </div>,
    document.body,
  );
}
