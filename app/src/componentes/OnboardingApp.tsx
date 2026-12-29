"use client";
// Onboarding de la primera vez en local (de App-Salvaje): portada, una pregunta por pantalla, barra por bloques, sonido,
// teclas (1-N y Enter), confeti y resumen. Reutiliza los pasos de Onboarding.tsx (cuenta, clave, conexiones, ubicación) y
// añade la marca (nombre, color, cliente ideal, logo) y el Instagram, guardados donde los leen Marca y Cuentas.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, AtSign, Check, Palette, Plug, Volume2, VolumeX } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import { avisarAntesDeSalir } from "@/lib/conexiones-ui";
import { confeti } from "@/lib/confeti";
import { marcaApp, nombrePuesto } from "@/lib/marca-app";
import { normalizarUsuario, usuarioValido } from "@/lib/pantallas-b";
import { llamar } from "@/lib/llamar";
import { iniciarSonidos, Sfx, sonar } from "@/lib/sfx";
import { marcarTutorialVisto, tutorialVisto } from "@/lib/tutorial";
import { EVENTO_LOGO, LogoMaestria } from "./Cabecera";
import { Cargando } from "./Estados";
import { useIdioma } from "./Idioma";
import { ClaveRecuperacion, FormCuenta, Onboarding, PasoConexiones, PasoUbicacion } from "./Onboarding";

/**
 * Qué bienvenida toca. OnboardingApp, solo en local y si aún no hay cuenta o ya hay sesión (para completar la marca). Con
 * servidor central, con una invitación o un código en la URL, o con cuenta y sin sesión (entrar), la de siempre.
 */
export function tocaOnboardingApp(s: { modo?: string; hay_cuenta?: boolean; sesion_abierta?: boolean }, url: string): boolean {
  const u = new URL(url);
  return s.modo !== "central" && !u.search && !u.hash && (!s.hay_cuenta || !!s.sesion_abierta);
}

export function Bienvenida() {
  const [vista, setVista] = useState<"cargando" | "app" | "clasica">("cargando");
  const [haySesion, setHaySesion] = useState(false);
  useEffect(() => {
    let vivo = true;
    void llamar<{ modo?: string; hay_cuenta?: boolean; sesion_abierta?: boolean }>("/api/sesion").then((r) => {
      if (!vivo) return;
      setHaySesion(!r.error && !!r.datos.sesion_abierta);
      setVista(!r.error && tocaOnboardingApp(r.datos, window.location.href) ? "app" : "clasica");
    });
    return () => {
      vivo = false;
    };
  }, []);
  if (vista === "cargando") return <Cargando />;
  if (vista === "clasica") return <Onboarding />;
  return <OnboardingApp haySesion={haySesion} alClasica={() => setVista("clasica")} />;
}

const BLOQUES: ClaveTexto[] = ["onbc.b_cuenta", "onbc.b_marca", "onbc.b_conexiones", "onbc.b_redes", "onbc.b_ubicacion"];
export const PASOS_APP = [
  { id: "cuenta", b: 0 }, { id: "clave", b: 0 },
  { id: "nombre", b: 1 }, { id: "color", b: 1 }, { id: "cliente", b: 1 }, { id: "logo", b: 1 },
  { id: "conexiones", b: 2 }, { id: "redes", b: 3 }, { id: "ubicacion", b: 4 },
] as const;
type IdPaso = (typeof PASOS_APP)[number]["id"];
const FIN = PASOS_APP.length;
const PASO_NOMBRE = PASOS_APP.findIndex((p) => p.id === "nombre");
/** Los pasos de Onboarding.tsx traen su propio botón de seguir. */
const CON_BOTON_PROPIO: readonly IdPaso[] = ["cuenta", "clave", "conexiones", "ubicacion"];

const COLORES: { v: string; t: ClaveTexto }[] = [
  { v: "#F5B544", t: "onbc.color_ambar" }, { v: "#1F7AF5", t: "onbc.color_azul" }, { v: "#E5322D", t: "onbc.color_rojo" },
  { v: "#10B981", t: "onbc.color_verde" }, { v: "#7C3AED", t: "onbc.color_morado" }, { v: "otro", t: "onbc.color_otro" },
];
// Los de motores/reelkit/kit/examples/spec.template.json, si la marca aún no tiene branding.
const BRANDING_BASE = { good: "#16A34A", bad: "#E5322D", ink: "#111111" };
type Branding = { accent: string; good: string; bad: string; ink: string };

/** «@Mi.Cuenta » o el enlace del perfil → «mi.cuenta»; null si no vale como usuario de Instagram. */
export function usuarioInstagram(texto: string): string | null {
  return usuarioValido(texto) ? normalizarUsuario(texto) : null;
}

export function OnboardingApp({ haySesion, alClasica }: { haySesion: boolean; alClasica: () => void }) {
  const { t, ponerMarca } = useIdioma();
  const [paso, setPaso] = useState(-1); // -1 portada · 0..FIN-1 preguntas · FIN listo
  const [clave, setClave] = useState<string | null>(null);
  const [guardada, setGuardada] = useState(false);
  const [nombre, setNombre] = useState("");
  const [color, setColor] = useState(COLORES[0].v);
  const [colorOtro, setColorOtro] = useState(COLORES[0].v);
  const [branding, setBranding] = useState<Branding | null>(null);
  const [cliente, setCliente] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoSubido, setLogoSubido] = useState(false);
  const [ig, setIg] = useState("");
  const [igGuardada, setIgGuardada] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [yaVisto] = useState(() => typeof window !== "undefined" && tutorialVisto(window.localStorage));
  const titulo = useRef<HTMLHeadingElement>(null);

  const actual = PASOS_APP[paso] as (typeof PASOS_APP)[number] | undefined;
  const id = actual?.id;
  const colorFinal = color === "otro" ? colorOtro : color;

  useEffect(() => {
    iniciarSonidos();
    setMudo(Sfx.enSilencio());
  }, []);
  useEffect(() => {
    titulo.current?.focus();
    if (paso === FIN) {
      confeti();
      sonar("onboarding", "fin");
    }
  }, [paso]);

  // 5B.8: cada paso de la marca enseña al momento cómo queda la app (nombre y logo arriba, color en los botones), sin guardarlo aún.
  useEffect(() => {
    if (id !== "nombre" && id !== "color" && id !== "logo") return;
    const elegido = id === "logo" && logo ? URL.createObjectURL(logo) : null;
    const m = marcaApp({ nombre, tiene_logo: logoSubido, color: id === "nombre" ? (branding?.accent ?? null) : colorFinal });
    ponerMarca(elegido ? { ...m, logo: elegido, propia: true } : m, false);
    return () => {
      if (!elegido) return;
      ponerMarca(m, false); // al salir del paso sin guardarlo, vuelve el logo guardado: el elegido ya no se puede leer
      URL.revokeObjectURL(elegido);
    };
  }, [id, nombre, colorFinal, branding, logo, logoSubido, ponerMarca]);

  // Con la sesión abierta se rellena lo que ya hubiera (si se repite o se dejó a medias).
  const cargarDatos = useCallback(async () => {
    const [m, b, c] = await Promise.all([
      llamar<{ nombre: string | null; cliente_ideal: string | null; logo_ruta: string | null }>("/api/marca"),
      llamar<{ branding: Branding | null }>("/api/marca/branding"),
      llamar<{ cuentas: { red: string; usuario: string }[] }>("/api/cuentas"),
    ]);
    if (!m.error) {
      setNombre(nombrePuesto(m.datos.nombre)); // una cuenta nueva nace llamándose «Maestria»: el campo sale vacío
      setCliente(m.datos.cliente_ideal ?? "");
      setLogoSubido(!!m.datos.logo_ruta);
    }
    if (!b.error && b.datos.branding) {
      const accent = b.datos.branding.accent.toUpperCase();
      setBranding(b.datos.branding);
      setColorOtro(accent);
      setColor(COLORES.some((x) => x.v === accent) ? accent : "otro");
    }
    if (!c.error) setIgGuardada(c.datos.cuentas.find((x) => x.red === "instagram")?.usuario ?? null);
  }, []);
  useEffect(() => {
    if (haySesion) void cargarDatos();
  }, [haySesion, cargarDatos]);

  // La clave de recuperación solo se enseña una vez: avisar antes de cerrar si no se marcó como guardada.
  const avisar = avisarAntesDeSalir(id ?? "", !!clave, guardada);
  useEffect(() => {
    if (!avisar) return;
    const alSalir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, [avisar]);

  function irA(p: number) {
    if (p !== FIN) Sfx.advance(); // al final suena solo la celebración, no las dos a la vez
    setError("");
    setPaso(p);
  }

  /** Guarda la respuesta del paso; devuelve el mensaje si algo falla, o null. */
  async function guardarPaso(): Promise<string | null> {
    const mensaje = (r: Awaited<ReturnType<typeof llamar>>) => (!r.error ? null : r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    if (id === "nombre") {
      if (!nombre.trim()) return t("onbc.nombre_falta");
      const e = mensaje(await llamar("/api/marca", { metodo: "PUT", cuerpo: { nombre: nombre.trim() } }));
      if (!e) window.dispatchEvent(new Event(EVENTO_LOGO));
      return e;
    }
    if (id === "color") {
      const nuevo = { ...BRANDING_BASE, ...branding, accent: colorFinal };
      const e = mensaje(await llamar("/api/marca/branding", { metodo: "PUT", cuerpo: { branding: nuevo } }));
      if (!e) {
        setBranding(nuevo);
        window.dispatchEvent(new Event(EVENTO_LOGO));
      }
      return e;
    }
    if (id === "cliente") return mensaje(await llamar("/api/marca", { metodo: "PUT", cuerpo: { cliente_ideal: cliente.trim() } }));
    if (id === "logo" && logo) {
      const form = new FormData();
      form.append("archivo", logo);
      const r = await fetch("/api/marca/logo", { method: "POST", body: form }).catch(() => null);
      if (!r?.ok) return (await r?.json().catch(() => null))?.error?.mensaje ?? t("onbc.logo_error");
      setLogo(null);
      setLogoSubido(true);
      window.dispatchEvent(new Event(EVENTO_LOGO));
    }
    if (id === "redes" && ig.trim() && !igGuardada) {
      const usuario = usuarioInstagram(ig);
      if (!usuario) return t("onbc.redes_mal");
      const e = mensaje(await llamar("/api/cuentas", { metodo: "POST", cuerpo: { red: "instagram", usuario } }));
      if (!e) setIgGuardada(usuario);
      return e;
    }
    return null;
  }

  async function siguiente() {
    if (paso === -1) return irA(haySesion ? PASO_NOMBRE : 0);
    if (!id || CON_BOTON_PROPIO.includes(id) || ocupado) return;
    setOcupado(true);
    const e = await guardarPaso();
    setOcupado(false);
    if (e) setError(e);
    else irA(paso + 1);
  }

  // Enter para seguir (no en un texto largo ni sobre un botón, un enlace o un selector) y 1-N para elegir color.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (e.key === "Enter" && !e.isComposing && !el.closest("textarea, button, a, select, input[type=file], input[type=color]") && (paso === -1 || (id && !CON_BOTON_PROPIO.includes(id)))) {
        e.preventDefault();
        void siguiente();
      }
      const c = id === "color" && !e.metaKey && !e.ctrlKey && !e.altKey && !el.closest("input, select") ? COLORES[Number(e.key) - 1] : undefined;
      if (c) {
        Sfx.click();
        setColor(c.v);
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const cabeza = (c: ClaveTexto) => <h1 id="cm-titulo" className="cm-title" tabIndex={-1} ref={titulo}>{t(c)}</h1>;
  const seguir = (texto: ClaveTexto, alPulsar: () => void, desactivado = false) => (
    <button type="button" className="btn btn-primario !min-h-[50px] w-full flex-1" disabled={desactivado} onClick={alPulsar}>
      {t(texto)}
      <ArrowRight aria-hidden="true" />
    </button>
  );

  function pregunta() {
    switch (id) {
      case "cuenta":
        return (
          <>
            {cabeza("onbc.cuenta_titulo")}
            <FormCuenta
              central={false}
              alOlvidar={alClasica}
              alEntrar={(creada, c) => {
                void cargarDatos();
                if (creada && c) {
                  setClave(c);
                  irA(paso + 1);
                } else irA(PASO_NOMBRE); // la cuenta ya existía: sin clave nueva
              }}
            />
          </>
        );
      case "clave":
        return (
          <>
            {cabeza("onb.clave_titulo")}
            <p className="cm-help">{t("onb.clave_texto")}</p>
            {clave && <ClaveRecuperacion clave={clave} />}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={guardada} onChange={(e) => setGuardada(e.target.checked)} />
              <span>{t("onb.clave_guardada")}</span>
            </label>
            {seguir("onbc.siguiente", () => { setClave(null); irA(paso + 1); }, !guardada)}
          </>
        );
      case "nombre":
        return (
          <>
            {cabeza("onbc.nombre_titulo")}
            <p className="cm-help">{t("onbc.nombre_ayuda")}</p>
            <input aria-labelledby="cm-titulo" value={nombre} maxLength={80} placeholder={t("onbc.nombre_ej")} onChange={(e) => setNombre(e.target.value)} />
          </>
        );
      case "color":
        return (
          <>
            {cabeza("onbc.color_titulo")}
            <p className="cm-help">{t("onbc.color_ayuda")}</p>
            <div className="cm-opts sm:grid-cols-2" role="group" aria-labelledby="cm-titulo">
              {COLORES.map((c, i) => (
                <button key={c.v} type="button" aria-pressed={color === c.v} className="cm-opt" onClick={() => { Sfx.click(); setColor(c.v); }}>
                  <span className="cm-muestra" style={{ background: c.v === "otro" ? colorOtro : c.v }} aria-hidden="true" />
                  {t(c.t)}
                  <kbd aria-hidden="true">{i + 1}</kbd>
                </button>
              ))}
            </div>
            {color === "otro" && (
              <label className="flex items-center gap-3">
                <input type="color" aria-label={t("onbc.color_otro")} className="!h-11 !w-16 !p-1" value={colorOtro} onChange={(e) => setColorOtro(e.target.value.toUpperCase())} />
                <span>{colorOtro}</span>
              </label>
            )}
          </>
        );
      case "cliente":
        return (
          <>
            {cabeza("onbc.cliente_titulo")}
            <p className="cm-help">{t("onbc.cliente_ayuda")}</p>
            <textarea aria-labelledby="cm-titulo" rows={4} value={cliente} placeholder={t("onbc.cliente_ej")} onChange={(e) => setCliente(e.target.value)} />
          </>
        );
      case "logo":
        return (
          <>
            {cabeza("onbc.logo_titulo")}
            <p className="cm-help">{t("onbc.logo_ayuda")}</p>
            <input aria-labelledby="cm-titulo" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
            {logoSubido && !logo && <p className="chip ok w-fit">{t("onbc.logo_ya")}</p>}
          </>
        );
      case "conexiones":
        return <PasoConexiones alTerminar={() => irA(paso + 1)} />;
      case "redes":
        return (
          <>
            {cabeza("onbc.redes_titulo")}
            <p className="cm-help">{t("onbc.redes_ayuda")}</p>
            {igGuardada ? (
              <p className="chip ok w-fit">{t("onbc.redes_ya", { usuario: igGuardada })}</p>
            ) : (
              <input aria-labelledby="cm-titulo" value={ig} placeholder={t("onbc.redes_ej")} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setIg(e.target.value)} />
            )}
          </>
        );
      case "ubicacion":
        return <PasoUbicacion alTerminar={() => irA(FIN)} />;
    }
  }

  return (
    <section className="cmb entrada">
      <div className="cm-card ventana an">
        {paso === -1 && (
          <div className="text-center">
            <LogoMaestria className="mx-auto mb-5 h-16 w-16 !rounded-[var(--r-caja)]" />
            {cabeza("onbc.portada_titulo")}
            <p className="cm-help mt-2">{t("onbc.portada_sub")}</p>
            <ul className="cm-bullets text-left">
              <li><Palette aria-hidden="true" />{t("onbc.portada_marca")}</li>
              <li><Plug aria-hidden="true" />{t("onbc.portada_conexiones")}</li>
              <li><AtSign aria-hidden="true" />{t("onbc.portada_redes")}</li>
            </ul>
            {/* V3 · alta única (decisión de Cristian, 29-dic): sin sesión, la portada pregunta «solo» o «equipo». */}
            {seguir(haySesion ? "onbc.empezar" : "onbc.solo", () => void siguiente())}
            {haySesion ? (
              <>
                <p className="sub mt-3">{t("onbc.empezar_pista")}</p>
                <Link href="/" className="btn btn-borde mt-3 w-full">{t("onb.ir_inicio")}</Link>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-borde mt-3 !min-h-[50px] w-full" onClick={alClasica}>{t("onbc.equipo")}</button>
                <p className="sub mt-3">{t("onbc.equipo_pista")}</p>
              </>
            )}
          </div>
        )}
        {actual && (
          <>
            <div className="cm-top">
              <div className="cm-segs" aria-hidden="true">
                {BLOQUES.map((b, i) => {
                  const suyos = PASOS_APP.map((p, j) => ({ b: p.b, j })).filter((p) => p.b === i);
                  return <div key={b} className="cm-seg"><i style={{ width: `${(suyos.filter((p) => p.j < paso).length / suyos.length) * 100}%` }} /></div>;
                })}
              </div>
              <button type="button" className="cm-icono" onClick={() => setMudo(Sfx.alternar())} aria-label={t(mudo ? "onbc.sonido" : "onbc.silenciar")}>
                {mudo ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
              </button>
            </div>
            <div className="cm-q" key={id}>
              <p className="cm-meta"><span>{t("onbc.bloque", { n: actual.b + 1 })} · <b>{t(BLOQUES[actual.b])}</b></span><span>{paso + 1} / {FIN}</span></p>
              {pregunta()}
              {error && <p role="alert" className="aviso-caja">{error}</p>}
            </div>
            {!CON_BOTON_PROPIO.includes(actual.id) && (
              <div className="cm-nav">
                {paso > PASO_NOMBRE && (
                  <button type="button" className="btn btn-borde !min-h-[50px]" disabled={ocupado} onClick={() => irA(paso - 1)}>
                    <ArrowLeft aria-hidden="true" />
                    {t("onbc.atras")}
                  </button>
                )}
                {seguir(ocupado ? "onbc.guardando" : "onbc.siguiente", () => void siguiente(), ocupado)}
              </div>
            )}
          </>
        )}
        {paso === FIN && (
          <div className="text-center">
            <div className="cm-ok" aria-hidden="true"><Check size={40} /></div>
            {cabeza("onbc.fin_titulo")}
            <dl className="cm-sum text-left">
              <div><dt>{t("onbc.fin_marca")}</dt><dd>{nombre.trim()}</dd></div>
              <div><dt>{t("onbc.fin_color")}</dt><dd><span className="cm-muestra !h-5 !w-5" style={{ background: colorFinal }} aria-hidden="true" />{colorFinal}</dd></div>
              <div><dt>{t("onbc.fin_logo")}</dt><dd>{t(logoSubido ? "onbc.fin_subido" : "onbc.fin_pendiente")}</dd></div>
              <div><dt>Instagram</dt><dd>{igGuardada ? `@${igGuardada}` : t("onbc.fin_pendiente")}</dd></div>
            </dl>
            {yaVisto ? (
              seguir("onbc.fin_boton", () => window.location.assign("/"))
            ) : (
              <>
                <p className="s mb-4">{t("d7.ajustes.fin_pregunta")}</p>
                {/* El recorrido sale solo en Inicio la primera vez (Tutorial.tsx). */}
                {seguir("d7.ajustes.fin_ensename", () => window.location.assign("/"))}
                <button type="button" className="btn btn-texto mt-2 w-full" onClick={() => { marcarTutorialVisto(window.localStorage); window.location.assign("/"); }}>{t("d7.ajustes.fin_sin")}</button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
