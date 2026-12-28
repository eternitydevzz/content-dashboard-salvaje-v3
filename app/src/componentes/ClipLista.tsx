"use client";
// F3b · pantalla Clippers (D.7, sección «clippers» de docs/maqueta-nueva.html): el resumen en una frase, los filtros y la tabla.
// Los datos vienen de GET /api/central/clippers; quién sale en la tabla lo decide el central (resumen_clippers, por rol).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Check, CircleAlert } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import { llamar } from "@/lib/llamar";
import type { ErrorApi } from "@/lib/errores-ui";
import { puede } from "@/lib/permisos";
import type { FilaClipper, ResumenClippers } from "@/app/api/central/clippers/datos";
import { Pantalla } from "./Pantalla";
import { Esqueleto } from "./Logs";
import { BotonReintentar } from "./Conexion";
import { ClipFicha } from "./ClipFicha";
import { useIdioma } from "./Idioma";

export const FILTROS = ["todos", "en_prueba", "con_check", "bajo_meta"] as const;
export type FiltroClippers = (typeof FILTROS)[number];

const cumple = (c: FilaClipper, metas: ResumenClippers["metas"]) => c.clips_hoy >= metas.clips && c.trials_hoy >= metas.trials;

export function filtrarClippers(lista: FilaClipper[], filtro: FiltroClippers, metas: ResumenClippers["metas"]): FilaClipper[] {
  if (filtro === "en_prueba") return lista.filter((c) => c.en_prueba);
  if (filtro === "con_check") return lista.filter((c) => !c.en_prueba);
  if (filtro === "bajo_meta") return lista.filter((c) => !cumple(c, metas));
  return lista;
}

export function kpisClippers(d: ResumenClippers): { activos: number; cumplen: number; clipsHoy: number; aPagar: number } {
  return {
    activos: d.clippers.length,
    cumplen: d.clippers.filter((c) => cumple(c, d.metas)).length,
    clipsHoy: d.clippers.reduce((s, c) => s + c.clips_hoy, 0),
    aPagar: d.a_pagar,
  };
}

/** Nota bajo «Cumplen la meta hoy»: cuántos van por debajo o que todos la cumplen; sin clippers, ninguna. */
export function notaCumplen(activos: number, cumplen: number): { clave: ClaveTexto; n: number; mal: boolean } | null {
  if (!activos) return null;
  const debajo = activos - cumplen;
  return debajo > 0 ? { clave: "v2.f3b.kpi_por_debajo", n: debajo, mal: true } : { clave: "v2.f3b.kpi_todos_cumplen", n: 0, mal: false };
}

const local = (idioma: string) => (idioma === "en" ? "en-US" : "es-ES");
export const numero = (v: number, idioma: string) => v.toLocaleString(local(idioma));
/** Como `dinero` de la maqueta: «$» y dos decimales. */
export const dinero = (v: number, idioma: string) => "$" + v.toLocaleString(local(idioma), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Meta({ hechos, meta }: { hechos: number; meta: number }) {
  const { t } = useIdioma();
  return (
    <span className="whitespace-nowrap">
      {hechos} / {meta}
      <span className="sr-only"> {t(hechos >= meta ? "v2.f3b.meta_ok" : "v2.f3b.meta_baja")}</span>
    </span>
  );
}

export function Estado({ enPrueba }: { enPrueba: boolean }) {
  const { t } = useIdioma();
  return enPrueba ? <span className="chip aviso">{t("v2.f3b.en_prueba")}</span> : <span className="chip ok">{t("v2.f3b.con_check")}</span>;
}

/** Cómo va hoy: cumplida, cuántos le faltan (vídeos y Trial Reels) o sin empezar. */
function EstadoHoy({ c, metas }: { c: FilaClipper; metas: ResumenClippers["metas"] }) {
  const { t } = useIdioma();
  const faltan = Math.max(0, metas.clips - c.clips_hoy) + Math.max(0, metas.trials - c.trials_hoy);
  if (!faltan) return <span className="chip ok"><Check aria-hidden="true" className="i14" />{t("d7.inicio.cumplida")}</span>;
  const nada = c.clips_hoy + c.trials_hoy === 0;
  return (
    <span className={`chip ${nada ? "mal" : "aviso"}`}>
      <CircleAlert aria-hidden="true" className="i14" />
      {nada ? t("d7.inicio.sin_empezar") : faltan === 1 ? t("d7.inicio.le_falta_1") : t("d7.inicio.le_faltan", { n: faltan })}
    </span>
  );
}

export function ClipTabla({ datos, filas, alVer }: { datos: ResumenClippers; filas: FilaClipper[]; alVer: (c: FilaClipper) => void }) {
  const { t, idioma } = useIdioma();
  return (
    <div className="desliza relative">
      <table className="tabla">
        <caption className="sr-only">{t("v2.f3b.tabla")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("d7.inicio.col_persona")}</th>
            <th scope="col">{t("d7.inicio.col_videos")}</th>
            <th scope="col">{t("d7.inicio.col_trials")}</th>
            <th scope="col" className="num">{t("d7.inicio.col_vistas")}</th>
            <th scope="col" className="num">{t("v2.f3b.col_cobrar")}</th>
            <th scope="col">{t("v2.f3b.col_estado")}</th>
            <th scope="col"><span className="sr-only">{t("v2.f3b.col_acciones")}</span></th>
          </tr>
        </thead>
        <tbody>
          {filas.map((c) => (
            <tr key={c.persona_id}>
              <td>
                <b>{c.nombre}</b> <Estado enPrueba={c.en_prueba} />
              </td>
              <td data-t={t("d7.inicio.col_videos")}><Meta hechos={c.clips_hoy} meta={datos.metas.clips} /></td>
              <td data-t={t("d7.inicio.col_trials")}><Meta hechos={c.trials_hoy} meta={datos.metas.trials} /></td>
              <td className="num" data-t={t("d7.inicio.col_vistas")}>{numero(c.vistas_mes, idioma)}</td>
              <td className="num" data-t={t("v2.f3b.col_cobrar")}>{dinero(c.importe, idioma)}</td>
              <td data-t={t("v2.f3b.col_estado")}><EstadoHoy c={c} metas={datos.metas} /></td>
              <td>
                <button type="button" className="btn btn-borde btn-peq" aria-label={t("v2.f3b.ver_de", { nombre: c.nombre })} onClick={() => alVer(c)}>{t("v2.f3b.ver")}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Filtros en una línea: si no caben (375 px), `.tabs` se desplaza en horizontal, sin partir ninguno. */
export function FiltrosClippers({ filtro, alFiltro }: { filtro: FiltroClippers; alFiltro: (f: FiltroClippers) => void }) {
  const { t } = useIdioma();
  return (
    <div className="tabs" role="group" aria-label={t("v2.f3b.filtro")}>
      {FILTROS.map((f) => (
        <button key={f} type="button" aria-pressed={f === filtro} onClick={() => alFiltro(f)}>
          {t(`v2.f3b.filtro_${f}` as ClaveTexto)}
        </button>
      ))}
    </div>
  );
}

type CargaClippers = { cargando: true } | { cargando: false; error: ErrorApi } | { cargando: false; datos: ResumenClippers };

export function ClipLista() {
  const { t, idioma } = useIdioma();
  const [estado, setEstado] = useState<CargaClippers>({ cargando: true });
  const [filtro, setFiltro] = useState<FiltroClippers>("todos");
  const [abierto, setAbierto] = useState<FilaClipper | null>(null);
  const turno = useRef(0);

  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    setEstado({ cargando: true });
    const r = await llamar<ResumenClippers>("/api/central/clippers");
    if (mio !== turno.current) return;
    setEstado(r.error ? { cargando: false, error: r.error } : { cargando: false, datos: r.datos });
  }, []);

  useEffect(() => {
    void cargar();
    const t0 = turno;
    return () => {
      t0.current++;
    };
  }, [cargar]);

  let cuerpo: React.ReactNode;
  if (estado.cargando) {
    cuerpo = <Esqueleto filas={4} />;
  } else if ("error" in estado) {
    cuerpo = (
      <div role="alert" className="aviso-caja flex flex-wrap items-center gap-3">
        <span className="flex-1">{estado.error.codigo === "error_red" ? t("app.error_red") : estado.error.mensaje}</span>
        <BotonReintentar alPulsar={() => void cargar()} />
      </div>
    );
  } else {
    const d = estado.datos;
    const k = kpisClippers(d);
    const filas = filtrarClippers(d.clippers, filtro, d.metas);
    cuerpo = (
      <>
        <div className="fila e">
          <p className="s">
            {t("d7.inicio.clippers_resumen", { n: k.cumplen, total: k.activos })} {t("d7.inicio.clippers_pagar")} <b>{dinero(k.aPagar, idioma)}</b> ({t("v2.f3b.kpi_pagar_nota", { dinero: dinero(d.tarifa_por_mil, idioma) })}).
          </p>
          <FiltrosClippers filtro={filtro} alFiltro={setFiltro} />
        </div>
        <section className="caja">
          {filas.length ? (
            <ClipTabla datos={d} filas={filas} alVer={setAbierto} />
          ) : (
            <p className="vacio !py-8">{t(d.clippers.length ? "v2.f3b.vacio_filtro" : "v2.f3b.vacio")}</p>
          )}
        </section>
        {abierto && <ClipFicha clipper={abierto} datos={d} alCerrar={() => setAbierto(null)} />}
      </>
    );
  }

  // «Revisar envíos» solo para quien puede (la misma regla que la pantalla Revisión).
  const revisa = !estado.cargando && "datos" in estado && puede(estado.datos.rol, "revisar");
  return (
    <Pantalla
      titulo="v2.nav.clippers"
      texto={t("d7.inicio.clippers_sub")}
      acciones={revisa && <Link className="btn btn-primario" href="/revision"><BadgeCheck aria-hidden="true" />{t("d7.inicio.clippers_revisar")}</Link>}
    >
      {cuerpo}
    </Pantalla>
  );
}
