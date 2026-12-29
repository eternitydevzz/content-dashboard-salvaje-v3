"use client";
// Pantalla «Carruseles» (C5; D.7, maqueta nueva): primero la lista (GET /api/carruseles) con la miniatura del slide 1, título,
// fase y fecha; «Nuevo carrusel» se abre en una ventana y el kit de marca va plegado debajo.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { GalleryHorizontal, ImageOff, Plus, X } from "lucide-react";
import type { CarruselPublico } from "@/contratos/tipos";
import { claseFase, claveFase, miniatura } from "@/lib/carruseles-ui";
import type { IdiomaInterfaz } from "@/i18n/textos";
import { AvisoFallo } from "./Estados";
import { KMarcaCarrusel } from "./KMarcaCarrusel";
import { KNuevoCarrusel, rutaCarrusel } from "./KNuevoCarrusel";
import { Pantalla } from "./Pantalla";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";

export function fechaCorta(iso: string, idioma: IdiomaInterfaz): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(idioma === "en" ? "en-GB" : "es-ES", { dateStyle: "medium" });
}

export function KCarruseles() {
  const { t } = useIdioma();
  const { carga, recargar } = useCarga<{ carruseles: CarruselPublico[]; solo_mac?: boolean }>("/api/carruseles");
  /** null: aún no se ha abierto. Al cerrarla sigue montada, para no perder el guion a medio escribir. */
  const [nuevo, setNuevo] = useState<boolean | null>(null);
  const soloMac = !carga.cargando && !!carga.datos?.solo_mac;
  return (
    <Pantalla titulo="car.titulo" texto={t("d7.piezas.car_sub")} acciones={<button type="button" className="btn btn-primario" disabled={soloMac} onClick={() => setNuevo(true)}><Plus aria-hidden="true" />{t("car.nuevo")}</button>}>
      {carga.cargando ? (
        <div role="status" className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
          <span className="sr-only">{t("app.cargando")}</span>
          <div aria-hidden="true" className="esqueleto h-72" />
          <div aria-hidden="true" className="esqueleto h-72" />
          <div aria-hidden="true" className="esqueleto h-72" />
        </div>
      ) : carga.fallo ? (
        <AvisoFallo tipo={carga.fallo} reintentar={recargar} />
      ) : (
        <>
          {soloMac && <AvisoSoloMac />}
          <ListaCarruseles carruseles={carga.datos.carruseles} />
        </>
      )}
      <KMarcaCarrusel />
      {nuevo !== null && <VentanaNuevo abierta={nuevo} alCerrar={() => setNuevo(false)} />}
    </Pantalla>
  );
}

/** F7-26: en Windows no hay motor de carruseles; se dice antes de que nadie escriba un guion. */
export function AvisoSoloMac() {
  const { t } = useIdioma();
  return <p role="note" className="aviso-caja">{t("car.solo_mac")}</p>;
}

function VentanaNuevo({ abierta, alCerrar }: { abierta: boolean; alCerrar: () => void }) {
  const { t } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar, abierta);
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (abierta) cerrar.current?.focus();
  }, [abierta]);
  return createPortal(
    <div className="capa" hidden={!abierta} onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana" role="dialog" aria-modal="true" aria-labelledby="car-nuevo-titulo">
        <div className="fila">
          <h2 id="car-nuevo-titulo">{t("car.nuevo")}</h2>
          <button ref={cerrar} type="button" className="redondo cerrar" aria-label={t("car.cerrar_visor")} onClick={alCerrar}><X aria-hidden="true" /></button>
        </div>
        <KNuevoCarrusel />
      </div>
    </div>,
    document.body,
  );
}

export function ListaCarruseles({ carruseles }: { carruseles: CarruselPublico[] }) {
  const { t, idioma } = useIdioma();
  if (carruseles.length === 0)
    return (
      <div className="caja vacio flex flex-col items-center gap-2">
        <GalleryHorizontal aria-hidden="true" />
        <p>{t("car.vacio")}</p>
      </div>
    );
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] items-start gap-4" data-car-lista>
      {carruseles.map((c) => {
        const img = miniatura(c);
        const titulo = c.titulo.trim() || t("car.sin_titulo");
        return (
          <li key={c.id}>
            <Link href={rutaCarrusel(c.id)} className="tarj group" data-car-item={c.id}>
              <span className="relative block aspect-[4/5] overflow-hidden rounded-[var(--r-fila)] border border-[var(--borde)] bg-[var(--panel-2)] transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none">
                {img ? (
                  <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full flex-col items-center justify-center gap-1.5 text-[12px] text-[var(--texto-3)]">
                    <ImageOff aria-hidden="true" />
                    {t("car.sin_miniatura")}
                  </span>
                )}
              </span>
              <span className="pie">
                <b>{titulo}</b>
                <span className={`chip mt-1.5 ${claseFase(c.fase)}`}>{t(claveFase(c.fase))}</span>
                <span className="xs mt-1 block">{t("car.slides_n", { n: c.slides })} · {t("car.creado", { fecha: fechaCorta(c.creado_en, idioma) })}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
