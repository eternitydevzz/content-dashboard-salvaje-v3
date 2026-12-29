// Motor de la cara de Maestro. Diseño del 23 dic (Cristian: «me parece mucho más premium», su archivo
// optin-webinar-ai-room-antes.html; colores: «azul clarito de la marca»): un aro fino con cuatro cintas de ondas que
// respiran dentro, la línea central, el eje punteado y motas alrededor. Se pinta una vez por fotograma en un lienzo
// propio y se copia a cada esfera que haya en pantalla. Al acelerar() (Maestro piensa o habla) las ondas crecen, van más
// rápidas y el color se hace más intenso. Sin canvas 2D, registrar() devuelve null y quedan las manchas de CSS.
const LADO = 360;
type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// Aro y motas: en reposo, tono claro de la marca; activo, el fuerte
const REPOSO = ["#b39c7f", "#d5b992", "#eedfc5", "#FFFFFF", "#eedfc5", "#d5b992", "#d0b590"].map(hex);
const ACTIVO = ["#80756a", "#a9957a", "#d0b590", "#faf3e7", "#d0b590", "#a9957a", "#80756a"].map(hex);
// Cintas: [ondas, velocidad, fase, altura, color activo, color en reposo]
const CINTAS: [number, number, number, number, RGB, RGB][] = [
  [1.6, 0.9, 0, 0.74, hex("#d0b590"), hex("#b39c7f")],
  [2.3, 1.25, 2.1, 0.66, hex("#80756a"), hex("#d0b590")],
  [1.1, 0.7, 4.2, 0.78, hex("#a79278"), hex("#a9957a")],
  [2.9, 1.6, 1.3, 0.52, hex("#faf3e7"), hex("#d9bd95")],
];
const LINEAS = 14;
const MOTAS = Array.from({ length: 16 }, (_, i) => ({ a: i * 2.39996, r: 0.6 + (((i * 37) % 17) / 17) * 0.55, s: 0.05 + ((i * 13) % 7) / 70, z: ((i * 53) % 11) / 11 }));

let lienzo: HTMLCanvasElement | null | undefined;   // undefined: sin intentar; null: sin canvas 2D
let x: CanvasRenderingContext2D | null = null;
const destinos = new Set<HTMLCanvasElement>();
let cuadro = 0, tiempo = Math.random() * 40, velocidad = 1, objetivo = 1, antes = 0, nivel = 0.86, vuelta: ReturnType<typeof setTimeout> | undefined;

function paleta(tabla: RGB[], u: number): RGB {
  const v = Math.max(0, Math.min(0.9999, u)) * (tabla.length - 1), k = Math.floor(v), f = v - k, A = tabla[k], B = tabla[k + 1];
  return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
}
const rgba = (A: RGB, B: RGB, g: number, a: number) => `rgba(${Math.round(A[0] + (B[0] - A[0]) * g)},${Math.round(A[1] + (B[1] - A[1]) * g)},${Math.round(A[2] + (B[2] - A[2]) * g)},${a})`;

function pinta(t: number, g: number, L: number) {
  if (!x) return;
  const W = LADO, cx = W / 2, cy = W / 2, R = W * 0.4, d = R / 200, span = W * 0.485, X0 = cx - span;
  const col = (u: number, a: number) => rgba(paleta(REPOSO, u), paleta(ACTIVO, u), g, a);
  x.clearRect(0, 0, W, W);
  x.globalCompositeOperation = "lighter";
  // resplandor de fondo
  const brillo = x.createRadialGradient(cx, cy, 0, cx, cy, R * 1.1);
  brillo.addColorStop(0, col(0.5, 0.16 + 0.1 * g)); brillo.addColorStop(0.6, col(0.45, 0.06 + 0.06 * g)); brillo.addColorStop(1, col(0.5, 0));
  x.fillStyle = brillo; x.fillRect(0, 0, W, W);
  // el aro
  let aro: CanvasGradient;
  if (x.createConicGradient) {
    aro = x.createConicGradient(-Math.PI / 2, cx, cy);
    aro.addColorStop(0, col(0.5, 0.12)); aro.addColorStop(0.22, col(0.88, 0.95)); aro.addColorStop(0.5, col(0.6, 0.22)); aro.addColorStop(0.78, col(0.08, 0.95)); aro.addColorStop(1, col(0.5, 0.12));
  } else {
    aro = x.createLinearGradient(cx - R, 0, cx + R, 0);
    aro.addColorStop(0, col(0.08, 0.9)); aro.addColorStop(0.5, col(0.5, 0.2)); aro.addColorStop(1, col(0.88, 0.9));
  }
  x.lineWidth = 2.4 * d; x.strokeStyle = aro; x.shadowColor = col(0.5, 0.8); x.shadowBlur = 10 * d;
  x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke(); x.shadowBlur = 0;
  // eje punteado y sus cuatro puntos
  x.setLineDash([2 * d, 6 * d]); x.lineWidth = 1.2 * d; x.strokeStyle = col(0.5, 0.3);
  x.beginPath(); x.moveTo(cx, cy - R - 14 * d); x.lineTo(cx, cy + R + 14 * d); x.stroke(); x.setLineDash([]);
  for (const [y, r, a] of [[cy - R, 4.2, 0.95], [cy + R, 4.2, 0.95], [cy - R + 30 * d, 3, 0.7], [cy + R - 30 * d, 3, 0.7]]) {
    x.fillStyle = col(0.6, a); x.shadowColor = col(0.6, 1); x.shadowBlur = 8 * d;
    x.beginPath(); x.arc(cx, y, r * d, 0, Math.PI * 2); x.fill();
  }
  x.shadowBlur = 0;
  // las cuatro cintas: cada una, 14 líneas que se van apagando
  const env = (u: number) => Math.pow(Math.sin(Math.PI * u), 2) * (0.7 + 0.3 * Math.exp(-Math.pow((u - 0.5) / 0.22, 2)));
  const N = Math.round((span * 2) / (4 * d)), ritmo = 1 + 1.7 * g;
  CINTAS.forEach(([k, s2, fase, A, activo, reposo], ri) => {
    const pulso = 0.62 + 0.38 * Math.sin(t * (1.1 + ri * 0.37) * ritmo + ri * 1.9);
    const arriba: number[][] = [], abajo: number[][] = [];
    for (let j = 0; j < LINEAS; j++) {
      const alto = A * R * L * pulso * (1 - j / (LINEAS * 1.9)), desfase = j * 0.045, up: number[] = [], dn: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, v = Math.abs(Math.sin(k * Math.PI * u * 2 + t * s2 * ritmo + fase + desfase)) * env(u) * alto;
        up.push(cy - v); dn.push(cy + v * 0.85);
      }
      arriba.push(up); abajo.push(dn);
    }
    const px = (i: number) => X0 + (i / N) * 2 * span;
    x!.beginPath();
    arriba[0].forEach((y, i) => (i ? x!.lineTo(px(i), y) : x!.moveTo(px(i), y)));
    for (let i = N; i >= 0; i--) x!.lineTo(px(i), abajo[0][i]);
    x!.closePath(); x!.fillStyle = rgba(reposo, activo, g, 0.09 + 0.04 * g); x!.fill();
    for (const grupo of [arriba, abajo]) grupo.forEach((ys, j) => {
      x!.beginPath();
      ys.forEach((y, i) => (i ? x!.lineTo(px(i), y) : x!.moveTo(px(i), y)));
      x!.strokeStyle = rgba(reposo, activo, g, +((0.19 + 0.04 * g) * (1 - j / (LINEAS * 1.2)) + 0.035).toFixed(3));
      x!.lineWidth = (1.1 + 0.5 * g) * d;
      if (j === 0) { x!.shadowColor = rgba(reposo, activo, g, 1); x!.shadowBlur = (8 + 12 * g) * d; } else x!.shadowBlur = 0;
      x!.stroke();
    });
    x!.shadowBlur = 0;
  });
  // línea central y núcleo
  x.beginPath(); x.moveTo(X0, cy); x.lineTo(X0 + 2 * span, cy);
  x.strokeStyle = `rgba(${Math.round(200 + 55 * g)},${Math.round(232 + 23 * g)},255,${0.6 + 0.3 * g})`; x.lineWidth = 1.4 * d; x.shadowColor = col(0.5, 1); x.shadowBlur = 8 * d; x.stroke(); x.shadowBlur = 0;
  const nucleo = x.createRadialGradient(cx, cy, 0, cx, cy, R * 0.5);
  nucleo.addColorStop(0, col(0.5, 0.2 + 0.12 * g)); nucleo.addColorStop(1, col(0.5, 0));
  x.fillStyle = nucleo; x.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  // motas que giran despacio
  MOTAS.forEach((m, i) => {
    const a = m.a + t * m.s, rr = R * m.r;
    x!.fillStyle = col(m.z, 0.35 + 0.6 * Math.abs(Math.sin(t * 1.3 + i)));
    x!.beginPath(); x!.arc(cx + Math.cos(a) * rr * 1.05, cy + Math.sin(a) * rr * 0.62, (1.6 + m.z * 2) * d, 0, Math.PI * 2); x!.fill();
  });
  x.globalCompositeOperation = "source-over";
}

function copiar() {
  if (!lienzo) return;
  const g = Math.max(0, Math.min(1, (velocidad - 1) / 2.4));   // 0 en reposo, 1 pensando o hablando
  const meta = g > 0.05 ? 0.95 + 0.25 * Math.abs(Math.sin(tiempo * 3.1) * Math.sin(tiempo * 1.3)) : 0.86;
  nivel += (meta - nivel) * (g > 0.05 ? 0.12 : 0.04);
  pinta(tiempo, g, nivel);
  for (const c of destinos) {
    if (!c.isConnected || c.offsetParent === null) continue;
    const y = c.getContext("2d");
    if (y) { y.clearRect(0, 0, LADO, LADO); y.drawImage(lienzo, 0, 0); }
  }
}

function bucle(ahora: number) {
  const dt = Math.min(0.05, (ahora - antes) / 1000 || 0);
  antes = ahora;
  velocidad += (objetivo - velocidad) * 0.07;
  tiempo += dt * (0.75 + 0.25 * velocidad);
  copiar();
  cuadro = destinos.size ? requestAnimationFrame(bucle) : 0;
}

/** Apunta un lienzo para que reciba el dibujo de Maestro. Devuelve cómo quitarlo, o null si no hay canvas 2D. */
export function registrar(destino: HTMLCanvasElement): (() => void) | null {
  if (lienzo === undefined) {
    lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = LADO;
    x = lienzo.getContext("2d");
    if (!x) lienzo = null;
  }
  if (!lienzo) return null;
  destino.width = destino.height = LADO;
  destinos.add(destino);
  // Con «reducir movimiento» se pinta una vez y se queda quieta
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) copiar();
  else if (!cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(bucle); }
  return () => { destinos.delete(destino); };
}

/** Anima a Maestro: mientras piensa (sin `ms`) o un momento (al escribir, al pasar el ratón, mientras habla). */
export function acelerar(cuanto: number, ms?: number) {
  objetivo = cuanto;
  clearTimeout(vuelta);
  if (ms) vuelta = setTimeout(() => { objetivo = 1; }, ms);
}
