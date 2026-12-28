// F7-21: el prompt llega a Claude por la entrada estándar; en los argumentos quedan solo las opciones.
import { afterEach, expect, it } from "vitest";
import { prepararApp } from "../ayuda";
import { fijarEjecutorIA, pedirJsonAClaude } from "@/lib/ia";

afterEach(() => fijarEjecutorIA(null));

it("pedirJsonAClaude manda el prompt por stdin, con las mismas opciones de siempre", async () => {
  const { db } = prepararApp();
  const llamadas: { args: string[]; entrada?: string }[] = [];
  fijarEjecutorIA(async (_programa, args, o) => {
    if (args[0] !== "-p") return { codigo: 0, salida: '{"loggedIn": true, "authMethod": "claude.ai"}' };
    llamadas.push({ args, entrada: o?.entrada });
    return { codigo: 0, salida: '{"ok": 1}' };
  });
  const prompt = "Línea 1\nLínea 2 con «ñ» & 100 %\n".repeat(1000);
  expect(await pedirJsonAClaude(db, { marca_id: "M", persona_id: "P" }, "prueba", prompt)).toEqual({ ok: 1 });
  expect(llamadas).toEqual([{ args: ["-p", "--tools", "", "--no-session-persistence"], entrada: prompt }]);
});
