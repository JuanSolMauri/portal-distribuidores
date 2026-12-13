"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { configuracionDrive } from "@/lib/drive";
import { CLAVE_CARPETA_ERP, CLAVE_CARPETA_STOCK, idCarpeta, importarFacturas, importarStockErp } from "@/lib/erp/importar";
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
  } catch (e) {
    console.error("[erp] importar", e);
    volver("error", `No se pudo importar: ${e instanceof Error ? e.message : String(e)}`);
  }
  revalidatePath("/facturas");
  volver("ok", texto);
}

/** Guarda la carpeta donde está TstockJoan.dbf (vacío: la misma que la del ERP). */
export async function guardarCarpetaStock(form: FormData) {
  if (modoDemo) volver("error", "En modo demo no se guardan cambios.");
  const supabase = await exigirGestor();
  const texto = String(form.get("carpeta") ?? "").trim();
  if (!texto) {
    const { error } = await supabase.from("configuracion").delete().eq("clave", CLAVE_CARPETA_STOCK);
    if (error) volver("error", `No se pudo guardar: ${error.message}`);
    volver("ok", "El stock se buscará en la carpeta del ERP.");
  }
  const id = idCarpeta(texto);
  if (!id) volver("error", "Pega el enlace de la carpeta del Drive donde está TstockJoan.dbf.");
  const { error } = await supabase
    .from("configuracion")
    .upsert({ clave: CLAVE_CARPETA_STOCK, valor: id, actualizado_en: new Date().toISOString() });
  if (error) volver("error", `No se pudo guardar: ${error.message}`);
  volver("ok", "Carpeta del stock guardada. Ahora pulsa «Importar stock».");
}

/** Copia el stock del ERP (TstockJoan.dbf) al portal. Solo lo ve el equipo interno. */
export async function importarStock() {
  if (modoDemo) volver("error", "En modo demo no se importa nada.");
  const supabase = await exigirGestor();
  const cfg = configuracionDrive();
  if (!cfg.ok) volver("error", `Falta configurar en Vercel: ${cfg.falta.join(", ")}.`);
  const { data } = await supabase.from("configuracion").select("clave, valor").in("clave", [CLAVE_CARPETA_ERP, CLAVE_CARPETA_STOCK]);
  const erp = data?.find((d) => d.clave === CLAVE_CARPETA_ERP)?.valor;
  const stock = data?.find((d) => d.clave === CLAVE_CARPETA_STOCK)?.valor ?? null;
  if (!erp) volver("error", "Primero guarda la carpeta del ERP.");

  let texto: string;
  try {
    const r = await importarStockErp(supabase, erp, stock);
    texto = `Stock importado de ${r.archivo}: ${r.productos} productos (${r.unidades.toLocaleString("es-ES")} unidades).`;
    if (r.sinEan) texto += ` ${r.sinEan} artículos con stock no tienen EAN y no se pueden mostrar.`;
  } catch (e) {
    console.error("[erp] stock", e);
    volver("error", `No se pudo importar el stock: ${e instanceof Error ? e.message : String(e)}`);
  }
  revalidatePath("/pedidos");
  volver("ok", texto);
}
