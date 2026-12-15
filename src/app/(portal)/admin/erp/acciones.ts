"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { configuracionDrive } from "@/lib/drive";
import { ARCHIVO_STOCK, CLAVE_ARCHIVO_STOCK, CLAVE_CARPETA_ERP, CLAVE_CARPETA_STOCK, idCarpeta, importarFacturas, importarStockErp } from "@/lib/erp/importar";
import { crearClienteServidor } from "@/lib/supabase/server";

const RUTA = "/admin/erp";

function volver(tipo: "ok" | "error", texto: string): never {
  redirect(`${RUTA}?${new URLSearchParams({ [tipo]: texto })}`);
}

async function exigirGestor() {
  const ctx = await obtenerContexto();
  if (!ctx || !["admin", "gestor"].includes(ctx.usuario.rol)) volver("error", "Solo administración o comercial pueden importar del ERP.");
  return crearClienteServidor();
}

/** Guarda la carpeta DADES del Drive (enlace o id). */
export async function guardarCarpeta(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se guardan cambios.");
  const supabase = await exigirGestor();
  const id = idCarpeta(String(form.get("carpeta") ?? ""));
  if (!id) volver("error", "Pega el enlace de la carpeta DADES del Drive (https://drive.google.com/drive/folders/…).");
  const { error } = await supabase
    .from("configuracion")
    .upsert({ clave: CLAVE_CARPETA_ERP, valor: id, actualizado_en: new Date().toISOString() });
  if (error) volver("error", `No se pudo guardar: ${error.message}`);
  volver("ok", "Carpeta del ERP guardada. Ahora pulsa «Importar facturas».");
}

/** Copia las facturas del ERP al portal. */
export async function importarErp() {
  if (modoDemo) volver("error", "En modo demo no se importa nada.");
  const supabase = await exigirGestor();
  const cfg = configuracionDrive();
  if (!cfg.ok) volver("error", `Falta configurar en Vercel: ${cfg.falta.join(", ")}.`);
  const { data } = await supabase.from("configuracion").select("valor").eq("clave", CLAVE_CARPETA_ERP).maybeSingle();
  if (!data?.valor) volver("error", "Primero guarda la carpeta del ERP.");

  let texto: string;
  try {
    const r = await importarFacturas(supabase, data.valor);
    texto = `Importadas ${r.facturas} facturas (${r.lineas} líneas) de ${r.clientes} clientes.`;
    texto += r.descripciones == null ? " Las descripciones de producto no se guardaron (¿falta ejecutar 0012_productos_erp.sql?)." : ` Descripciones de producto: ${r.descripciones}.`;
  } catch (e) {
    console.error("[erp] importar", e);
    volver("error", `No se pudo importar: ${e instanceof Error ? e.message : String(e)}`);
  }
  revalidatePath("/facturas");
  revalidatePath("/marketing");
  volver("ok", texto);
}

/** Guarda la carpeta (vacío: la del ERP) y el nombre del archivo de stock (vacío: TstockJoan.dbf). */
export async function guardarCarpetaStock(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se guardan cambios.");
  const supabase = await exigirGestor();
  const texto = String(form.get("carpeta") ?? "").trim();
  const nombre = String(form.get("archivo") ?? "").trim();
  if (nombre && !/^[\w .-]+\.dbf$/i.test(nombre)) volver("error", "El archivo tiene que ser un .dbf (por ejemplo TstockOlevi.dbf).");
  const id = texto ? idCarpeta(texto) : null;
  if (texto && !id) volver("error", "Pega el enlace de la carpeta del Drive donde está el archivo de stock.");
  const ahora = new Date().toISOString();
  for (const [clave, valor] of [[CLAVE_CARPETA_STOCK, id], [CLAVE_ARCHIVO_STOCK, nombre && nombre.toLowerCase() !== ARCHIVO_STOCK.toLowerCase() ? nombre : null]] as const) {
    const { error } = valor
      ? await supabase.from("configuracion").upsert({ clave, valor, actualizado_en: ahora })
      : await supabase.from("configuracion").delete().eq("clave", clave);
    if (error) volver("error", `No se pudo guardar: ${error.message}`);
  }
  volver("ok", "Guardado. Ahora pulsa «Importar stock».");
}

/** Copia el stock del ERP (TstockJoan.dbf) al portal. Solo lo ve el equipo interno. */
export async function importarStock() {
  if (modoDemo) volver("error", "En modo demo no se importa nada.");
  const supabase = await exigirGestor();
  const cfg = configuracionDrive();
  if (!cfg.ok) volver("error", `Falta configurar en Vercel: ${cfg.falta.join(", ")}.`);
  const { data } = await supabase.from("configuracion").select("clave, valor").in("clave", [CLAVE_CARPETA_ERP, CLAVE_CARPETA_STOCK, CLAVE_ARCHIVO_STOCK]);
  const erp = data?.find((d) => d.clave === CLAVE_CARPETA_ERP)?.valor;
  const stock = data?.find((d) => d.clave === CLAVE_CARPETA_STOCK)?.valor ?? null;
  const archivo = data?.find((d) => d.clave === CLAVE_ARCHIVO_STOCK)?.valor ?? ARCHIVO_STOCK;
  if (!erp) volver("error", "Primero guarda la carpeta del ERP.");

  let texto: string;
  try {
    const r = await importarStockErp(supabase, erp, stock, archivo);
    texto = `Stock importado de ${r.archivo}: ${r.productos} productos (${r.unidades.toLocaleString("es-ES")} unidades).`;
    if (r.sinEan) texto += ` ${r.sinEan} artículos con stock no tienen EAN y no se pueden mostrar.`;
    texto += r.descripciones == null ? " Las descripciones de producto no se guardaron (¿falta ejecutar 0012_productos_erp.sql?)." : ` Descripciones de producto: ${r.descripciones}.`;
  } catch (e) {
    console.error("[erp] stock", e);
    volver("error", `No se pudo importar el stock: ${e instanceof Error ? e.message : String(e)}`);
  }
  revalidatePath("/pedidos");
  volver("ok", texto);
}
