// @vitest-environment jsdom
// F7-45 · Clientes y Equipo enseñan el error de cada acción (sin red, el mensaje llegaba vacío y no se veía nada) y no
// dan por «sin solicitudes» una lista que no se pudo leer.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/equipo", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { PantallaClientes, SelectorCliente } = await import("@/componentes/EqClientes");
const { PantallaEquipo } = await import("@/componentes/EqEquipo");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const SIN_RED = traducir("es", "app.error_red");
const CLIENTE = { id: "C1", nombre: "John", directores: [], cuentas: 1, clippers: 1, vistas_mes: 1, rol: "admin" };
const BIEN: Record<string, unknown> = {
  "GET /api/central/clientes-admin": { rol: "admin", clientes: [CLIENTE] },
  "GET /api/central/clientes": { clientes: [CLIENTE, { ...CLIENTE, id: "C2", nombre: "Cris" }], activo: "C1" },
  "GET /api/central/equipo": { rol: "admin", yo: "P1", cliente_id: "C1", personas: [] },
  "GET /api/central/solicitudes": { solicitudes: [{ id: "S1", nombre: "Eva", email: "eva@prueba.local" }], invitaciones: [] },
};

let raiz: Root | null = null;
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** Pinta con la API de mentira: lo que no está en `rutas` se queda sin red (fetch lanza); un Response sale tal cual. */
async function pintar(el: ReactElement, rutas: Record<string, unknown> = BIEN) {
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const r = rutas[`${init?.method ?? "GET"} ${String(u)}`];
    if (r === undefined) throw new TypeError("sin red");
    return r instanceof Response ? r.clone() : new Response(JSON.stringify(r), { status: 200 });
  }));
  raiz = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, el)));
  await act(async () => new Promise((r) => setTimeout(r, 20)));
}
const boton = (texto: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto)!;
const pulsar = async (texto: string) => {
  await act(async () => boton(texto).click());
  await act(async () => new Promise((r) => setTimeout(r, 20)));
};
const alerta = () => [...document.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join("\n");

describe("F7-45", () => {
  it("Clientes: si «Abrir» falla sin red se dice, y las tarjetas siguen ahí", async () => {
    await pintar(createElement(PantallaClientes));
    await pulsar(traducir("es", "v2.f2.abrir"));
    expect(alerta()).toContain(SIN_RED);
    expect(document.body.textContent).toContain("John");
  });

  it("el selector de cliente dice que no se pudo cambiar", async () => {
    await pintar(createElement(SelectorCliente, { rol: "director" }));
    const s = document.querySelector("select")!;
    await act(async () => {
      s.value = "C2";
      s.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await vi.waitFor(() => expect(alerta()).toContain(SIN_RED));
  });

  it("Equipo: rechazar sin red enseña el error", async () => {
    await pintar(createElement(PantallaEquipo));
    await pulsar(traducir("es", "v2.f2.solicitudes", { n: 1 }));
    await pulsar(traducir("es", "v2.f2.rechazar"));
    expect(alerta()).toContain(SIN_RED);
  });

  it("Equipo: si las solicitudes no se pueden leer, se dice (no «0 solicitudes» y ya)", async () => {
    const mal = new Response(JSON.stringify({ error: { codigo: "sin_conexion", mensaje: "No puedo hablar con el servidor central." } }), { status: 503 });
    await pintar(createElement(PantallaEquipo), { ...BIEN, "GET /api/central/solicitudes": mal });
    expect(alerta()).not.toBe("");
  });

  it("Equipo: con todo bien no hay ningún error a la vista", async () => {
    await pintar(createElement(PantallaEquipo));
    expect(alerta()).toBe("");
  });
});
