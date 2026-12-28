// @vitest-environment jsdom
// F7-40: «Marcar pagado» pide confirmación (un pago marcado no se puede desmarcar desde la app).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { PagMesVista } from "@/componentes/PagMes";
import type { DatosPagos, FilaPago } from "@/lib/central/pagos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fila: FilaPago = { id: "P1", clipper_id: "M", nombre: "Mateo R.", vistas: 100_000, publicaciones: 1, tarifa_por_mil: 1, importe: 120, bonus: 20, estado: "cerrado" };
const datos: DatosPagos = { mes: "2026-11-01", filas: [fila], tarifa: 1, total_vistas: 100_000, total_importe: 120, total_bonus: 20, trials_cuentan: true, cerrado: true, puede_cerrar: false, puede_marcar: true };
let caja: HTMLElement;
let raiz: Root;
const alMarcar = vi.fn();

beforeEach(async () => {
  alMarcar.mockClear();
  caja = document.body.appendChild(document.createElement("div"));
  raiz = createRoot(caja);
  await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(PagMesVista, { datos, meses: ["2026-11-01"], alCambiarMes: () => {}, alCerrar: () => {}, alMarcar, ocupado: false }))));
});
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
});

const pulsar = (texto: string) => act(async () => [...caja.querySelectorAll("button")].find((b) => b.textContent === texto)!.click());
const dialogo = () => caja.querySelector('[role="alertdialog"]');

it("pregunta a quién y cuánto; solo con el sí se marca", async () => {
  await pulsar("Marcar pagado");
  expect(alMarcar).not.toHaveBeenCalled();
  expect(dialogo()!.textContent).toContain("¿Marcar como pagados $120,00 a Mateo R. (Noviembre 2026)?");
  await pulsar("Sí, marcar pagado");
  expect(alMarcar).toHaveBeenCalledExactlyOnceWith(fila);
  expect(dialogo()).toBeNull();
});

it("Cancelar no marca nada", async () => {
  await pulsar("Marcar pagado");
  await pulsar("Cancelar");
  expect(alMarcar).not.toHaveBeenCalled();
  expect(dialogo()).toBeNull();
});
