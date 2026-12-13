import { redirect } from "next/navigation";
import { Mensaje } from "@/components/mensaje";
import { obtenerContexto } from "@/lib/data";
import { archivosExcel, listarAsignaciones, listarListas } from "@/lib/data/pedidos";
import { fecha } from "@/lib/formato";
import { asignarListas, borrarLista, importarStock } from "./acciones";
import { ImportarLista } from "./importar";

export const maxDuration = 60;

type Params = Promise<{ ok?: string; error?: string }>;

const campo = "h-10 rounded-lg border border-borde bg-white px-3 text-tinta";

export default async function AdminListas({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { ok, error } = await searchParams;
  const demo = ctx.modo === "demo";
  const [listas, asignaciones, archivos] = await Promise.all([listarListas(), listarAsignaciones(), archivosExcel()]);
  const marca = new Map(ctx.marcas.map((m) => [m.id, m.nombre]));

  return (
    <div className="flex flex-col gap-6">
      <Mensaje ok={ok} error={error} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Qué lista usa cada cliente</h2>
        <p className="text-sm text-suave">Cada cliente pide con la lista asignada a cada una de sus marcas. Sin lista, no puede pedir esa marca.</p>
        {asignaciones.length === 0 && <p className="rounded-lg bg-white p-4 text-suave">Todavía no hay clientes.</p>}
        {asignaciones.map((a) => (
          <form key={a.distribuidorId} action={asignarListas} className="flex flex-wrap items-end gap-4 rounded-xl border border-borde bg-white p-4">
            <input type="hidden" name="distribuidor" value={a.distribuidorId} />
            <div className="min-w-40 font-semibold">{a.distribuidor}{!a.activo && <span className="ml-2 text-xs font-normal text-suave">(inactivo)</span>}</div>
            {a.marcas.length === 0 && <span className="text-sm text-suave">Sin marcas autorizadas</span>}
            {a.marcas.map((m) => (
              <label key={m.marcaId} className="flex flex-col gap-1 text-sm text-suave">
                {marca.get(m.marcaId) ?? "Marca"}
                <select name={`lista:${m.marcaId}`} defaultValue={m.listaId ?? ""} className={campo}>
                  <option value="">Sin lista</option>
                  {listas.filter((l) => l.marcaId === m.marcaId).map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                </select>
              </label>
            ))}
            {a.marcas.length > 0 && (
              <>
                <button disabled={demo} className="h-10 rounded-lg bg-acento px-4 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50">Guardar</button>
                <a href={`/pedidos?distribuidor=${a.distribuidorId}`} className="flex h-10 items-center text-sm">Ver sus precios →</a>
              </>
            )}
          </form>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Listas de precios ({listas.length})</h2>
        {listas.length === 0 ? (
          <p className="rounded-lg bg-white p-4 text-suave">Todavía no hay listas. Importa la primera aquí debajo.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-borde bg-white">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-suave">
                <tr><th className="px-4 py-2.5 font-medium">Lista</th><th className="px-2 py-2.5 font-medium">Marca</th><th className="px-2 py-2.5 text-right font-medium">Productos</th><th className="px-2 py-2.5 font-medium">Origen</th><th className="px-2 py-2.5 font-medium">Importada</th><th className="px-4 py-2.5" /></tr>
              </thead>
              <tbody>
                {listas.map((l) => (
                  <tr key={l.id} className="border-t border-borde align-top">
                    <td className="px-4 py-2.5 font-semibold">{l.nombre}</td>
                    <td className="px-2 py-2.5">{marca.get(l.marcaId) ?? "—"}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.productos}</td>
                    <td className="px-2 py-2.5 text-suave">{l.archivo}{l.hoja ? ` · hoja ${l.hoja}` : ""}</td>
                    <td className="px-2 py-2.5 tabular-nums">{fecha(l.importadoEn)}</td>
                    <td className="px-4 py-2.5">
                      <details>
                        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center rounded-md border border-red-200 px-2.5 text-xs text-red-800 hover:bg-red-50">Borrar</summary>
                        <form action={borrarLista} className="mt-2 flex flex-col items-start gap-1">
                          <input type="hidden" name="id" value={l.id} />
                          <span className="text-xs text-suave">Los clientes que la usan se quedan sin lista.</span>
                          <button disabled={demo} className="min-h-8 rounded-md bg-red-700 px-2.5 text-xs font-semibold text-white disabled:opacity-50">Sí, borrar</button>
                        </form>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ImportarLista archivos={archivos} marcas={ctx.marcas} demo={demo} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Stock</h2>
        <p className="text-sm text-suave">
          El stock solo lo ve el equipo interno en el Order Form (nunca los distribuidores). Sube al Drive un Excel con una columna
          «EAN» y otra «STOCK», sincroniza y elígelo aquí. Sustituye el stock anterior de esa marca.
        </p>
        <form action={importarStock} className="flex flex-wrap items-end gap-3 rounded-xl border border-borde bg-white p-4">
          <label className="flex flex-col gap-1 text-sm text-suave">
            Archivo
            <select name="material" required defaultValue="" className={`${campo} min-w-72`}>
              <option value="" disabled>Elige un Excel…</option>
              {archivos.map((a) => <option key={a.id} value={a.id}>{a.titulo} · {a.donde}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-suave">
            Marca
            <select name="marca" required defaultValue="" className={campo}>
              <option value="" disabled>Elige…</option>
              {ctx.marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </label>
          <button disabled={demo} className="h-10 rounded-lg bg-acento px-4 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50">Importar stock</button>
        </form>
      </section>
    </div>
  );
}
