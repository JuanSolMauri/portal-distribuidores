"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Copia, Plan } from "@/lib/data/drive-sync";

interface Resultado {
  nombre: string;
  ok: boolean;
  detalle?: string;
}

const boton = "h-11 rounded-lg bg-acento px-5 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50";
const botonSecundario = "h-11 rounded-lg border border-acento px-5 font-semibold text-acento disabled:opacity-50";

async function llamar(url: string, cuerpo?: object): Promise<{ ok: boolean; datos: unknown; error?: string }> {
  try {
    const r = await fetch(url, cuerpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) } : undefined);
    const datos = await r.json().catch(() => ({}));
    return { ok: r.ok, datos, error: r.ok ? undefined : (datos as { error?: string }).error ?? `Error ${r.status}` };
  } catch (e) {
    return { ok: false, datos: null, error: e instanceof Error ? e.message : "Sin conexión" };
  }
}

/** Revisa el Drive, enseña qué va a cambiar y lo copia archivo a archivo. */
export function Sincronizar({ puede }: { puede: boolean }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [quitarAusentes, setQuitarAusentes] = useState(true);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [resultados, setResultados] = useState<Resultado[]>([]);

  async function revisar() {
    setRevisando(true);
    setError(null);
    setResultados([]);
    const r = await llamar("/api/drive/plan");
    setRevisando(false);
    if (!r.ok) return setError(r.error ?? "No se pudo leer el Drive.");
    setPlan(r.datos as Plan);
  }

  async function sincronizar() {
    if (!plan) return;
    const tareas: { nombre: string; hacer: () => ReturnType<typeof llamar> }[] = [
      ...plan.copias.map((c: Copia) => ({ nombre: c.nombre, hacer: () => llamar("/api/drive/copiar", c) })),
      ...(quitarAusentes ? plan.quitar : []).map((q) => ({
        nombre: `Quitar: ${q.titulo}`,
        hacer: () => llamar("/api/drive/quitar", { materialId: q.materialId }),
      })),
    ];
    const salida: Resultado[] = [];
    for (const [i, t] of tareas.entries()) {
      setProgreso(`${i + 1} de ${tareas.length}: ${t.nombre}`);
      const r = await t.hacer();
      salida.push({ nombre: t.nombre, ok: r.ok, detalle: r.error });
    }
    setProgreso(null);
    setResultados(salida);
    setPlan(null);
    router.refresh();
  }

  const total = plan ? plan.copias.length + (quitarAusentes ? plan.quitar.length : 0) : 0;
  const nuevos = plan?.copias.filter((c) => c.accion === "nuevo") ?? [];
  const cambiados = plan?.copias.filter((c) => c.accion === "cambiado") ?? [];

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-borde bg-white p-5">
      <div className="flex flex-wrap gap-3">
        <button onClick={revisar} disabled={!puede || revisando || !!progreso} className={plan ? botonSecundario : boton}>
          {revisando ? "Revisando el Drive…" : plan ? "Volver a revisar" : "Revisar el Drive"}
        </button>
        {plan && (
          <button onClick={sincronizar} disabled={!!progreso || total === 0} className={boton}>
            {total === 0 ? "Todo al día" : `Sincronizar ${total} ${total === 1 ? "cambio" : "cambios"}`}
          </button>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {progreso && <p role="status" className="rounded-lg bg-acento-claro p-3 text-acento-oscuro">Copiando {progreso}… No cierres esta página.</p>}

      {plan && !progreso && (
        <div className="flex flex-col gap-4 text-sm">
          <p className="text-suave">
            {nuevos.length} nuevos · {cambiados.length} cambiados · {plan.iguales} ya al día · {plan.quitar.length} ya no están en el Drive
          </p>
          <Lista titulo="Nuevos" filas={nuevos.map((c) => `${c.destino} · ${c.nombre}`)} />
          <Lista titulo="Cambiados en el Drive" filas={cambiados.map((c) => `${c.destino} · ${c.nombre}`)} />
          {plan.quitar.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Lista titulo="Ya no están en el Drive" filas={plan.quitar.map((q) => q.titulo)} />
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={quitarAusentes} onChange={(e) => setQuitarAusentes(e.target.checked)} className="size-4" />
                Quitarlos también del portal
              </label>
            </div>
          )}
          {plan.avisos.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 text-amber-900">
              <p className="font-semibold">Avisos</p>
              <ul className="mt-1 list-disc pl-5">{plan.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {resultados.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-semibold">
            Hecho: {resultados.filter((r) => r.ok).length} de {resultados.length} correctos.
          </p>
          <ul className="flex flex-col gap-1">
            {resultados.filter((r) => !r.ok).map((r) => (
              <li key={r.nombre} className="text-red-800">✗ {r.nombre}: {r.detalle}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Lista({ titulo, filas }: { titulo: string; filas: string[] }) {
  if (filas.length === 0) return null;
  return (
    <details open={filas.length <= 10}>
      <summary className="cursor-pointer font-semibold">{titulo} ({filas.length})</summary>
      <ul className="mt-1 flex flex-col gap-0.5 pl-4 text-suave">{filas.map((f, i) => <li key={i} className="break-words">{f}</li>)}</ul>
    </details>
  );
}
