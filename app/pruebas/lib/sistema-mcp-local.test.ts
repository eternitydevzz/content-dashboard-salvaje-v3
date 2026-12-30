// Auditoría 20-dic §6.10: en modo local, Sistema enseña el `claude mcp add` listo para copiar (como ya hace en central),
// el mismo de docs/INSTALAR.md. La clave solo va en el texto justo después de crearla; si no, la variable con un hueco.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { ComandoMcp, GSistema, MoverDatos, comandoMcpLocal, comandoMoverDatos } from "@/componentes/GSistema";

afterEach(() => vi.unstubAllGlobals());

describe("comandoMcpLocal", () => {
  it("es el de INSTALAR.md: --scope user, MCLIPS_CLAVE y node <carpeta>/cli/mcp.ts", () => {
    const c = comandoMcpLocal();
    expect(c).toMatch(/^claude mcp add --scope user maestria-clips -e MCLIPS_CLAVE=PEGA_AQUI_TU_CLAVE -- node "[^"]+\/cli\/mcp\.ts"$/);
    expect(c).not.toContain("mclips_");
  });

  it("abierta con el icono en su propio puerto, lleva el puerto y un nombre propio; en el de siempre, no cambia", () => {
    expect(comandoMcpLocal("mclips_abc", false, "4327")).toMatch(/^claude mcp add --scope user maestria-clips-4327 -e MCLIPS_CLAVE=mclips_abc -e MCLIPS_PUERTO=4327 -- node "/);
    expect(comandoMcpLocal("mclips_abc", false, "4317")).toBe(comandoMcpLocal("mclips_abc"));
    expect(comandoMcpLocal("mclips_abc", false, "")).toBe(comandoMcpLocal("mclips_abc"));
    expect(comandoMcpLocal("mclips_abc", false, "4327; rm -rf x")).toBe(comandoMcpLocal("mclips_abc"));
  });

  it("con la clave recién creada, la lleva puesta", () => {
    expect(comandoMcpLocal("mclips_abc")).toContain("-e MCLIPS_CLAVE=mclips_abc -- node");
  });
});

describe("F7-44 · en Windows", () => {
  const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));

  it("el comando del MCP lleva una ruta de Windows y la ayuda habla de PowerShell", () => {
    expect(comandoMcpLocal("mclips_abc", true)).toBe('claude mcp add --scope user maestria-clips -e MCLIPS_CLAVE=mclips_abc -- node "C:\\Users\\tu-usuario\\Salvaje Central\\cli\\mcp.ts"');
    for (const clave of [undefined, "mclips_abc"]) {
      const html = pintar(createElement(ComandoMcp, { windows: true, clave }));
      expect(html).toContain("PowerShell");
      expect(html).not.toContain("Terminal");
    }
  });

  it("mover datos: robocopy desde la carpeta de ahora y .mclips-datos solo si la copia salió bien", () => {
    const c = comandoMoverDatos(true, "C:\\Users\\O'Neil\\datos");
    expect(c).toContain("robocopy 'C:\\Users\\O''Neil\\datos' $destino /E");
    expect(c).toMatch(/if \(\$LASTEXITCODE -lt 8\) \{ Set-Content -LiteralPath \.mclips-datos/);
    const html = pintar(createElement(MoverDatos, { windows: true, origen: "C:\\datos" }));
    expect(html).toContain("PowerShell");
    expect(html).not.toMatch(/zsh|Terminal|Volumes/);
    expect(pintar(createElement(MoverDatos, { windows: false, origen: "/x" }))).toContain("zsh mac/mover-datos.sh");
  });
});

describe("Sistema en modo local", () => {
  it("enseña el comando para conectar Claude Code, sin ninguna clave", () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(GSistema)));
    expect(html).toContain("claude mcp add --scope user maestria-clips -e MCLIPS_CLAVE=PEGA_AQUI_TU_CLAVE");
    expect(html).not.toMatch(/mclips_[A-Za-z0-9_-]{8}/);
  });
});
