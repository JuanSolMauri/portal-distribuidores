import Link from "next/link";
import { numeroFactura, type Factura } from "@/lib/data/facturas";
import { dinero, fecha } from "@/lib/formato";

/** Facturas del ERP: al pulsar una se ven sus líneas. */
export function TablaFacturas({ facturas, conCliente }: { facturas: Factura[]; conCliente: boolean }) {
  if (!facturas.length) return <p className="rounded-lg bg-white p-4 text-suave">No invoices yet.</p>;
  const total = facturas.reduce((s, f) => s + f.total, 0);
  return (
    <div className="overflow-x-auto rounded-xl border border-borde bg-white">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-[#e9edf1] text-left text-xs font-semibold text-marino">
          <tr>
            <th scope="col" className="px-4 py-2.5">Invoice</th>
            <th scope="col" className="px-2 py-2.5">Date</th>
            {conCliente && <th scope="col" className="px-2 py-2.5">Client no.</th>}
            {conCliente && <th scope="col" className="px-2 py-2.5">Client</th>}
            <th scope="col" className="px-2 py-2.5">Reference</th>
            <th scope="col" className="px-2 py-2.5 text-right">Net</th>
            <th scope="col" className="px-2 py-2.5 text-right">VAT</th>
            <th scope="col" className="px-4 py-2.5 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {facturas.map((f) => (
            <tr key={f.id} className="border-t border-borde hover:bg-[#f8fafb]">
              <td className="px-4 py-2.5 whitespace-nowrap">
                <Link href={`/facturas/${encodeURIComponent(f.id)}`} className="font-semibold">{numeroFactura(f)}</Link>
              </td>
              <td className="px-2 py-2.5 tabular-nums">{f.fecha ? fecha(f.fecha) : "—"}</td>
              {conCliente && <td className="px-2 py-2.5 tabular-nums">{f.codigoCliente}</td>}
              {conCliente && <td className="px-2 py-2.5">{f.cliente ?? "—"}</td>}
              <td className="px-2 py-2.5 text-suave">{f.referencia ?? ""}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{dinero(f.base)}</td>
              <td className="px-2 py-2.5 text-right tabular-nums text-suave">{dinero(f.cuotaIva + f.recargo)}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{dinero(f.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-borde font-semibold">
            <td className="px-4 py-3" colSpan={conCliente ? 7 : 5}>{facturas.length} invoices</td>
            <td className="px-4 py-3 text-right tabular-nums">{dinero(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
