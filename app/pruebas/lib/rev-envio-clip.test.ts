// @vitest-environment jsdom
// F7-39 · «Enviar a revisión»: al cambiar de clip se vacían las marcas; no se pueden mandar las versiones del clip anterior.
import { afterEach, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { FormEnvio } from "@/componentes/RevEnvio";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let raiz: Root | null = null;
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

it("mientras cargan las versiones del clip nuevo no queda nada marcado que enviar", async () => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL) => {
    const clip = String(u).split("/")[3];
    if (clip === "C2") await espera;
    return new Response(JSON.stringify({ versiones: [{ id: `${clip}-v1`, gancho: null }] }), { status: 200 });
  }));
  const caja = document.body.appendChild(document.createElement("div"));
  raiz = createRoot(caja);
  const props = { clips: [{ id: "C1", titulo: "Uno" }, { id: "C2", titulo: "Dos" }], cuentas: [{ id: "K1", red: "instagram", usuario: "x" }], carpetaDrive: null, alCerrar: () => undefined, alEnviado: () => undefined };
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(FormEnvio, props))));
  const enviar = () => [...caja.querySelectorAll<HTMLButtonElement>("form button")].at(-1)!;
  await vi.waitFor(() => expect(enviar().disabled).toBe(false));

  const elegir = caja.querySelector<HTMLSelectElement>("#rev-clip")!;
  await act(async () => {
    elegir.value = "C2";
    elegir.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(enviar().disabled).toBe(true);
  await act(async () => soltar());
  await vi.waitFor(() => expect(enviar().disabled).toBe(false));
});
