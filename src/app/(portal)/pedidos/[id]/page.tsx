import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Mensaje } from "@/components/mensaje";
import { obtenerContexto } from "@/lib/data";
import { ESTADOS, NOMBRE_ESTADO, obtenerPedido } from "@/lib/data/pedidos";
import { decodificar, dinero, fecha } from "@/lib/formato";
import { esInterno } from "@/lib/types";
import { cambiarEstado } from "../acciones";
import { Estado } from "../tabla";
import { Imprimir } from "./imprimir";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

export default async function DetallePedido({ params, searchParams }: Props) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const r = await obtenerPedido(ctx, decodificar(id));
  if (!r) notFound();
  const { pedido, lineas } = r;
  const interno = esInterno(ctx.usuario.rol);

  return (
    <div className="flex flex-col gap-5">
      <Link href={interno ? "/admin/pedidos" : "/pedidos"} className="text-sm print:hidden">← {interno ? "Todos los pedidos" : "Pedidos"}</Link>
      <Mensaje ok={ok} error={error} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Pedido Nº {pedido.numero} · {pedido.marca}</h1>
          <p className="text-suave">
            {pedido.distribuidor} · {fecha(pedido.creadoEn, true)} · por {pedido.creadoPor || "—"} · lista {pedido.listaNombre}
          </p>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          <Estado estado={pedido.estado} />
          <a href={`/api/pedidos/${pedido.id}/excel`} className="inline-flex min-h-10 items-center rounded-lg border border-[#c5ced8] bg-white px-4 text-sm text-tinta no-underline">Descargar Excel</a>
          <Imprimir />
        </div>
      </div>

      {interno && (
        <form action={cambiarEstado} className="flex flex-wrap items-end gap-3 rounded-xl border border-borde bg-white p-4 print:hidden">
          <input type="hidden" name="id" value={pedido.id} />
          <label className="flex flex-col gap-1 text-sm text-suave">
            Estado del pedido
            <select name="estado" defaultValue={pedido.estado} className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta">
              {ESTADOS.map((e) => <option key={e} value={e}>{NOMBRE_ESTADO[e]}</option>)}
            </select>
          </label>
          <button className="h-10 rounded-lg bg-acento px-4 font-semibold text-white hover:bg-acento-oscuro">Guardar estado</button>
          <span className="text-sm text-suave">El distribuidor ve el estado en su lista de pedidos.</span>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-borde bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-suave">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">EAN / Ref.</th>
              <th scope="col" className="px-2 py-2.5 font-medium">Descripción</th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium">Unidades</th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium">Precio</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {lineas.map((l) => (
              <tr key={l.linea} className="border-t border-borde">
                <td className="px-4 py-2 tabular-nums">
                  {l.ean ?? "—"}
                  {l.referencia && <span className="block text-xs text-suave">{l.referencia}</span>}
                </td>
                <td className="px-2 py-2">
                  {l.descripcion}
                  {(l.seccion || l.formato) && <span className="block text-xs text-suave">{[l.seccion, l.formato].filter(Boolean).join(" · ")}</span>}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{l.unidades}</td>
                <td className="px-2 py-2 text-right tabular-nums">{dinero(l.precio, pedido.moneda)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{dinero(l.subtotal, pedido.moneda)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-borde font-semibold">
              <td className="px-4 py-3" colSpan={2}>Total ({lineas.length} productos)</td>
              <td className="px-2 py-3 text-right tabular-nums">{pedido.unidades}</td>
              <td />
              <td className="px-4 py-3 text-right text-lg tabular-nums">{dinero(pedido.total, pedido.moneda)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-sm text-suave">Precios sin impuestos. Transporte y condiciones según el contrato de distribución.</p>
      {pedido.observaciones && (
        <div className="rounded-xl border border-borde bg-white p-4">
          <h2 className="text-sm font-semibold">Observaciones</h2>
          <p className="whitespace-pre-wrap">{pedido.observaciones}</p>
        </div>
      )}
    </div>
  );
}
