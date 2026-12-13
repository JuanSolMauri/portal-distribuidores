import Link from "next/link";
import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { listarFacturas } from "@/lib/data/facturas";
import { listarPedidos } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { TablaPedidos } from "../pedidos/tabla";
import { TablaFacturas } from "./tabla";

type Params = Promise<{ marca?: string; aviso?: string; cliente?: string }>;

/**
 * Invoices: las facturas del programa de gestión (todas para el equipo interno,
 * las de su número de cliente para un distribuidor), sus pedidos del portal
 * y los PDF de su carpeta Invoices del Drive.
 */
export default async function Facturas({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso, cliente } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  const todas = await listarFacturas(ctx);
  const codigo = interno && cliente && /^\d+$/.test(cliente) ? Number(cliente) : undefined;
  const facturas = codigo ? todas.filter((f) => f.codigoCliente === codigo) : todas;
  const clientes = [...new Map(todas.map((f) => [f.codigoCliente, f.cliente ?? String(f.codigoCliente)])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const pedidos = await listarPedidos(ctx);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Invoices</h1>
          <p className="text-suave">
            {interno
              ? "All invoices from the management system. Click an invoice to see its lines."
              : `Invoices for ${ctx.distribuidor?.nombre ?? "your company"}. Click an invoice to see its lines.`}
          </p>
        </div>
        {interno && (
          <form action="/facturas" className="flex flex-wrap items-end gap-3 rounded-xl border border-borde bg-white p-4">
            <label className="flex flex-col gap-1 text-sm text-suave">
              Client
              <select name="cliente" defaultValue={codigo ?? ""} className="h-10 min-w-72 rounded-lg border border-borde bg-white px-3 text-tinta">
                <option value="">All clients ({todas.length} invoices)</option>
                {clientes.map(([c, n]) => (
                  <option key={c} value={c}>{c} · {n}</option>
                ))}
              </select>
            </label>
            <button className="h-10 rounded-lg bg-marino px-4 font-semibold text-white hover:bg-acento-oscuro">Filter</button>
            {codigo && <Link href="/facturas" className="flex h-10 items-center text-sm">Show all</Link>}
            {todas.length === 0 && <p className="w-full text-sm text-suave">No invoices imported yet. Import them in Administración → ERP (facturas).</p>}
          </form>
        )}
        <TablaFacturas facturas={facturas} conCliente={interno} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Portal orders</h2>
        <TablaPedidos pedidos={pedidos} conDistribuidor={interno} />
      </section>

      <Biblioteca
        ctx={ctx}
        ambito="cliente"
        ruta="/facturas"
        titulo="Invoice documents"
        descripcion={interno ? "Invoice files in each client's folders." : "Invoice files for your company, to view and download."}
        marca={marca}
        categoria="facturas"
        soloCategoria
        subseccion
        aviso={aviso}
        filtroMarca={ctx.marcas.length > 1}
      />
    </div>
  );
}
