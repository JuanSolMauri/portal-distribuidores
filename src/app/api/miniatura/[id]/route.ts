import { NextResponse, type NextRequest } from "next/server";
import { obtenerContexto } from "@/lib/data";
import { modoDemo } from "@/lib/config";
import { decodificar, tipoVista } from "@/lib/formato";
import { crearMiniatura, guardarMiniatura } from "@/lib/miniaturas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno } from "@/lib/types";

export const runtime = "nodejs";

/** El navegador la guarda una semana; la URL lleva la fecha del archivo, así que cambia si se actualiza. */
const CACHE = "private, max-age=604800, immutable";

function imagen(datos: Buffer | ArrayBuffer) {
  return new NextResponse(new Uint8Array(datos as ArrayBuffer), { headers: { "Content-Type": "image/webp", "Cache-Control": CACHE } });
}

/** Miniatura de una foto. Los permisos son los mismos que para ver el archivo (RLS). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (modoDemo) return new NextResponse("Not found", { status: 404 });
  const ctx = await obtenerContexto();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });

  const { id: crudo } = await params;
  const id = decodificar(crudo);
  const supabase = await crearClienteServidor();
  const { data: m } = await supabase.from("materiales").select("id, ruta_archivo, mime").eq("id", id).maybeSingle();
  if (!m || tipoVista(m.mime, m.ruta_archivo) !== "imagen") return new NextResponse("Not found", { status: 404 });

  // Miniatura ya guardada (si la migración 0011 no está, la consulta falla y se crea al vuelo).
  const { data: guardada } = await supabase.from("materiales").select("miniatura").eq("id", id).maybeSingle();
  if (guardada?.miniatura) {
    const { data } = await supabase.storage.from("marketing").download(guardada.miniatura);
    if (data) return imagen(await data.arrayBuffer());
  }

  const { data: original, error } = await supabase.storage.from("marketing").download(m.ruta_archivo);
  if (error || !original) return new NextResponse("Not found", { status: 404 });
  let miniatura: Buffer;
  try {
    miniatura = await crearMiniatura(await original.arrayBuffer());
  } catch (e) {
    console.error("[miniatura] no se pudo crear", m.ruta_archivo, e);
    return new NextResponse("Not an image", { status: 415 });
  }
  if (esInterno(ctx.usuario.rol)) await guardarMiniatura(supabase, m.id, m.ruta_archivo, miniatura);
  return imagen(miniatura);
}
