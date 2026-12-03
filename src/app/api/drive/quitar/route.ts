import { NextResponse, type NextRequest } from "next/server";
import { quitar } from "@/lib/data/drive-sync";
import { accesoDrive, mensaje } from "../acceso";

export async function POST(request: NextRequest) {
  const a = await accesoDrive();
  if (a.respuesta) return a.respuesta;
  try {
    const { materialId } = (await request.json()) as { materialId: string };
    await quitar(a.supabase, materialId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: mensaje(e) }, { status: 500 });
  }
}
