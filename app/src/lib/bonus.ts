// V2 · bonus por hitos de vistas: por cada publicación que llega a un hito, un extra, una sola vez por publicación e hito.
// Quién cobra y en qué mes lo decide el central (20261231001000_bonus_hitos.sql); aquí, la cuenta pura y la validación.

export interface Hito {
  vistas: number;
  importe: number;
}

/** Los mismos que pone la migración por defecto en ajuste_global.hitos_bonus. */
export const HITOS_POR_DEFECTO: Hito[] = [
  { vistas: 100_000, importe: 20 },
  { vistas: 500_000, importe: 75 },
  { vistas: 1_000_000, importe: 200 },
];

export const MAX_HITOS = 10;

/** Lo que suma una publicación con esas vistas: todos los hitos alcanzados, no solo el último. */
export function bonusDePublicacion(vistas: number, hitos: Hito[]): number {
  return Math.round(hitos.reduce((s, h) => (vistas >= h.vistas ? s + h.importe : s), 0) * 100) / 100;
}

/** La lista ordenada por vistas, o null si algo no vale (los mismos límites que hitos_validos() en el central). */
export function validarHitos(valor: unknown): Hito[] | null {
  if (!Array.isArray(valor) || valor.length > MAX_HITOS) return null;
  const hitos: Hito[] = [];
  for (const h of valor as (Partial<Record<keyof Hito, unknown>> | null)[]) {
    const vistas = h?.vistas;
    const importe = h?.importe;
    if (typeof vistas !== "number" || !Number.isInteger(vistas) || vistas <= 0 || vistas > 2_000_000_000) return null;
    if (typeof importe !== "number" || !(importe >= 0 && importe <= 1_000_000)) return null;
    hitos.push({ vistas, importe });
  }
  if (new Set(hitos.map((h) => h.vistas)).size !== hitos.length) return null;
  return hitos.sort((a, b) => a.vistas - b.vistas);
}
