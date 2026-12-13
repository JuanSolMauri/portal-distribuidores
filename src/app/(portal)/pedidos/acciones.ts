"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { ESTADOS, type EstadoPedido } from "@/lib/data/pedidos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno } from "@/lib/types";

export interface DatosPedido {
  /** Solo para el equipo interno: el distribuidor para el que se pide. */
  distribuidorId: string | null;
  marcaId: string;
  lineas: { producto: string; unidades: number }[];
  observaciones: string;
}

/** Envía el pedido. Los precios los pone la base de datos con la lista del distribuidor. */
export async function enviarPedido(datos: DatosPedido): Promise<{ error: string }> {
  if (modoDemo) return { error: "Demo mode does not save orders. With Supabase connected, the order would be sent." };
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");

  const lineas = (datos.lineas ?? [])
    .map((l) => ({ producto: String(l.producto), unidades: Math.floor(Number(l.unidades)) }))
    .filter((l) => l.unidades > 0);
  if (!lineas.length) return { error: "Enter the units for at least one product." };

  const supabase = await crearClienteServidor();
  const { data: id, error } = await supabase.rpc("crear_pedido", {
    p_distribuidor: esInterno(ctx.usuario.rol) ? datos.distribuidorId : null,
    p_marca: datos.marcaId,
    p_lineas: lineas,
    p_observaciones: String(datos.observaciones ?? "").slice(0, 1000),
  });
  if (error || !id) return { error: error?.message ?? "The order could not be sent." };

  revalidatePath("/pedidos/pendientes");
  revalidatePath("/admin/pedidos");
  redirect(`/pedidos/${id}?ok=${encodeURIComponent("Order sent. You will find it under Orders Pending.")}`);
}

/** Cambia el estado de un pedido (administración y comercial). */
export async function cambiarEstado(form: FormData) {
  const id = String(form.get("id") ?? "");
  const estado = String(form.get("estado") ?? "") as EstadoPedido;
  const ruta = `/pedidos/${id}`;
  const volver = (tipo: "ok" | "error", texto: string): never => redirect(`${ruta}?${new URLSearchParams({ [tipo]: texto })}`);
  if (modoDemo) volver("error", "Demo mode does not save changes.");
  const ctx = await obtenerContexto();
  if (!ctx || !esInterno(ctx.usuario.rol)) redirect("/pedidos");
  if (!ESTADOS.includes(estado)) volver("error", "Invalid status.");

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("pedidos")
    .update({ estado, actualizado_en: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) volver("error", `The status could not be changed: ${error.message}`);
  if (!data?.length) volver("error", "Only admin or sales can change the status.");

  revalidatePath("/pedidos/pendientes");
  revalidatePath("/admin/pedidos");
  volver("ok", "Status updated.");
}
