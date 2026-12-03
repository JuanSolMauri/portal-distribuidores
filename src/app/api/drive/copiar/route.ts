import { NextResponse, type NextRequest } from "next/server";
import { copiar, type Copia } from "@/lib/data/drive-sync";
import { accesoDrive, mensaje } from "../acceso";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const a = await accesoDrive();
  if (a.respuesta) return a.respuesta;
  try {
    await copiar(a.supabase, (await request.json()) as Copia);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: mensaje(e) }, { status: 500 });
  }
}
