// F6-4 · Windows: el texto de un PDF sin PDFKit.
import { describe, it, expect } from "vitest";
import { pdfDePrueba } from "../pdf-minimo";
import { textoDePdfSinPdfkit } from "@/lib/pdf-texto";

const CMAP = "1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfchar <0001> <00F1> endbfchar 1 beginbfrange <0010> <0012> <0061> endbfrange";
const TYPE0 = "<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [<< /DW 500 /W [16 [600 600 600]] >>] /ToUnicode 6 0 R >>";
const cmap = `<< /Length ${CMAP.length} >>\nstream\n${CMAP}\nendstream`;

describe("textoDePdfSinPdfkit", () => {
  it("acentos y signos de WinAnsi, escapes y paréntesis; cada línea en la suya", () => {
    const contenido = "BT /F1 12 Tf 72 700 Td (\\277Qu\\351 \\(incluye\\)?) Tj 0 -14 Td (Todo.) Tj ET";
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido }))).toBe("¿Qué (incluye)?\nTodo.");
  });

  it("un hueco grande entre letras es un espacio; el ajuste fino, no", () => {
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido: "BT /F1 10 Tf [(Ho) 20 (la) -400 (Ana)] TJ ET" }))).toBe("Hola Ana");
  });

  it("fuente de 2 bytes con ToUnicode y objetos comprimidos (Word, Google Docs)", () => {
    const pdf = pdfDePrueba({ contenido: "BT /F1 12 Tf <0010000100110012> Tj ET", fuente: TYPE0, mas: [cmap], enFlujo: true });
    expect(textoDePdfSinPdfkit(pdf)).toBe("añbc");
  });

  it("letras con nombre propio (/Differences)", () => {
    const fuente = "<< /Type /Font /Subtype /Type1 /Encoding << /Differences [1 /ntilde /a /fi] >> >>";
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido: "BT /F1 12 Tf <020103> Tj ET", fuente }))).toBe("añfi");
  });

  it("null si está cifrado, no tiene texto, no se sabe qué letras son o está roto", () => {
    const contenido = "BT /F1 12 Tf (Hola) Tj ET";
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido, trailer: "/Encrypt 9 0 R" }))).toBeNull();
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido, trailer: "/Encrypt 9 0 R", enFlujo: true }))).toBeNull();
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido: "0 0 100 100 re f" }))).toBeNull();
    expect(textoDePdfSinPdfkit(pdfDePrueba({ contenido, fuente: TYPE0.replace("/ToUnicode 6 0 R", "") }))).toBeNull();
    expect(textoDePdfSinPdfkit(Buffer.from("%PDF-1.4 hola"))).toBeNull();
  });
});
