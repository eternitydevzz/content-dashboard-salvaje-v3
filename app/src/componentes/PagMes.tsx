"use client";
// F5b · Pagos por clipper y mes (V2-FR-043, V.pagos de la maqueta). Vistas ganadas en el mes × tarifa del mes + bonus por hitos. El clipper
// ve solo su fila (lo decide la RLS del central); superadmin y admin cierran un mes acabado y marcan lo pagado.
import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import type { DatosPagos, FilaPago } from "@/lib/central/pagos";
import { llamar } from "@/lib/llamar";
import { dinero, mesesRecientes, nombreMes, numero } from "@/lib/pagos-ui";
import { Pantalla } from "./Pantalla";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useIdioma } from "./Idioma";

export const CHIP_PAGO: Record<FilaPago["estado"], string> = { abierto: "gris", cerrado: "aviso", pagado: "ok" };

export interface PropsPagMes {
  datos: DatosPagos;
  meses: string[];
  alCambiarMes: (mes: string) => void;
  alCerrar: () => void;
  alMarcar: (fila: FilaPago) => void;
  ocupado: boolean;
  /** El resultado de la última acción, bajo el título. */
  aviso?: React.ReactNode;
}

export function PagMesVista({ datos, meses, alCambiarMes, alCerrar, alMarcar, ocupado, aviso }: PropsPagMes) {
  const { t, idioma } = useIdioma();
  const [confirmar, setConfirmar] = useState(false);
  // F7-40: marcar un pago no se puede deshacer desde la app; se pregunta antes.
  const [porMarcar, setPorMarcar] = useState<FilaPago | null>(null);
  const titulo = nombreMes(datos.mes, idioma);
  const soloMia = !datos.puede_marcar && datos.filas.length <= 1;
  return (
    <Pantalla
      titulo="v2.nav.pagos"
      texto={t(soloMia ? "d7.publicar.pag_sub_mio" : "d7.publicar.pag_sub")}
      acciones={datos.puede_cerrar && !confirmar ? <button type="button" className="btn btn-primario" disabled={ocupado} onClick={() => setConfirmar(true)}><Lock aria-hidden="true" />{t("v2.f5b.cerrar_mes")}</button> : undefined}
    >
      {aviso}
      {confirmar && (
        <div role="alertdialog" aria-labelledby="pag-cerrar-txt" className="aviso-caja flex flex-col gap-2">
          <p id="pag-cerrar-txt">{t("v2.f5b.cerrar_confirmar", { mes: titulo })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primario btn-peq" disabled={ocupado} onClick={() => { setConfirmar(false); alCerrar(); }}>{t("v2.f5b.cerrar_si")}</button>
            <button type="button" className="btn btn-borde btn-peq" onClick={() => setConfirmar(false)}>{t("v2.f5b.cancelar")}</button>
          </div>
        </div>
      )}
      {porMarcar && (
        <div role="alertdialog" aria-labelledby="pag-marcar-txt" className="aviso-caja flex flex-col gap-2">
          <p id="pag-marcar-txt">{t("v2.f5b.marcar_confirmar", { dinero: dinero(porMarcar.importe, idioma), nombre: porMarcar.nombre, mes: titulo })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primario btn-peq" disabled={ocupado} onClick={() => { setPorMarcar(null); alMarcar(porMarcar); }}>{t("v2.f5b.marcar_si")}</button>
            <button type="button" autoFocus className="btn btn-borde btn-peq" onClick={() => setPorMarcar(null)}>{t("v2.f5b.cancelar")}</button>
          </div>
        </div>
      )}
      <section className="caja">
        <div className="fila e">
          <div>
            <p className="cifra">{dinero(datos.total_importe, idioma)}</p>
            <p className="s mt-2">{t(soloMia ? "d7.publicar.pag_a_cobrar" : "d7.publicar.pag_a_pagar", { mes: titulo, vistas: numero(datos.total_vistas, idioma), tarifa: dinero(datos.tarifa, idioma) })}{datos.total_bonus > 0 && `, ${t("v2.f5b.mas_bonus", { dinero: dinero(datos.total_bonus, idioma) })}`}</p>
          </div>
          <select className="campo !w-auto" aria-label={t("v2.f5b.mes")} value={datos.mes} onChange={(e) => alCambiarMes(e.target.value)}>
            {meses.map((m) => (
              <option key={m} value={m}>{nombreMes(m, idioma)}</option>
            ))}
          </select>
        </div>
        <p className="ay">{t(datos.cerrado ? "d7.publicar.pag_cerrado" : "d7.publicar.pag_abierto")} {t(datos.trials_cuentan ? "d7.publicar.pag_con_trials" : "d7.publicar.pag_sin_trials")}</p>
      </section>
      <section className="caja" aria-label={titulo}>
        {datos.filas.length === 0 ? (
          <p className="sub">{t("v2.f5b.vacio")}</p>
        ) : (
          <div className="desliza relative">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">{t("d7.publicar.pag_persona")}</th>
                  <th scope="col" className="num">{t("d7.publicar.pag_videos")}</th>
                  <th scope="col" className="num">{t("v2.f5b.col_vistas")}</th>
                  <th scope="col" className="num">{t("v2.f5b.col_por_vistas")}</th>
                  <th scope="col" className="num">{t("v2.f5b.col_bonus")}</th>
                  <th scope="col" className="num">{t("v2.f5b.col_cobrar")}</th>
                  <th scope="col">{t("v2.f5b.col_estado")}</th>
                  {datos.puede_marcar && <th scope="col"><span className="sr-only">{t("d7.publicar.pag_accion")}</span></th>}
                </tr>
              </thead>
              <tbody>
                {datos.filas.map((f) => (
                  <tr key={f.id}>
                    <td><b className="[overflow-wrap:anywhere]">{f.nombre}</b></td>
                    <td className="num" data-t={t("d7.publicar.pag_videos")}>{numero(f.publicaciones, idioma)}</td>
                    <td className="num" data-t={t("v2.f5b.col_vistas")}>{numero(f.vistas, idioma)}</td>
                    <td className="num" data-t={t("v2.f5b.col_por_vistas")}>{dinero(f.importe - f.bonus, idioma)}</td>
                    <td className="num" data-t={t("v2.f5b.col_bonus")}>{dinero(f.bonus, idioma)}</td>
                    <td className="num" data-t={t("v2.f5b.col_cobrar")}><b>{dinero(f.importe, idioma)}</b></td>
                    <td data-t={t("v2.f5b.col_estado")}><span className={`chip ${CHIP_PAGO[f.estado]}`}>{t(`v2.f5b.estado_${f.estado}`)}</span></td>
                    {datos.puede_marcar && (
                      <td>
                        {f.estado === "cerrado" && (
                          <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} aria-label={t("v2.f5b.marcar_pagado_de", { nombre: f.nombre })} onClick={() => setPorMarcar(f)}>{t("v2.f5b.marcar_pagado")}</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Pantalla>
  );
}

type Estado = { cargando: true } | { cargando: false; datos: DatosPagos } | { cargando: false; fallo: "sin_sesion" | "red" | "solo_central"; mensaje?: string };

export function PagMes() {
  const { t } = useIdioma();
  const [meses] = useState(() => mesesRecientes(new Date(), 12));
  const [mes, setMes] = useState(meses[0]);
  const [estado, setEstado] = useState<Estado>({ cargando: true });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "mal"; texto: string } | null>(null);
  const turno = useRef(0);

  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    const r = await llamar<DatosPagos>(`/api/central/pagos?mes=${mes.slice(0, 7)}`);
    if (mio !== turno.current) return;
    if (r.error) {
      const fallo = r.estado === 401 ? "sin_sesion" : r.error.codigo === "sin_central" ? "solo_central" : "red";
      return setEstado({ cargando: false, fallo, mensaje: r.error.mensaje });
    }
    setEstado({ cargando: false, datos: r.datos });
  }, [mes]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function accion(cuerpo: Record<string, unknown>, ok: string) {
    setOcupado(true);
    setAviso(null);
    const r = await llamar("/api/central/pagos", { metodo: "POST", cuerpo });
    setOcupado(false);
    setAviso(r.error ? { tipo: "mal", texto: r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje } : { tipo: "ok", texto: ok });
    await cargar();
  }

  const avisoVisto = aviso && <p role={aviso.tipo === "mal" ? "alert" : "status"} className={`aviso-caja ${aviso.tipo === "ok" ? "info" : ""} [overflow-wrap:anywhere]`}>{aviso.texto}</p>;
  if (!estado.cargando && "datos" in estado) {
    return (
      <PagMesVista
        datos={estado.datos}
        meses={meses}
        ocupado={ocupado}
        aviso={avisoVisto}
        alCambiarMes={(m) => { setEstado({ cargando: true }); setMes(m); }}
        alCerrar={() => void accion({ accion: "cerrar", mes: estado.datos.mes }, t("v2.f5b.cerrado_ok"))}
        alMarcar={(f) => void accion({ accion: "pagado", id: f.id }, t("v2.f5b.pagado_ok"))}
      />
    );
  }
  return (
    <Pantalla titulo="v2.nav.pagos">
      {avisoVisto}
      {estado.cargando ? (
        <Esqueleto filas={4} />
      ) : estado.fallo === "solo_central" ? (
        <p className="vacio">{t("v2.f5b.solo_central")}</p>
      ) : estado.fallo === "red" && estado.mensaje ? (
        <p role="alert" className="aviso-caja">{estado.mensaje}</p>
      ) : (
        <AvisoFallo tipo={estado.fallo} reintentar={() => void cargar()} />
      )}
    </Pantalla>
  );
}
