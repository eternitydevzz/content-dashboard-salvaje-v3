// Bonus por hitos en Pagos (V2), con el doble del central, que calcula como la migración 20261231001000_bonus_hitos.sql.
// El SQL de verdad se prueba en central/pruebas/bonus-hitos.test.ts (necesita Supabase).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cookieDe, peticion, prepararApp } from "../ayuda";
import { CRISTIAN, DobleCentral, ID_JOHN, MATEO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { HITOS_POR_DEFECTO } from "@/lib/bonus";
import * as sesion from "@/app/api/sesion/route";
import * as pagos from "@/app/api/central/pagos/route";
import * as ajustes from "@/app/api/central/ajustes-globales/route";

const AJUSTES = { tarifa_por_mil: 1, umbral_pegando: 10000, meta_clips_dia: 5, meta_trials_dia: 10, ubicacion_modo: "por_cuenta", trials_cuentan_pago: true };
let doble: DobleCentral;
let cookie: string;

beforeEach(async () => {
  prepararApp();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(CRISTIAN);
  doble.usuario(MATEO);
  doble.cliente(ID_JOHN, "John");
  doble.membresia(MATEO.id, ID_JOHN, "clipper");
  doble.poner("ajuste_global", { id: "global", ...AJUSTES, hitos_bonus: HITOS_POR_DEFECTO });
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: CRISTIAN.email, contrasena: CRISTIAN.contrasena } }));
  cookie = cookieDe(r);
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

const publicar = (id: string, extra: Record<string, unknown> = {}) =>
  doble.poner("publicacion", { id, cliente_id: ID_JOHN, persona_id: MATEO.id, cuenta_social_id: "c1", tipo: "feed", estado: "publicada", por_clipper: true, publicada_en: "2026-10-05T12:00:00Z", ...extra });
const leer = (pub: string, dia: string, vistas: number) => doble.poner("metrica", { id: `${pub}-${dia}`, publicacion_id: pub, leida_en: `${dia}T12:00:00Z`, vistas });
const mes = async (m: string) => {
  const r = await pagos.GET(peticion("GET", `/api/central/pagos?mes=${m}`, { cookie }));
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};
const accion = (cuerpo: Record<string, unknown>) => pagos.POST(peticion("POST", "/api/central/pagos", { cookie, cuerpo }));

describe("bonus del mes", () => {
  it.each([[99_999, 0, 100], [100_000, 20, 120], [1_000_000, 295, 1295]])("%i vistas → $%i de bonus y $%i en total", async (vistas, bonus, total) => {
    publicar("P1");
    leer("P1", "2026-10-20", vistas);
    const d = await mes("2026-10");
    expect(d.filas).toMatchObject([{ vistas, bonus, importe: total }]);
    expect(d).toMatchObject({ total_bonus: bonus, total_importe: total });
  });

  it("dos lecturas seguidas del mismo mes no pagan dos veces el mismo hito", async () => {
    publicar("P1");
    leer("P1", "2026-10-20", 120_000);
    expect((await mes("2026-10")).filas[0].bonus).toBe(20);
    leer("P1", "2026-10-21", 130_000);
    expect((await mes("2026-10")).filas[0].bonus).toBe(20);
    expect(doble.filas("bonus_hito")).toHaveLength(1);
  });

  it("se paga en el mes en que se alcanza y no otra vez al mes siguiente, aunque las vistas bajen y vuelvan a subir", async () => {
    publicar("P1", { publicada_en: "2026-09-05T12:00:00Z" });
    leer("P1", "2026-09-20", 90_000);
    leer("P1", "2026-10-20", 110_000);
    leer("P1", "2026-10-30", 95_000);
    leer("P1", "2026-11-20", 520_000);
    expect((await mes("2026-09")).filas[0].bonus).toBe(0);
    expect((await mes("2026-10")).filas[0].bonus).toBe(20);
    expect((await mes("2026-11")).filas[0].bonus).toBe(75);
  });

  it("cada publicación cobra lo suyo: dos de 100.000 son dos bonus; una de cada 50.000, ninguno", async () => {
    for (const [p, v] of [["P1", 100_000], ["P2", 100_000], ["P3", 50_000], ["P4", 50_000]] as const) {
      publicar(p);
      leer(p, "2026-10-20", v);
    }
    expect((await mes("2026-10")).filas).toMatchObject([{ vistas: 300_000, bonus: 40, importe: 340 }]);
  });

  it("con la lista de hitos vacía no hay bonus", async () => {
    doble.tabla("ajuste_global").get("global")!.hitos_bonus = [];
    publicar("P1");
    leer("P1", "2026-10-20", 1_000_000);
    expect((await mes("2026-10")).filas).toMatchObject([{ bonus: 0, importe: 1000 }]);
  });

  it("un mes cerrado no cambia, y su hito no se vuelve a pagar en otro mes", async () => {
    publicar("P1");
    leer("P1", "2026-10-20", 100_000);
    expect((await accion({ accion: "cerrar", mes: "2026-10" })).status).toBe(200);
    // La lectura se borra y otra tardía vuelve a cruzar el hito en noviembre.
    doble.tabla("metrica").get("P1-2026-10-20")!.eliminado_en = "2026-11-02T00:00:00Z";
    leer("P1", "2026-11-05", 100_500);
    expect((await mes("2026-11")).filas[0].bonus).toBe(0);
    expect((await mes("2026-10")).filas).toMatchObject([{ bonus: 20, importe: 120, estado: "cerrado" }]);
  });

  it("lo visto como Trial antes de pasar al feed tampoco cuenta para el hito", async () => {
    doble.tabla("ajuste_global").get("global")!.trials_cuentan_pago = false;
    publicar("P1", { tipo: "trial", al_feed_en: "2026-10-10T00:00:00Z" });
    leer("P1", "2026-10-09", 60_000);
    leer("P1", "2026-10-20", 159_999);
    expect((await mes("2026-10")).filas).toMatchObject([{ vistas: 99_999, bonus: 0 }]);
    leer("P1", "2026-10-21", 160_000);
    expect((await mes("2026-10")).filas).toMatchObject([{ vistas: 100_000, bonus: 20 }]);
  });
});

describe("guardar los hitos en Ajustes globales", () => {
  const guardar = (hitos_bonus: unknown) => ajustes.PUT(peticion("PUT", "/api/central/ajustes-globales", { cookie, cuerpo: { ...AJUSTES, hitos_bonus } }));

  it("los guarda ordenados y los devuelve", async () => {
    const r = await guardar([{ vistas: 200_000, importe: 50 }, { vistas: 50_000, importe: 5 }]);
    expect(r.status).toBe(200);
    expect((await r.json()).ajustes.hitos_bonus).toEqual([{ vistas: 50_000, importe: 5 }, { vistas: 200_000, importe: 50 }]);
  });

  it.each([[[{ vistas: 100, importe: 1 }, { vistas: 100, importe: 2 }]], [[{ vistas: -5, importe: 1 }]], ["muchas"]])("mal escritos (%j): 400 con mensaje claro en los dos idiomas y no cambia nada", async (hitos) => {
    const r = await guardar(hitos);
    expect(r.status).toBe(400);
    const { error } = await r.json();
    expect(error).toMatchObject({ campo: "hitos_bonus" });
    expect(error.mensaje).toMatch(/vistas.*distintas/);
    expect(error.mensaje_en).toMatch(/views.*different/);
    expect(doble.tabla("ajuste_global").get("global")!.hitos_bonus).toEqual(HITOS_POR_DEFECTO);
  });
});
