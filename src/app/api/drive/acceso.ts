import "server-only";
import { NextResponse } from "next/server";
import { modoDemo } from "@/lib/config";
import { obtenerContexto } from "@/lib/data";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Solo admin y marketing pueden sincronizar (RLS lo vuelve a comprobar al escribir). */
export async function accesoDrive() {
  if (modoDemo) return { respuesta: NextResponse.json({ error: "En modo demo no hay Drive." }, { status: 400 }) };
  const ctx = await obtenerContexto();
  if (!ctx || !["admin", "marketing"].includes(ctx.usuario.rol)) {
    return { respuesta: NextResponse.json({ error: "Solo administradores y marketing." }, { status: 403 }) };
  }
  return { supabase: await crearClienteServidor() };
}

export const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));
