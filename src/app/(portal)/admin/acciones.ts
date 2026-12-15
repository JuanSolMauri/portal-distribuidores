"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { rutaMiniatura } from "@/lib/miniaturas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno, type Rol } from "@/lib/types";

/** Vuelve a la página con un mensaje de resultado. */
function volver(ruta: string, tipo: "ok" | "error", texto: string): never {
  redirect(`${ruta}?${new URLSearchParams({ [tipo]: texto })}`);
}

async function exigirInterno(ruta: string) {
  if (modoDemo) volver(ruta, "error", "En modo demo no se pueden guardar cambios.");
  const ctx = await obtenerContexto();
  if (!ctx || !esInterno(ctx.usuario.rol)) redirect("/inicio");
  return crearClienteServidor();
}

const texto = (form: FormData, campo: string) => String(form.get(campo) ?? "").trim();

// ---------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------

export async function borrarMaterial(form: FormData) {
  const ruta = "/admin/archivos";
  const supabase = await exigirInterno(ruta);
  const id = texto(form, "id");
  const { data: m } = await supabase.from("materiales").select("id, ruta_archivo, titulo").eq("id", id).maybeSingle();
  if (!m) volver(ruta, "error", "Ese archivo ya no existe.");

  const { error: errorArchivo } = await supabase.storage.from("marketing").remove([m.ruta_archivo, rutaMiniatura(m.ruta_archivo)]);
  if (errorArchivo) volver(ruta, "error", `No se pudo borrar el archivo: ${errorArchivo.message}`);
  const { error } = await supabase.from("materiales").delete().eq("id", id);
  if (error) volver(ruta, "error", `No se pudo borrar: ${error.message}`);

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Borrado: ${m.titulo}`);
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

/** Deja al cliente exactamente con estas marcas. Las que ya tenía conservan su lista de precios. */
async function guardarMarcas(supabase: Awaited<ReturnType<typeof crearClienteServidor>>, distribuidorId: string, marcaIds: string[]) {
  const { data: actuales, error: e0 } = await supabase.from("distribuidor_marca").select("marca_id").eq("distribuidor_id", distribuidorId);
  if (e0) return e0.message;
  const tenia = new Set((actuales ?? []).map((x) => x.marca_id as string));
  const quitar = [...tenia].filter((m) => !marcaIds.includes(m));
  const anadir = marcaIds.filter((m) => !tenia.has(m));
  if (quitar.length) {
    const { error } = await supabase.from("distribuidor_marca").delete().eq("distribuidor_id", distribuidorId).in("marca_id", quitar);
    if (error) return error.message;
  }
  if (anadir.length) {
    const { error } = await supabase
      .from("distribuidor_marca")
      .insert(anadir.map((marca_id) => ({ distribuidor_id: distribuidorId, marca_id })));
    if (error) return error.message;
  }
  return null;
}

/** Número de cliente del ERP: vacío o un número entero positivo. */
function codigoCliente(form: FormData): number | null | "error" {
  const v = texto(form, "codigo");
  if (!v) return null;
  return /^\d{1,9}$/.test(v) ? Number(v) : "error";
}

/** Mensaje claro si el número de cliente ya lo tiene otro cliente. */
const errorCodigo = (m: string) =>
  /distribuidores_codigo_cliente|duplicate key/.test(m) ? "Ese número de cliente ya lo tiene otro cliente." : m;

export async function crearCliente(form: FormData) {
  const ruta = "/admin/clientes";
  const supabase = await exigirInterno(ruta);
  const nombre = texto(form, "nombre");
  const pais = texto(form, "pais");
  if (!nombre || !pais) volver(ruta, "error", "Escribe el nombre y el país del cliente.");
  const codigo = codigoCliente(form);
  if (codigo === "error") volver(ruta, "error", "El número de cliente solo puede tener cifras (p. ej. 10017).");
  const nombre_comercial = texto(form, "comercial") || null;

  const { data, error } = await supabase
    .from("distribuidores")
    .insert({ nombre, pais, codigo_cliente: codigo, nombre_comercial })
    .select("id")
    .single();
  if (error || !data) volver(ruta, "error", `No se pudo crear el cliente: ${errorCodigo(error?.message ?? "")}`);

  const fallo = await guardarMarcas(supabase, data.id, form.getAll("marcas").map(String));
  if (fallo) volver(ruta, "error", `Cliente creado, pero no se guardaron sus marcas: ${fallo}`);

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Cliente creado: ${nombre}`);
}

export async function actualizarCliente(form: FormData) {
  const ruta = "/admin/clientes";
  const supabase = await exigirInterno(ruta);
  const id = texto(form, "id");
  const nombre = texto(form, "nombre");
  const pais = texto(form, "pais");
  if (!nombre || !pais) volver(ruta, "error", "El cliente necesita nombre y país.");
  const codigo = codigoCliente(form);
  if (codigo === "error") volver(ruta, "error", "El número de cliente solo puede tener cifras (p. ej. 10017).");

  const { error } = await supabase
    .from("distribuidores")
    .update({ nombre, pais, codigo_cliente: codigo, nombre_comercial: texto(form, "comercial") || null, activo: form.get("activo") === "on" })
    .eq("id", id);
  if (error) volver(ruta, "error", `No se pudo guardar: ${errorCodigo(error.message)}`);

  const fallo = await guardarMarcas(supabase, id, form.getAll("marcas").map(String));
  if (fallo) volver(ruta, "error", `No se guardaron las marcas: ${fallo}`);

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Guardado: ${nombre}`);
}

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------

const ROLES: Rol[] = ["admin", "gestor", "marketing", "dist_admin", "dist_usuario"];

export async function darAcceso(form: FormData) {
  const ruta = "/admin/clientes";
  const supabase = await exigirInterno(ruta);
  const email = texto(form, "email");
  const nombre = texto(form, "nombre");
  const rol = texto(form, "rol") as Rol;
  const distribuidor = texto(form, "distribuidor") || null;
  if (!email || !nombre) volver(ruta, "error", "Escribe el email y el nombre de la persona.");
  if (!ROLES.includes(rol)) volver(ruta, "error", "Elige un tipo de usuario.");
  if (!esInterno(rol) && !distribuidor) volver(ruta, "error", "Elige a qué cliente pertenece.");

  const { error } = await supabase.rpc("dar_acceso", {
    p_email: email,
    p_nombre: nombre,
    p_rol: rol,
    p_distribuidor: esInterno(rol) ? null : distribuidor,
  });
  if (error) volver(ruta, "error", error.message);

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Acceso dado a ${email}`);
}

/** Borra un cliente, sus marcas y sus archivos privados. No deja si aún tiene personas con acceso. */
export async function borrarCliente(form: FormData) {
  const ruta = "/admin/clientes";
  const supabase = await exigirInterno(ruta);
  const id = texto(form, "id");
  const { data: cliente } = await supabase.from("distribuidores").select("id, nombre").eq("id", id).maybeSingle();
  if (!cliente) volver(ruta, "error", "Ese cliente ya no existe.");

  const { count } = await supabase.from("perfiles").select("id", { count: "exact", head: true }).eq("distribuidor_id", id);
  if (count) volver(ruta, "error", `${cliente.nombre} todavía tiene ${count} persona(s) con acceso. Quítales el acceso primero.`);
  const { count: pedidos } = await supabase.from("pedidos").select("id", { count: "exact", head: true }).eq("distribuidor_id", id);
  if (pedidos) volver(ruta, "error", `${cliente.nombre} tiene ${pedidos} pedido(s) guardados. Desmarca «Activo» en lugar de borrarlo.`);

  const { data: archivos } = await supabase.from("materiales").select("ruta_archivo").eq("distribuidor_id", id);
  if (archivos?.length) {
    const { error } = await supabase.storage.from("marketing").remove(archivos.map((a) => a.ruta_archivo));
    if (error) volver(ruta, "error", `No se pudieron borrar sus archivos: ${error.message}`);
  }
  const { error } = await supabase.from("distribuidores").delete().eq("id", id);
  if (error) volver(ruta, "error", `No se pudo borrar el cliente: ${error.message}`);

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Cliente borrado: ${cliente.nombre}`);
}

/** Quita el acceso al portal (borra su perfil). El usuario de Supabase sigue existiendo, pero no ve nada. */
export async function quitarAcceso(form: FormData) {
  const ruta = "/admin/clientes";
  const supabase = await exigirInterno(ruta);
  const id = texto(form, "id");
  const ctx = await obtenerContexto();
  if (ctx?.usuario.id === id) volver(ruta, "error", "No puedes quitarte el acceso a ti mismo.");

  const { data, error } = await supabase.from("perfiles").delete().eq("id", id).select("nombre");
  if (error) volver(ruta, "error", `No se pudo quitar el acceso: ${error.message}`);
  if (!data?.length) volver(ruta, "error", "No se pudo quitar el acceso: solo un administrador puede hacerlo.");

  revalidatePath("/", "layout");
  volver(ruta, "ok", `Acceso quitado a ${data[0].nombre}`);
}
