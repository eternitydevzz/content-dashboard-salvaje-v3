// @vitest-environment jsdom
// 5B.7 · Sonidos y celebración: suena una vez al acabar una edición y cuando Zernio confirma una publicación; nunca con un
// fallo ni en silencio. Interruptor en Ajustes (misma clave que el botón del onboarding). El audio es falso: cuenta tonos.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TEXTOS, traducir, type ClaveTexto } from "@/i18n/textos";

const url = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => {
  const router = { push: () => undefined, replace: () => undefined };
  return { useSearchParams: () => new URLSearchParams(url.query), usePathname: () => "/", useRouter: () => router };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLAVE = "maestria-sonido";
/** Tonos de `Sfx.success`, el sonido de los tres momentos. */
const EXITO = 4;
let tonos = 0;
class AudioFalso {
  state = "running";
  currentTime = 0;
  destination = {};
  createBuffer = () => ({});
  createBufferSource = () => ({ connect() {}, start() {} });
  createGain = () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
  createOscillator = () => {
    tonos++;
    return { frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} };
  };
}

const ES = (c: ClaveTexto, v?: Record<string, string | number>) => traducir("es", c, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
type Rutas = Record<string, () => unknown>;

let raiz: Root | null = null;
let caja: HTMLDivElement;
let lecturas: string[] = [];

beforeEach(() => {
  vi.resetModules(); // cada prueba, con la memoria de sonidos vacía
  localStorage.clear();
  localStorage.setItem("mclips_idioma", "es");
  tonos = 0;
  lecturas = [];
  url.query = "";
  vi.stubGlobal("AudioContext", AudioFalso);
});
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 300; i++) {
    if (condicion()) return;
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  }
  throw new Error(`No llegó: ${que}\n${caja.innerHTML}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto && !b.disabled) ?? null;
const pulsar = async (texto: string) => {
  await esperar(() => boton(texto), texto);
  await act(async () => boton(texto)!.click());
};

/** Pinta la pantalla con un fetch falso; las rutas van como «GET /api/…». */
async function pintar(cargar: () => Promise<ComponentType>, rutas: Rutas) {
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const clave = `${init?.method ?? "GET"} ${String(entrada)}`;
    lecturas.push(clave);
    return rutas[clave] ? json(rutas[clave]()) : json({ error: { codigo: "no_encontrado", mensaje: clave } }, 404);
  }));
  const Pantalla = await cargar();
  const { ProveedorIdioma } = await import("@/componentes/Idioma");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Pantalla))));
}

describe("sfx · los tres momentos", () => {
  it("cada momento suena una sola vez por id", async () => {
    const { sonar } = await import("@/lib/sfx");
    for (const m of ["onboarding", "edicion", "publicado"] as const) {
      tonos = 0;
      sonar(m, "X");
      sonar(m, "X");
      expect(tonos, m).toBe(EXITO);
    }
    sonar("edicion", "Y");
    expect(tonos).toBe(EXITO * 2);
  });

  it("en silencio no se crea ningún sonido, aunque nadie llame antes a iniciarSonidos", async () => {
    localStorage.setItem(CLAVE, "off");
    const { sonar, sonidosActivos } = await import("@/lib/sfx");
    expect(sonidosActivos()).toBe(false);
    sonar("publicado", "X");
    expect(tonos).toBe(0);
  });

  it("sin audio en el navegador, o si el audio falla, no lanza", async () => {
    vi.stubGlobal("AudioContext", undefined);
    let { sonar } = await import("@/lib/sfx");
    expect(() => sonar("edicion", "X")).not.toThrow();
    vi.resetModules();
    vi.stubGlobal("AudioContext", class { constructor() { throw new Error("sin audio"); } });
    ({ sonar } = await import("@/lib/sfx"));
    expect(() => sonar("edicion", "X")).not.toThrow();
  });

  it("encendidos si no hay nada guardado; el botón del onboarding y el interruptor dicen lo mismo", async () => {
    const { Sfx, sonidosActivos, guardarSonidos } = await import("@/lib/sfx");
    expect(sonidosActivos()).toBe(true);
    Sfx.alternar();
    expect([sonidosActivos(), Sfx.enSilencio(), localStorage.getItem(CLAVE)]).toEqual([false, true, "off"]);
    guardarSonidos(true);
    expect([sonidosActivos(), Sfx.enSilencio(), localStorage.getItem(CLAVE)]).toEqual([true, false, "on"]);
    guardarSonidos(true); // ya lo estaba: no lo da la vuelta
    expect(sonidosActivos()).toBe(true);
    guardarSonidos(false);
    expect([sonidosActivos(), Sfx.enSilencio(), localStorage.getItem(CLAVE)]).toEqual([false, true, "off"]);
  });
});

describe("confeti", () => {
  const conMovimiento = (reducir: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: reducir }));
  afterEach(() => document.querySelectorAll(".cm-confetti").forEach((e) => e.remove()));

  it("con «reducir movimiento» no hay confeti", async () => {
    conMovimiento(true);
    (await import("@/lib/confeti")).confeti(5);
    expect(document.querySelectorAll(".cm-confetti")).toHaveLength(0);
  });

  it("sin él, con los colores de la marca", async () => {
    conMovimiento(false);
    (await import("@/lib/confeti")).confeti(5);
    const colores = [...document.querySelectorAll<HTMLElement>(".cm-confetti")].map((e) => e.style.background);
    expect(colores).toHaveLength(5);
    for (const c of ["rgb(128, 117, 106)", "rgb(179, 156, 127)", "rgb(116, 111, 108)"]) expect(colores).toContain(c);
  });
});

describe("Ajustes · interruptor «Sonidos»", () => {
  const ajustes = async () => (await import("@/componentes/GAjustes")).GAjustes;
  const casilla = () => [...caja.querySelectorAll("label.interruptor")].find((l) => l.textContent === ES("v2.sonidos.titulo"))?.querySelector("input");

  it("viene encendido; al apagarlo se guarda y ya no suena nada", async () => {
    await pintar(ajustes, {});
    await esperar(casilla, "el interruptor");
    expect(casilla()!.checked).toBe(true);
    await act(async () => casilla()!.click());
    expect(casilla()!.checked).toBe(false);
    expect(localStorage.getItem(CLAVE)).toBe("off");
    (await import("@/lib/sfx")).sonar("edicion", "X");
    expect(tonos).toBe(0);
  });

  it("quien silenció en el onboarding lo ve apagado; textos en los dos idiomas", async () => {
    localStorage.setItem(CLAVE, "off");
    await pintar(ajustes, {});
    await esperar(() => casilla()?.checked === false, "el interruptor apagado");
    for (const k of ["v2.sonidos.titulo", "v2.sonidos.ayuda"] as const) expect(TEXTOS.en[k]).not.toBe(TEXTOS.es[k]);
  });
});

describe("el final del onboarding", () => {
  afterEach(() => vi.doUnmock("@/componentes/Onboarding"));

  /** Recorre los pasos hasta el resumen y devuelve los tonos de la última pulsación. */
  async function terminar() {
    vi.stubGlobal("matchMedia", () => ({ matches: true })); // sin confeti
    // Conexiones y ubicación traen su propio botón; aquí solo importa que avisan al acabar.
    vi.doMock("@/componentes/Onboarding", () => {
      const paso = (texto: string) => ({ alTerminar }: { alTerminar: () => void }) => createElement("button", { type: "button", onClick: alTerminar }, texto);
      return { Onboarding: () => null, FormCuenta: () => null, ClaveRecuperacion: () => null, PasoConexiones: paso("fin conexiones"), PasoUbicacion: paso("fin ubicación") };
    });
    const marca = () => ({ nombre: "Ana", cliente_ideal: "", logo_ruta: null });
    await pintar(async () => {
      const { OnboardingApp } = await import("@/componentes/OnboardingApp");
      return () => createElement(OnboardingApp, { haySesion: true, alClasica: () => undefined });
    }, {
      "GET /api/marca": marca, "PUT /api/marca": marca,
      "GET /api/marca/branding": () => ({ branding: null }), "PUT /api/marca/branding": () => ({ branding: null }),
      "GET /api/cuentas": () => ({ cuentas: [] }),
    });
    await pulsar(ES("onbc.empezar"));
    for (const c of ["nombre", "color", "cliente", "logo"] as const) {
      await esperar(() => caja.querySelector("h1")?.textContent === ES(`onbc.${c}_titulo`), c);
      await pulsar(ES("onbc.siguiente"));
    }
    await pulsar("fin conexiones");
    await pulsar(ES("onbc.siguiente"));
    await esperar(() => boton("fin ubicación"), "la ubicación");
    const antes = tonos;
    await pulsar("fin ubicación");
    await esperar(() => caja.querySelector("h1")?.textContent === ES("onbc.fin_titulo"), "el final");
    return tonos - antes;
  }

  it("suena una vez al llegar: solo la celebración, sin el clic de cambiar de paso encima", async () => expect(await terminar()).toBe(EXITO));

  it("en silencio, nada", async () => {
    localStorage.setItem(CLAVE, "off");
    expect(await terminar()).toBe(0);
  });
});

describe("una edición", () => {
  const trabajo = (id: string, estado: string, resultado: unknown) => ({ id, tipo: "reelkit", estado, progreso: 1, paso: null, resultado });
  const versiones = async () => (await import("@/componentes/BVersiones")).BVersiones;
  const ESTILO = { id: "S1", nombre: "Estilo", motor: "reelkit", estado: "validado", validado_en: "2026-12-11T12:00:00Z", creado_en: "2026-12-11T12:00:00Z", huecos: [] };
  const CLIP = { id: "C1", inicio_s: 0, fin_s: 6, puntuacion: 0.9, bruto_id: "B1" };

  async function editar(fin: unknown) {
    window.history.replaceState(null, "", "/versiones?clip=C1");
    await pintar(versiones, {
      "GET /api/clips": () => ({ clips: [CLIP, { ...CLIP, id: "C2" }] }),
      "GET /api/estilos": () => ({ estilos: [ESTILO] }),
      "GET /api/clips/C1/paginas": () => ({ paginas: [], buscado_en: null }),
      "POST /api/clips/C1/editar": () => ({ trabajo_id: "T1" }),
      "GET /api/trabajos/T1": () => fin,
    });
    const casilla = () => caja.querySelector<HTMLInputElement>("input[type=checkbox][value='S1']");
    await esperar(casilla, "el estilo");
    await act(async () => casilla()!.click());
    await pulsar(ES("edi3.editar_con", { estilo: "Estilo" }));
    await esperar(() => lecturas.includes("GET /api/trabajos/T1"), "el trabajo");
    await act(async () => void (await new Promise((r) => setTimeout(r, 300))));
  }

  it("Editar: terminada suena una vez", async () => {
    await editar(trabajo("T1", "hecho", { datos: { clip_id: "C2" } }));
    expect(tonos).toBe(EXITO);
  });
  it("Editar: fallida no suena", async () => {
    await editar(trabajo("T1", "fallido", { error: "mal" }));
    expect(tonos).toBe(0);
  });
  it("Editar: una vista rápida (montada sin renderizar) aún no es una edición terminada", async () => {
    await editar(trabajo("T1", "hecho", { datos: {} }));
    expect(tonos).toBe(0);
  });

  for (const [estado, resultado, esperado] of [["hecho", { datos: { clip_id: "C2" } }, EXITO], ["fallido", { error: "mal" }, 0]] as const) {
    it(`En el estudio: ${estado} → ${esperado} tonos`, async () => {
      window.history.replaceState(null, "", "/versiones?clip=C1&estudio=1");
      const ed = (o: object) => ({ padre_id: null, origen: "estilo", pedido: null, estado: "hecha", clip_id: null, estilo: { id: "S1", nombre: "Estilo" }, trabajo_id: null, creado_en: "2026-12-13T10:00:00Z", ...o });
      await pintar(versiones, {
        "GET /api/clips": () => ({ clips: [{ ...CLIP, id: "C0" }, CLIP] }),
        "GET /api/estilos": () => ({ estilos: [ESTILO] }),
        "GET /api/clips/C1/ediciones": () => ({ clip_origen_id: "C0", ediciones: [ed({ id: "E1", numero: 1, clip_id: "C1" }), ed({ id: "E2", numero: 2, padre_id: "E1", estado: "en_curso", trabajo_id: "T3" })], chat: [] }),
        "GET /api/trabajos/T3": () => trabajo("T3", estado, resultado),
      });
      await esperar(() => lecturas.includes("GET /api/trabajos/T3"), "el render");
      await act(async () => void (await new Promise((r) => setTimeout(r, 300))));
      expect(tonos).toBe(esperado);
    });
  }

  it("En lote: suena la terminada, no la fallida", async () => {
    window.history.replaceState(null, "", "/versiones?clip=C1");
    await pintar(versiones, {
      "GET /api/clips": () => ({ clips: [CLIP, { ...CLIP, id: "C2" }] }),
      "GET /api/estilos": () => ({ estilos: [ESTILO, { ...ESTILO, id: "S2", nombre: "Otro" }] }),
      "GET /api/clips/C1/paginas": () => ({ paginas: [], buscado_en: null }),
      "POST /api/clips/C1/editar": () => ({ ediciones: [{ estilo_id: "S1", trabajo_id: "L1" }, { estilo_id: "S2", trabajo_id: "L2" }] }),
      "GET /api/trabajos/L1": () => trabajo("L1", "hecho", { datos: { clip_id: "C2" } }),
      "GET /api/trabajos/L2": () => trabajo("L2", "fallido", { error: "mal" }),
    });
    for (const id of ["S1", "S2"]) {
      const casilla = () => caja.querySelector<HTMLInputElement>(`input[type=checkbox][value='${id}']`);
      await esperar(casilla, id);
      await act(async () => casilla()!.click());
    }
    await pulsar(ES("e.edi_boton_n", { n: 2 }));
    await esperar(() => lecturas.includes("GET /api/trabajos/L1") && lecturas.includes("GET /api/trabajos/L2"), "los dos trabajos");
    await act(async () => void (await new Promise((r) => setTimeout(r, 300))));
    expect(tonos).toBe(EXITO);
  });

  const BRUTO = { id: "B2", nombre: "corto.mp4", origen: "archivo", url: null, creado_en: "2026-12-12T10:00:00Z", guion_id: null, guion_tema: null, duracion_s: 40, transcripcion_ruta: "t.json" };
  for (const [estado, resultado, esperado] of [["hecho", { datos: { clip_id: "K1" } }, EXITO], ["fallido", { error: "mal" }, 0]] as const) {
    it(`Vídeos: «Vídeo completo» ${estado} → ${esperado} tonos`, async () => {
      await pintar(async () => (await import("@/componentes/BVideos")).BVideos, {
        "GET /api/brutos": () => ({ brutos: [BRUTO] }),
        "POST /api/brutos/B2/recortar": () => ({ trabajo_id: "T2" }),
        "GET /api/trabajos/T2": () => trabajo("T2", estado, resultado),
      });
      await pulsar(ES("b.vid.completo"));
      await esperar(() => lecturas.includes("GET /api/trabajos/T2"), "el trabajo");
      await act(async () => void (await new Promise((r) => setTimeout(r, 100))));
      expect(tonos).toBe(esperado);
    });
  }
});

describe("una publicación", () => {
  const VISTA = { token_confirmacion: "tok", que_pasara: "Se publicará un Reel.", coste_creditos: 0, avisos: [], caduca_en: "2099-01-01T00:00:00Z" };
  const fila = (o: object) => ({ id: "P1", estado: "pendiente", tipo: "normal", version_id: "V1", cuenta_social_id: "A1", publicada_en: null, creado_en: "2026-12-28T10:00:00Z", error: null, reintentable: false, ...o });
  let guardada: ReturnType<typeof fila>;

  /** Publica de verdad en la pantalla (vista previa y confirmar) y deja los temporizadores en manos de la prueba. */
  async function publicar(estado: "pendiente" | "publicada", extra: object = {}) {
    guardada = fila({ estado, ...extra });
    url.query = "clip=C1&version=V1&cuenta=A1&tipo=normal";
    await pintar(async () => (await import("@/componentes/CPublicar")).CPublicar, {
      "GET /api/cuentas": () => ({ cuentas: [{ id: "A1", usuario: "uno", estado: "activa", zernio_cuenta_id: "z1" }] }),
      "GET /api/publicaciones": () => ({ publicaciones: [guardada], ultimos_tipos: {} }),
      "GET /api/clips": () => ({ clips: [{ id: "C1", inicio_s: 0, fin_s: 10, puntuacion: 0.9 }] }),
      "GET /api/clips/C1/versiones": () => ({ versiones: [{ id: "V1", formato: "base", limpio: true }] }),
      "POST /api/publicaciones/vista-previa": () => VISTA,
      "POST /api/publicaciones": () => ({ publicacion: { id: "P1", estado, zernio_post_id: "z", url: null } }),
    });
    await pulsar(ES("c.pub_publicar_ahora"));
    await esperar(() => boton(ES("c.pub_confirmar")), "la vista previa");
    vi.useFakeTimers();
    await act(async () => boton(ES("c.pub_confirmar"))!.click());
    await avanzar(0);
    lecturas = [];
  }
  const avanzar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const releidas = () => lecturas.filter((l) => l === "GET /api/publicaciones").length;

  it("confirmada al momento: suena una vez y no se relee", async () => {
    await publicar("publicada");
    await avanzar(300_000);
    expect(tonos).toBe(EXITO);
    expect(releidas()).toBe(0);
  });

  it("pendiente: no suena al enviarla; suena una vez cuando pasa a publicada, y el resultado lo dice", async () => {
    await publicar("pendiente");
    await avanzar(5_000);
    expect([tonos, releidas()]).toEqual([0, 1]);
    guardada = fila({ estado: "publicada", publicada_en: "2026-12-28T10:00:20Z" });
    await avanzar(15_000);
    expect(tonos).toBe(EXITO);
    expect(caja.textContent).toContain(ES("c.pub_ok_publicada"));
    await avanzar(300_000);
    expect(tonos).toBe(EXITO);
  });

  it("si acaba fallida no suena y deja de releer", async () => {
    await publicar("pendiente");
    guardada = fila({ estado: "fallida", error: "Zernio no pudo publicar" });
    await avanzar(5_000);
    const tarjeta = [...caja.querySelectorAll("[role=status]")].find((e) => e.textContent?.includes(ES("c.pub_resultado")))!;
    expect(tarjeta.querySelector(".chip.mal")?.textContent).toBe(ES("c.pub_estado_fallida"));
    expect(tarjeta.textContent).toContain("Zernio no pudo publicar");
    expect(tarjeta.textContent).not.toContain(ES("c.pub_ok_pendiente"));
    const n = releidas();
    await avanzar(300_000);
    expect([tonos, releidas()]).toEqual([0, n]);
  });

  it("una programada no suena ni se sigue releyendo", async () => {
    await publicar("pendiente", { publicada_en: "2099-01-01T00:00:00Z" });
    await avanzar(300_000);
    expect([tonos, releidas()]).toEqual([0, 1]);
  });

  it("siempre pendiente: cinco lecturas (5, 15, 30, 60 y 120 s) y para", async () => {
    await publicar("pendiente");
    await avanzar(600_000);
    expect([tonos, releidas()]).toEqual([0, 5]);
  });

  for (const [estado, esperado] of [["publicada", EXITO], ["fallida", 0], ["en_zernio", 0]] as const) {
    it(`Fijados: ${estado} → ${esperado} tonos, aunque salgan dos a la vez`, async () => {
      const fij = (n: number, e: string) => ({ id: `F${n}`, trabajo_id: "T", n, frase: `Frase ${n}`, url: "/x", estado: e, cuenta_social_id: null, zernio_post_id: null, publicada_en: null, error: null, creado_en: "2026-12-15T10:00:00Z" });
      await pintar(async () => (await import("@/componentes/FijPantalla")).FijPantalla, {
        "GET /api/fijados": () => ({ fijados: [fij(1, "generado"), fij(2, "generado")] }),
        "GET /api/cuentas": () => ({ cuentas: [{ id: "A1", usuario: "uno", estado: "activa" }] }),
        "GET /api/brutos": () => ({ brutos: [] }),
        "POST /api/fijados/publicar/vista-previa": () => VISTA,
        "POST /api/fijados/publicar": () => ({ fijados: [fij(1, estado), fij(2, estado)] }),
      });
      await pulsar(ES("v2.f8.publicar"));
      await act(async () => caja.querySelector<HTMLButtonElement>("[role=alertdialog] .btn-primario")!.click());
      await esperar(() => lecturas.includes("POST /api/fijados/publicar"), "el envío");
      await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
      expect(tonos).toBe(esperado);
    });
  }
});
