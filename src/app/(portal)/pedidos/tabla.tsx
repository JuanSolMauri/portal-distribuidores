import Link from "next/link";
import { NOMBRE_ESTADO, type EstadoPedido, type Pedido } from "@/lib/data/pedidos";
import { dinero, fecha } from "@/lib/formato";

const COLOR: Record<EstadoPedido, string> = {
  enviado: "bg-sky-50 text-sky-900",
  en_proceso: "bg-amber-50 text-amber-900",
  servido: "bg-emerald-50 text-emerald-900",
  cancelado: "bg-gray-100 text-gray-700",
};

export function Estado({ estado }: { estado: EstadoPedido }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${COLOR[estado]}`}>{NOMBRE_ESTADO[estado]}</span>;
}

export function TablaPedidos({ pedidos, conDistribuidor }: { pedidos: Pedido[]; conDistribuidor: boolean }) {
  if (!pedidos.length) return <p className="rounded-lg bg-white p-4 text-suave">Todavía no hay pedidos.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-borde bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-left text-xs text-suave">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Pedido</th>
            <th scope="col" className="px-2 py-2.5 font-medium">Fecha</th>
            {conDistribuidor && <th scope="col" className="px-2 py-2.5 font-medium">Distribuidor</th>}
            <th scope="col" className="px-2 py-2.5 font-medium">Marca</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">Unidades</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">Total</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id} className="border-t border-borde">
              <td className="px-4 py-2.5"><Link href={`/pedidos/${p.id}`} className="font-semibold">Nº {p.numero}</Link></td>
              <td className="px-2 py-2.5 tabular-nums">{fecha(p.creadoEn)}</td>
              {conDistribuidor && <td className="px-2 py-2.5">{p.distribuidor}</td>}
              <td className="px-2 py-2.5">{p.marca}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{p.unidades}</td>
              <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{dinero(p.total, p.moneda)}</td>
              <td className="px-4 py-2.5"><Estado estado={p.estado} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
