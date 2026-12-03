import { NextResponse } from "next/server";
import { calcularPlan } from "@/lib/data/drive-sync";
import { accesoDrive, mensaje } from "../acceso";

export const maxDuration = 60;

export async function GET() {
  const a = await accesoDrive();
  if (a.respuesta) return a.respuesta;
  try {
    return NextResponse.json(await calcularPlan(a.supabase));
  } catch (e) {
    return NextResponse.json({ error: mensaje(e) }, { status: 500 });
  }
}
