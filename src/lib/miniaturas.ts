import "server-only";
import sharp from "sharp";
import type { crearClienteServidor } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Ancho de la miniatura: nítida en las tarjetas de Marketing también en pantallas retina. */
const ANCHO = 480;

export const rutaMiniatura = (rutaArchivo: string) => `miniaturas/${rutaArchivo}.webp`;

/** Imagen pequeña (WebP) a partir del archivo original. */
export async function crearMiniatura(datos: ArrayBuffer | Buffer): Promise<Buffer> {
  return sharp(Buffer.from(datos as ArrayBuffer), { failOn: "none" })
    .rotate()
    .resize({ width: ANCHO, height: ANCHO, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
}

/**
 * Guarda la miniatura en el almacenamiento y la apunta en el material.
 * Solo funciona con el equipo interno (admin/marketing) y con la migración 0011;
 * si no, no hace nada y la miniatura se sigue creando al vuelo.
 */
export async function guardarMiniatura(supabase: Supabase, materialId: string, rutaArchivo: string, miniatura: Buffer): Promise<boolean> {
  const ruta = rutaMiniatura(rutaArchivo);
  const { error } = await supabase.storage.from("marketing").upload(ruta, miniatura, { upsert: true, contentType: "image/webp" });
  if (error) return false;
  const { error: e2 } = await supabase.from("materiales").update({ miniatura: ruta }).eq("id", materialId);
  if (e2) {
    await supabase.storage.from("marketing").remove([ruta]);
    return false;
  }
  return true;
}
