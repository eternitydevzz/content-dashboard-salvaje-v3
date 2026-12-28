// @vitest-environment jsdom
// D.7 · Revisión de uno en uno: se ve entero el que más espera; «Revisar» cambia de envío sin perder el comentario a medias
// ni el foco, y aprobar se confirma y manda el comentario (F7-36). «Mis envíos» ofrece «Enviar a revisión».
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { RevCola } from "@/componentes/RevCola";
import { traducir } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/revision", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const envio = (id: string, nombre: string) => ({ id, cliente_id: "C", clipper: { id: `P${id}`, nombre, en_prueba: true }, cuenta: { id: "K", red: "instagram", usuario: "marca" }, version_ids: ["v1"], enlace_drive: "https://drive.google.com/x", tipo: "trial", estado: "pendiente", comentario: null, creado_en: "2026-12-15T10:00:00Z" });

let raiz: Root | null = null;
let caja: HTMLDivElement;
let posts: { url: string; cuerpo: unknown }[] = [];
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
  posts = [];
});

async function pintar(extra: object) {
  const estado = { rol: "director", en_prueba: null, puede_revisar: true, puede_publicar: true, puede_enviar: false, carpeta_drive: null, cuentas: [], cola: [], mios: [], ...extra };
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u);
    if (init?.method === "POST") {
      posts.push({ url, cuerpo: JSON.parse(String(init.body)) });
      return json({ encargos: 1 });
    }
    if (url === "/api/central/revision") return json(estado);
    if (url === "/api/central/encargos") return json({ encargos: [] });
    if (url === "/api/sesion") return json({ modo: "central" });
    if (url === "/api/galeria") return json({ brutos: [] });
    return json({ error: { codigo: "no_encontrado", mensaje: "" } }, 404);
  }));
  localStorage.setItem("mclips_idioma", "es");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(RevCola))));
  for (let i = 0; i < 10; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
}
const vistos = () => [...caja.querySelectorAll("article")].filter((a) => !a.closest("[hidden]"));
const boton = (texto: string, en: Element = caja) => [...en.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto)!;

describe("Revisión (D.7)", () => {
  it("uno a la vista; «Revisar» cambia, lleva el foco y conserva el comentario; aprobar pide confirmar y manda el comentario al envío elegido", async () => {
    await pintar({ cola: [envio("E1", "Leo"), envio("E2", "Iván")] });
    expect(vistos().map((a) => a.getAttribute("aria-label"))).toEqual(["Leo"]);
    const area = vistos()[0].querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Más corto");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => boton(ES("d7.publicar.rev_revisar")).click());
    expect(vistos().map((a) => a.getAttribute("aria-label"))).toEqual(["Iván"]);
    expect(document.activeElement?.id).toBe("rev-envio-E2");
    await act(async () => boton(ES("d7.publicar.rev_revisar")).click());
    expect(vistos()[0].querySelector("textarea")!.value).toBe("Más corto");
    expect(posts).toEqual([]);
    await act(async () => boton(ES("v2.f4a.aprobar"), vistos()[0]).click());
    expect(posts).toEqual([]);
    await act(async () => boton(ES("v2.f4a.cancelar"), vistos()[0]).click());
    expect(posts).toEqual([]);
    await act(async () => boton(ES("v2.f4a.aprobar"), vistos()[0]).click());
    await act(async () => boton(ES("v2.f4a.aprobar_si"), vistos()[0]).click());
    expect(posts).toEqual([{ url: "/api/central/revision/E1", cuerpo: { accion: "aprobar", comentario: "Más corto" } }]);
  });

  it("clipper: el título es «Mis envíos» y sale «Enviar a revisión»; quien ya publica no lo ve", async () => {
    await pintar({ rol: "clipper", puede_revisar: false, puede_enviar: true, en_prueba: true });
    expect(caja.querySelector("h1")!.textContent).toBe(ES("d7.publicar.rev_mis_envios"));
    expect(boton(ES("v2.f4a.enviar"))).toBeTruthy();
    await act(async () => raiz!.unmount());
    caja.remove();
    await pintar({ rol: "clipper", puede_revisar: false, puede_enviar: false, en_prueba: false });
    expect(boton(ES("v2.f4a.enviar"))).toBeUndefined();
    expect(caja.textContent).toContain(ES("d7.publicar.rev_sub_mios_solo"));
  });
});
