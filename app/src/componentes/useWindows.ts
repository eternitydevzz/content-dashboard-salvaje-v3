"use client";
// F7-59: ¿la persona está en Windows? La app se abre en el mismo equipo donde corre, así que vale lo que diga su navegador.
// Con useSyncExternalStore el servidor pinta lo de Mac y el navegador lo corrige al cargar, sin aviso de hidratación.
import { useSyncExternalStore } from "react";

const sinCambios = () => () => undefined;

export function useWindows(): boolean {
  return useSyncExternalStore(sinCambios, () => /Windows/.test(navigator.userAgent), () => false);
}

/** Dónde se escriben las órdenes en cada sistema. */
export const consolaDe = (windows: boolean) => (windows ? "PowerShell" : "Terminal");
