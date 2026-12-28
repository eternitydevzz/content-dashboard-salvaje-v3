// F7-59 · Conexiones en Windows: ni Terminal, ni brew, ni .command, ni «este Mac». Se simula Windows cambiando useWindows.
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ConexionPublica } from "@/contratos/tipos";

vi.mock("@/componentes/useWindows", async (original) => ({ ...(await original<typeof import("@/componentes/useWindows")>()), useWindows: () => true }));

import { ProveedorIdioma } from "@/componentes/Idioma";
import { AyudaConectar, FilaConexion, PasosComoFunciona, promptInstalar } from "@/componentes/Onboarding";
import { traducir } from "@/i18n/textos";

const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));
const DE_MAC = /Terminal|brew|\.command|este Mac/;

describe("Conexiones en Windows", () => {
  it("conectar Claude: los pasos, la ayuda de la fila y la orden hablan de PowerShell", () => {
    const claude = { servicio: "claude", estado: "sin_configurar", ultimos4: null } as unknown as ConexionPublica;
    for (const el of [
      createElement(PasosComoFunciona, { servicio: "claude" }),
      createElement(FilaConexion, { c: claude, alCambiar: () => undefined }),
      createElement(AyudaConectar, { servicio: "claude" }),
    ]) {
      const html = pintar(el);
      expect(html).toContain("PowerShell");
      expect(html).not.toMatch(DE_MAC);
      expect(html).not.toContain("{consola}");
    }
  });

  it("en inglés, cómo instalar cada programa que falta es lo de Windows", () => {
    for (const id of ["ffmpeg", "ffprobe", "python", "whisper", "yt_dlp", "claude", "navegador", "hyperframes"]) {
      const r = { id, detalle: "x", como_arreglar: "texto de la API" };
      const arreglo = /What the app suggests: (.*)/.exec(promptInstalar("en", r, true))![1];
      expect(arreglo, id).toMatch(/PowerShell|\.cmd/);
      expect(arreglo, id).not.toMatch(DE_MAC);
      expect(promptInstalar("es", r, true), id).toContain("texto de la API"); // en español lo da la API, ya según el sistema
    }
    expect(traducir("es", "n1.req_claude_prompt")).toContain("windows\\instalar.ps1 -Comprobar");
  });
});
