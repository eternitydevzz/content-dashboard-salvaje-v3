// Ayuda de pruebas: un PDF de una página armado a mano (F6-4), sin programas externos.
import zlib from "node:zlib";

const WINANSI = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";

/** `fuente` es el objeto 5; `mas`, objetos sueltos desde el 6; `enFlujo`, los objetos 1–3 y 5 van comprimidos (PDF 1.5). */
export function pdfDePrueba({ contenido, fuente = WINANSI, mas = [], enFlujo = false, trailer = "" }: { contenido: string; fuente?: string; mas?: string[]; enFlujo?: boolean; trailer?: string }): Buffer {
  const flujo = (dic: string, datos: string) => {
    const z = zlib.deflateSync(Buffer.from(datos, "latin1"));
    return `<< ${dic} /Filter /FlateDecode /Length ${z.length} >>\nstream\n${z.toString("latin1")}\nendstream`;
  };
  const sueltos: [number, string][] = [
    [1, "<< /Type /Catalog /Pages 2 0 R >>"],
    [2, "<< /Type /Pages /Kids [3 0 R] /Count 1 /Resources << /Font << /F1 5 0 R >> >> >>"],
    [3, "<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>"],
    [5, fuente],
  ];
  const partes: [number, string][] = [[4, flujo("", contenido)], ...mas.map((x, i): [number, string] => [6 + i, x])];
  if (enFlujo) {
    let cabecera = "", cuerpo = "";
    for (const [n, x] of sueltos) { cabecera += `${n} ${cuerpo.length} `; cuerpo += `${x} `; }
    partes.push([90, flujo(`/Type /ObjStm /N ${sueltos.length} /First ${cabecera.length}`, cabecera + cuerpo)]);
    partes.push([91, flujo(`/Type /XRef /Root 1 0 R ${trailer}`, "")]);
  } else partes.push(...sueltos);
  const texto = partes.map(([n, x]) => `${n} 0 obj\n${x}\nendobj\n`).join("");
  return Buffer.from(`%PDF-1.5\n${texto}${enFlujo ? "" : `trailer\n<< /Root 1 0 R ${trailer} >>\n`}%%EOF`, "latin1");
}
