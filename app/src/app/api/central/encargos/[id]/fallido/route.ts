// F7-48 · POST /api/central/encargos/:id/fallido: marca fallido a mano un encargo propio que se quedó colgado en curso.
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { marcarEncargoFallido } from "@/lib/central/encargos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return conSesionCentral(async (_r, s) => ok(await marcarEncargoFallido(s.db, s.access, s.persona_id, id)))(req);
}
