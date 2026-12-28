// R2 · Lista de encargos del cliente (V2-FR-052: «El encargo muestra su estado»). Solo lectura, con el JWT de la
// persona: la RLS `encargo_leer` decide qué filas ve (las que pidió, las que ejecuta, y todas si es superadmin, admin o
// director del cliente: 3.3 de DECISIONES-dueño-2026-12-16, migración 20261222000200).
// Los nombres salen de `persona` con la misma RLS: si no se pueden leer (p. ej. un clipper no lee al director), null.
import { crearClienteCentral } from "./cliente";
import { errorDeCentral } from "./revision";

export type EstadoEncargo = "pendiente" | "en_curso" | "hecho" | "fallido";

export interface EncargoVisto {
  id: string;
  tipo: "publicar" | "crear_versiones";
  /** Quien lo ejecuta (la app del clipper dueño de la cuenta o del archivo). */
  para: { id: string; nombre: string | null; soy_yo: boolean };
  pedido_por: { id: string; nombre: string | null; soy_yo: boolean };
  estado: EstadoEncargo;
  /** Solo si falló: el motivo que dejó la app que lo ejecutó. */
  motivo: string | null;
  /** F7-4: lo que avisó la app que lo hizo (límites de texto, de vídeo…), y lo mismo en inglés. */
  avisos: string[];
  avisos_en: string[];
  /** F7-48: es mío y lleva más de COLGADO_MS en curso (la app se cerró a mitad): se puede marcar fallido a mano. */
  colgado: boolean;
  creado_en: string;
  actualizado_en: string;
}

/** Un encargo en curso no se reintenta solo (podría publicarse dos veces); pasado este rato se da por colgado. */
const COLGADO_MS = 60 * 60_000;
export const estaColgado = (e: { estado: string; ejecuta: string; actualizado_en: string | null; creado_en: string }, persona_id: string, ahora: number = Date.now()) =>
  e.estado === "en_curso" && e.ejecuta === persona_id && ahora - Date.parse(e.actualizado_en ?? e.creado_en) > COLGADO_MS;

/** Cuántos se enseñan como mucho (los más nuevos). */
export const MAX_ENCARGOS = 50;

interface FilaEncargo {
  id: string;
  tipo: EncargoVisto["tipo"];
  pedido_por: string;
  ejecuta: string;
  estado: EstadoEncargo;
  resultado: Record<string, unknown> | null;
  creado_en: string;
  actualizado_en: string | null;
}

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);

/** Los encargos del cliente que la persona puede ver, del más nuevo al más antiguo. */
export async function encargosDelCliente(token: string, persona_id: string, cliente_id: string): Promise<EncargoVisto[]> {
  const c = crearClienteCentral(token);
  const r = await c
    .from("encargo")
    .select("id, tipo, pedido_por, ejecuta, estado, resultado, creado_en, actualizado_en")
    .eq("cliente_id", cliente_id)
    .is("eliminado_en", null)
    .order("creado_en", { ascending: false })
    .limit(MAX_ENCARGOS);
  if (r.error) throw errorDeCentral(r.error);
  const filas = ((r.data ?? []) as FilaEncargo[])
    .slice()
    .sort((a, b) => b.creado_en.localeCompare(a.creado_en) || b.id.localeCompare(a.id))
    .slice(0, MAX_ENCARGOS);
  const personas = [...new Set(filas.flatMap((f) => [f.ejecuta, f.pedido_por]))];
  const nombres = new Map<string, string>();
  if (personas.length) {
    const p = await c.from("persona").select("id, nombre, email").in("id", personas);
    if (p.error) throw errorDeCentral(p.error);
    for (const x of (p.data ?? []) as { id: string; nombre: string | null; email: string | null }[]) {
      const n = x.nombre?.trim() || x.email || "";
      if (n) nombres.set(x.id, n);
    }
  }
  const quien = (id: string) => ({ id, nombre: nombres.get(id) ?? null, soy_yo: id === persona_id });
  return filas.map((f) => {
    const motivo = f.estado === "fallido" && typeof f.resultado?.motivo === "string" && f.resultado.motivo.trim() ? f.resultado.motivo.trim() : null;
    return {
      id: f.id,
      tipo: f.tipo,
      para: quien(f.ejecuta),
      pedido_por: quien(f.pedido_por),
      estado: f.estado,
      motivo,
      avisos: textos(f.resultado?.avisos),
      avisos_en: textos(f.resultado?.avisos_en),
      colgado: estaColgado(f, persona_id),
      creado_en: f.creado_en,
      actualizado_en: f.actualizado_en ?? f.creado_en,
    };
  });
}
