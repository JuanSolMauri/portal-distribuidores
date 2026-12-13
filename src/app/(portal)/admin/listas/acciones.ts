"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { leerFilasExcel, leerListaExcel } from "@/lib/listas/excel";
import { interpretarStock } from "@/lib/listas/stock";
import type { ProductoLeido } from "@/lib/listas/interpretar";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno } from "@/lib/types";

const RUTA = "/admin/listas";
const MAX_BYTES = 50 * 1024 * 1024;

function volver(tipo: "ok" | "error", texto: string): never {
  redirect(`${RUTA}?${new URLSearchParams({ [tipo]: texto })}`);
}

async function exigirInterno() {
  const ctx = await obtenerContexto();
  if (!ctx || !esInterno(ctx.usuario.rol)) redirect("/inicio");
  return crearClienteServidor();
}

/** Descarga el Excel del portal y lo interpreta. */
type Leido =
  | { ok: true; material: { id: string; titulo: string; marca_id: string | null }; hojas: Awaited<ReturnType<typeof leerListaExcel>> }
  | { ok: false; error: string };

async function leer(materialId: string): Promise<Leido> {
  const supabase = await exigirInterno();
  const { data: m } = await supabase.from("materiales").select("id, titulo, ruta_archivo, tamano_bytes, marca_id").eq("id", materialId).maybeSingle();
  if (!m) return { error: "Ese archivo ya no está en el portal.", ok: false };
  if ((m.tamano_bytes ?? 0) > MAX_BYTES) return { error: "El archivo pesa más de 50 MB.", ok: false };
  const { data, error } = await supabase.storage.from("marketing").download(m.ruta_archivo);
  if (error || !data) return { error: `No se pudo abrir el archivo: ${error?.message ?? "sin datos"}`, ok: false };
  try {
    const hojas = await leerListaExcel(await data.arrayBuffer());
    return { ok: true, material: m, hojas };
  } catch (e) {
    console.error("[listas] leer excel", e);
    return { error: "No se pudo leer el Excel. ¿Es un archivo .xlsx?", ok: false };
  }
}

export interface VistaPrevia {
  error?: string;
  titulo?: string;
  marcaId?: string | null;
  hojas?: { hoja: string; productos: number; omitidos: number; secciones: string[]; columnas: string[]; muestra: ProductoLeido[] }[];
}

/** Vista previa: qué productos y precios se han reconocido en cada hoja. */
export async function previsualizar(materialId: string): Promise<VistaPrevia> {
  if (modoDemo) return { error: "En modo demo no hay archivos reales que leer." };
  const r = await leer(materialId);
  if (!r.ok) return { error: r.error };
  return {
    titulo: r.material.titulo,
    marcaId: r.material.marca_id,
    hojas: r.hojas.map((h) => ({
      hoja: h.hoja,
      productos: h.productos.length,
      omitidos: h.omitidos,
      secciones: h.secciones,
      columnas: h.columnas,
      muestra: h.productos.slice(0, 8),
    })),
  };
}

/** Guarda la hoja elegida como lista de precios de una marca (sustituye la del mismo nombre). */
export async function guardarLista(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se pueden guardar cambios.");
  const materialId = String(form.get("material") ?? "");
  const hoja = String(form.get("hoja") ?? "");
  const marcaId = String(form.get("marca") ?? "");
  const nombre = String(form.get("nombre") ?? "").trim().slice(0, 120);
  if (!marcaId || !nombre) volver("error", "Elige la marca y escribe un nombre para la lista.");

  const r = await leer(materialId);
  if (!r.ok) volver("error", r.error);
  const elegida = r.hojas.find((h) => h.hoja === hoja);
  if (!elegida) volver("error", "Esa hoja ya no está en el archivo.");
  if (!elegida.productos.length) volver("error", `En la hoja «${hoja}» no se ha encontrado ningún producto con precio.`);

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("guardar_lista", {
    p_marca: marcaId,
    p_nombre: nombre,
    p_archivo: r.material.titulo,
    p_hoja: hoja,
    p_productos: elegida.productos,
  });
  if (error) volver("error", `No se pudo guardar la lista: ${error.message}`);

  revalidatePath("/pedidos");
  revalidatePath(RUTA);
  volver("ok", `Lista «${nombre}» guardada con ${elegida.productos.length} productos.`);
}

export async function borrarLista(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se pueden guardar cambios.");
  const supabase = await exigirInterno();
  const id = String(form.get("id") ?? "");
  const { data, error } = await supabase.from("listas_precios").delete().eq("id", id).select("nombre");
  if (error) volver("error", `No se pudo borrar: ${error.message}`);
  if (!data?.length) volver("error", "No se pudo borrar: solo administración o comercial pueden hacerlo.");
  revalidatePath("/pedidos");
  volver("ok", `Lista borrada: ${data[0].nombre}. Los pedidos ya hechos con ella no cambian.`);
}

/** Guarda qué lista usa un cliente para cada una de sus marcas. */
export async function asignarListas(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se pueden guardar cambios.");
  const supabase = await exigirInterno();
  const distribuidorId = String(form.get("distribuidor") ?? "");
  for (const [clave, valor] of form.entries()) {
    if (!clave.startsWith("lista:")) continue;
    const marcaId = clave.slice("lista:".length);
    const { error } = await supabase
      .from("distribuidor_marca")
      .update({ lista_id: String(valor) || null })
      .eq("distribuidor_id", distribuidorId)
      .eq("marca_id", marcaId);
    if (error) volver("error", `No se pudo asignar la lista: ${error.message}`);
  }
  revalidatePath("/pedidos");
  volver("ok", "Listas asignadas.");
}

/**
 * Importa el stock de una marca desde un Excel con columnas EAN y STOCK (o EXISTENCIAS, AVAILABLE…).
 * Sustituye todo el stock anterior de esa marca. Solo lo ve el equipo interno.
 */
export async function importarStock(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se pueden guardar cambios.");
  const supabase = await exigirInterno();
  const materialId = String(form.get("material") ?? "");
  const marcaId = String(form.get("marca") ?? "");
  if (!materialId || !marcaId) volver("error", "Elige el archivo de stock y la marca.");

  const { data: m } = await supabase.from("materiales").select("titulo, ruta_archivo, tamano_bytes").eq("id", materialId).maybeSingle();
  if (!m) volver("error", "Ese archivo ya no está en el portal.");
  if ((m.tamano_bytes ?? 0) > MAX_BYTES) volver("error", "El archivo pesa más de 50 MB.");
  const { data: archivo, error: errorDescarga } = await supabase.storage.from("marketing").download(m.ruta_archivo);
  if (errorDescarga || !archivo) volver("error", `No se pudo abrir el archivo: ${errorDescarga?.message ?? "sin datos"}`);

  let stock = new Map<string, number>();
  try {
    for (const h of await leerFilasExcel(await archivo.arrayBuffer())) {
      for (const [ean, n] of interpretarStock(h.hoja, h.filas).stock) stock.set(ean, (stock.get(ean) ?? 0) + n);
    }
  } catch (e) {
    console.error("[stock] leer excel", e);
    volver("error", "No se pudo leer el Excel. ¿Es un archivo .xlsx?");
  }
  if (!stock.size) volver("error", "No se ha encontrado ninguna fila con EAN y stock. El Excel necesita una cabecera con «EAN» y «STOCK».");
  if (stock.size > 20000) stock = new Map([...stock].slice(0, 20000));

  const { error: errorBorrar } = await supabase.from("stock_productos").delete().eq("marca_id", marcaId);
  if (errorBorrar) volver("error", `No se pudo guardar el stock: ${errorBorrar.message}`);
  const filas = [...stock].map(([ean, unidades]) => ({ marca_id: marcaId, ean, unidades, archivo: m.titulo }));
  for (let i = 0; i < filas.length; i += 1000) {
    const { error } = await supabase.from("stock_productos").insert(filas.slice(i, i + 1000));
    if (error) volver("error", `No se pudo guardar el stock: ${error.message}`);
  }
  revalidatePath("/pedidos");
  volver("ok", `Stock importado: ${filas.length} productos de «${m.titulo}».`);
}
