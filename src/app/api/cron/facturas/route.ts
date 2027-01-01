import { timingSafeEqual } from "node:crypto";
import { importarSiHayCambios } from "@/lib/erp/importar";
import { crearClienteServicio } from "@/lib/supabase/servicio";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** La llama Vercel según vercel.json, con «Authorization: Bearer <CRON_SECRET>». */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET?.trim();
  const esperado = Buffer.from(`Bearer ${secreto}`);
  const recibido = Buffer.from(req.headers.get("authorization") ?? "");
  if (!secreto || esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) {
    return new Response("Unauthorized", { status: 401 });
  }
  // Las vistas previas usan la misma base de datos: solo importa la versión publicada.
  if (process.env.VERCEL_ENV === "preview") return Response.json({ omitido: "vista previa" });

  try {
    return Response.json(await importarSiHayCambios(crearClienteServicio()));
  } catch (e) {
    console.error("[cron] facturas", e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
