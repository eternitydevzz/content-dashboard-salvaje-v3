// Ayuda de pruebas (F7-21): el prompt de Claude viaja por stdin (opciones.entrada). Este fijarEjecutorIA se lo da al
// ejecutor falso detrás de «-p», donde lo leen las pruebas que miran qué se le pide. Que va por stdin lo mira ia-entrada.test.ts.
import * as ia from "@/lib/ia";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";

export function fijarEjecutorIA(e: Ejecutor | null): void {
  ia.fijarEjecutorIA(e && ((programa, args, o) => e(programa, o?.entrada === undefined ? args : [args[0], o.entrada, ...args.slice(1)], o)));
}
