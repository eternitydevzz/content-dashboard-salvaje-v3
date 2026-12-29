// POST /api/sistema/actualizar: todavía no disponible desde la app (FR-005 fuera de la v1). En la v1 se actualiza con
// doble clic en «Actualizar Salvaje Central.command» (spec.md, historia 8) o, en Windows, en el .cmd (F7-20): conserva los datos y las claves.
import { fallo, conSesion } from "@/lib/api";
import { esWindows } from "@/integraciones/comun/plataforma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("sistema.actualizar", async () => {
  const [carpeta, archivo] = esWindows() ? ["windows", "Actualizar Salvaje Central.cmd"] : ["mac", "Actualizar Salvaje Central.command"];
  return fallo(
    "no_disponible",
    `Actualizar desde la app todavía no está disponible. Cierra la app y, en la carpeta ${carpeta} de la app, haz doble clic en «${archivo}» (si te han enviado un archivo .bundle, déjalo antes en esa carpeta): conserva tus datos y tus claves.`,
    501,
    {},
    {
      mensaje_en:
        `Updating from the app is not available yet. Close the app and, in the app's ${carpeta} folder, double-click «${archivo}» (if you were sent a .bundle file, put it in that folder first): it keeps your data and your keys.`,
    },
  );
});
