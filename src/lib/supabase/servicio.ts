import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/config";

/** Variables de Vercel que necesita la importación automática y todavía no están. */
export function faltaParaAutomatico(): string[] {
  return ["SUPABASE_SECRET_KEY", "CRON_SECRET"].filter((v) => !process.env[v]?.trim());
}

/** Cliente sin usuario, que se salta RLS: solo para tareas programadas, nunca para peticiones de un usuario. */
export function crearClienteServicio() {
  const clave = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !clave) throw new Error("Falta SUPABASE_SECRET_KEY en Vercel.");
  return createClient(supabaseUrl, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}
