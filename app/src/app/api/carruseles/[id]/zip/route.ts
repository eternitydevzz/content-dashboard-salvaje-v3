// GET /api/carruseles/:id/zip (regla 56): ZIP con 1.jpg…N.jpg, descripcion.txt y variaciones.txt (solo cerrado;
// 409 no_cerrado). Se arma al vuelo dentro de la app (lib/zip.ts): vale en Mac y en Windows.
import fs from "node:fs";
import { conSesion } from "@/lib/api";
import { archivosZip } from "@/lib/carruseles";
import { crearZip } from "@/lib/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function nombreArchivo(titulo: string, id: string): string {
  const limpio = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `carrusel-${limpio || id.toLowerCase()}.zip`;
}

export const GET = conSesion<{ id: string }>("carrusel.ver", async (_req, ctx, { id }) => {
  const a = archivosZip(ctx.db, ctx.marca_id, id);
  const bytes = crearZip([
    ...a.jpgs.map((j) => ({ nombre: j.nombre, datos: fs.readFileSync(j.ruta) })),
    { nombre: "descripcion.txt", datos: Buffer.from(a.descripcion ? `${a.descripcion}\n` : "") },
    { nombre: "variaciones.txt", datos: Buffer.from(a.variaciones.map((v, i) => `${i + 1}. ${v}`).join("\n\n") + (a.variaciones.length ? "\n" : "")) },
  ]);
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename="${nombreArchivo(a.titulo, id)}"`,
      "cache-control": "no-store",
    },
  });
});
