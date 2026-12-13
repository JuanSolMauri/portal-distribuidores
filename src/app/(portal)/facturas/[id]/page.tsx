import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { numeroFactura, obtenerFactura } from "@/lib/data/facturas";
import { decodificar, dinero, fecha } from "@/lib/formato";
import { esInterno } from "@/lib/types";
import { Imprimir } from "../../pedidos/[id]/imprimir";

type Props = { params: Promise<{ id: string }> };

/** Una factura del ERP con sus líneas. RLS solo la devuelve al equipo interno o a su cliente. */
export default async function DetalleFactura({ params }: Props) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const r = await obtenerFactura(ctx, decodificar((await params).id));
  if (!r) notFound();
  const { factura: f, lineas } = r;
  const interno = esInterno(ctx.usuario.rol);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);

  return (
    <div className="flex flex-col gap-5">
      <Link href={interno ? `/facturas?cliente=${f.codigoCliente}` : "/facturas"} className="text-sm print:hidden">← Invoices</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Invoice {numeroFactura(f)}</h1>
          <p className="text-suave">
            {f.fecha ? fecha(f.fecha) : "—"} · {f.codigoCliente} · {f.cliente ?? "—"}
            {f.referencia ? ` · Ref. ${f.referencia}` : ""}
          </p>
        </div>
        <div className="print:hidden"><Imprimir /></div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-borde bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#e9edf1] text-left text-xs font-semibold text-marino">
            <tr>
              <th scope="col" className="px-4 py-2.5">Code</th>
              <th scope="col" className="px-2 py-2.5">Description</th>
              <th scope="col" className="px-2 py-2.5 text-right">Units</th>
              <th scope="col" className="px-2 py-2.5 text-right">Price</th>
              <th scope="col" className="px-2 py-2.5 text-right">Disc.</th>
              <th scope="col" className="px-4 py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {lineas.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-4 text-suave">This invoice has no lines.</td></tr>
            )}
            {lineas.map((l) => (
              <tr key={l.linea} className="border-t border-borde">
                <td className="px-4 py-2 tabular-nums">{l.material ?? ""}</td>
                <td className="px-2 py-2">
                  {l.descripcion}
                  {l.regalo && <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-900">Free</span>}
                  {l.albaran && <span className="block text-xs text-suave">Delivery note {l.albaran}</span>}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{l.cantidad.toLocaleString("en-GB")}</td>
                <td className="px-2 py-2 text-right tabular-nums">{dinero(l.precio)}</td>
                <td className="px-2 py-2 text-right tabular-nums text-suave">{l.dto ? `${l.dto}%` : ""}</td>
                <td className="px-4 py-2 text-right tabular-nums">{dinero(l.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-borde">
            <tr>
              <td className="px-4 pt-3" colSpan={2}>{lineas.length} lines</td>
              <td className="px-2 pt-3 text-right tabular-nums">{unidades.toLocaleString("en-GB")}</td>
              <td colSpan={2} className="px-2 pt-3 text-right text-suave">Net</td>
              <td className="px-4 pt-3 text-right tabular-nums">{dinero(f.base)}</td>
            </tr>
            <tr>
              <td colSpan={5} className="px-2 py-1 text-right text-suave">VAT {f.ivaPct ? `${f.ivaPct}%` : ""}</td>
              <td className="px-4 py-1 text-right tabular-nums">{dinero(f.cuotaIva)}</td>
            </tr>
            {f.recargo !== 0 && (
              <tr>
                <td colSpan={5} className="px-2 py-1 text-right text-suave">Surcharge</td>
                <td className="px-4 py-1 text-right tabular-nums">{dinero(f.recargo)}</td>
              </tr>
            )}
            <tr className="font-semibold">
              <td colSpan={5} className="px-2 pb-3 pt-1 text-right">Total</td>
              <td className="px-4 pb-3 pt-1 text-right text-lg tabular-nums">{dinero(f.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
