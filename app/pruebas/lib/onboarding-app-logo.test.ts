// @vitest-environment jsdom
// 5B.8 · El paso «logo» enseña el logo elegido antes de guardarlo. Al volver «Atrás» sin guardarlo, la app deja de usar esa
// imagen (su dirección blob: ya no vale) y vuelve a la guardada.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { OnboardingApp } from "@/componentes/OnboardingApp";
import { traducir, type ClaveTexto } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/bienvenida", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "content-type": "application/json" } });
let raiz: Root;
let caja: HTMLDivElement;
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});
const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const pulsar = async (clave: ClaveTexto) => {
  const b = [...caja.querySelectorAll("button")].find((x) => x.textContent?.trim() === traducir("es", clave));
  expect(b, `${clave}\n${caja.innerHTML}`).toBeTruthy();
  await act(async () => b!.click());
  await pausa();
};
const logo = () => document.documentElement.style.getPropertyValue("--logo");

describe("OnboardingApp · logo sin guardar", () => {
  for (const [caso, ruta, esperado] of [["con otro logo ya guardado", "logo.png", 'url("/api/marca/logo")'], ["sin logo guardado", null, ""]] as const) {
    it(`al volver «Atrás», ${caso}, no se queda la imagen borrada`, async () => {
      vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL) => {
        if (String(u) === "/api/marca/branding") return json({ branding: { accent: "#10B981", good: "#16A34A", bad: "#E5322D", ink: "#111111" } });
        if (String(u) === "/api/cuentas") return json({ cuentas: [] });
        return json({ nombre: "Estudio Ana", cliente_ideal: "", logo_ruta: ruta });
      }));
      URL.createObjectURL = () => "blob:elegido";
      const borradas: string[] = [];
      URL.revokeObjectURL = (u: string) => void borradas.push(u);
      caja = document.createElement("div");
      document.body.appendChild(caja);
      raiz = createRoot(caja);
      await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(OnboardingApp, { haySesion: true, alClasica: () => undefined }))));
      await pausa();
      await pulsar("onbc.empezar");
      for (let i = 0; i < 3; i++) await pulsar("onbc.siguiente"); // nombre → color → cliente → logo
      const archivo = caja.querySelector<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(archivo, "files", { value: [new File(["x"], "logo.png", { type: "image/png" })] });
      await act(async () => archivo.dispatchEvent(new Event("change", { bubbles: true })));
      expect(logo()).toBe('url("blob:elegido")');
      await pulsar("onbc.atras");
      expect(borradas).toEqual(["blob:elegido"]);
      expect(logo()).toBe(esperado);
    });
  }
});

describe("OnboardingApp · V3, alta única", () => {
  it("sin sesión, la portada pregunta «Trabajo solo» o «Tengo equipo»; «Tengo equipo» lleva a la entrada de equipo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({})));
    const alClasica = vi.fn();
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(OnboardingApp, { haySesion: false, alClasica }))));
    await pausa();
    const botones = [...caja.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(botones).toContain("Trabajo solo");
    expect(botones).not.toContain(traducir("es", "onbc.empezar"));
    await pulsar("onbc.equipo");
    expect(alClasica).toHaveBeenCalledTimes(1);
  });
});
