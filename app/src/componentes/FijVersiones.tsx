// F8 · Tarjeta «Versiones» de Fijados (maqueta v2, V.fijados): una imagen por frase, su estado, la cuenta y «Publicar».
// Sin estado propio: lo lleva FijPantalla. Tras publicar enseña cómo fijarlo a mano (no sabemos si Instagram deja por API).
import { Send } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import type { FijadoPublico } from "@/app/api/fijados/fijados";

const CHIP: Record<FijadoPublico["estado"], string> = { generado: "chip gris", en_zernio: "chip morado", dudoso: "chip aviso", publicada: "chip ok", fallida: "chip mal" };

/** P4-3: lo que «Publicar» envía. Lo publicado y lo que ya está en Zernio no se reenvía; lo dudoso se comprueba antes. */
export const porEnviar = (f: Pick<FijadoPublico, "estado">) => f.estado === "generado" || f.estado === "fallida" || f.estado === "dudoso";

export function FijVersiones({
  fijados,
  cuentas,
  cuenta,
  elegirCuenta,
  alPublicar,
  ocupado,
  aviso,
  t,
}: {
  fijados: FijadoPublico[];
  cuentas: { id: string; usuario: string }[];
  cuenta: string;
  elegirCuenta: (id: string) => void;
  alPublicar: () => void;
  ocupado: boolean;
  aviso: "fijar_a_mano" | null;
  t: (k: ClaveTexto, v?: Record<string, string | number>) => string;
}) {
  const pendientes = fijados.filter(porEnviar).length;
  return (
    <section aria-labelledby="fij-versiones">
      <h2 id="fij-versiones">{t("d7.piezas.fij_asi")}</h2>
      {fijados.length === 0 ? (
        <p className="caja vacio mt">{t("d7.piezas.fij_vacio")}</p>
      ) : (
        <ul className="mt grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
          {fijados.map((f) => (
            <li key={f.id} className="flex flex-col gap-1.5">
              <img src={f.url} alt={f.frase} loading="lazy" className="aspect-[4/5] w-full rounded-[var(--r-fila)] bg-[var(--panel-2)] object-cover" />
              <span className={`${CHIP[f.estado]} self-start`} title={f.error ?? undefined}>
                {t(`v2.f8.estado.${f.estado}` as ClaveTexto)}
              </span>
              {(f.estado === "en_zernio" || f.estado === "dudoso") && <span className="xs">{t(`v2.f8.ayuda.${f.estado}` as ClaveTexto)}</span>}
            </li>
          ))}
        </ul>
      )}
      {fijados.length > 0 && (
        <div className="fila mt">
          {cuentas.length ? (
            <label className="fila">
              <span className="s">{t("v2.f8.cuenta_publicar")}</span>
              <select className="campo !w-auto max-w-full" value={cuenta} onChange={(e) => elegirCuenta(e.target.value)}>
                {cuentas.map((c) => (
                  <option key={c.id} value={c.id}>
                    @{c.usuario}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="s">{t("v2.f8.sin_cuentas")}</p>
          )}
          <button type="button" className="btn btn-borde der-a" disabled={ocupado || !cuenta || !cuentas.length || pendientes === 0} onClick={alPublicar}>
            <Send aria-hidden="true" />
            {ocupado ? t("v2.f8.publicando") : t("v2.f8.publicar")}
          </button>
        </div>
      )}
      {fijados.length > 0 && pendientes === 0 && !aviso && (
        <p className="ay">
          {t("v2.f8.nada_que_publicar")}
        </p>
      )}
      {aviso === "fijar_a_mano" && (
        <p role="status" className="aviso-caja info mt">
          {t("v2.f8.aviso_fijar")}
        </p>
      )}
    </section>
  );
}
