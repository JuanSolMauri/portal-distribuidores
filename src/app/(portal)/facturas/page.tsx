import Link from "next/link";
import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { listarFacturas } from "@/lib/data/facturas";
import { listarPedidos } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { TablaPedidos } from "../pedidos/tabla";
import { TablaFacturas } from "./tabla";

type Params = Promise<{ marca?: string; aviso?: string; cliente?: string; desde?: string; hasta?: string }>;

const esFecha = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/**
 * Invoices: las facturas del programa de gestión (todas para el equipo interno,
 * las de su número de cliente para un distribuidor), sus pedidos del portal
 * y los PDF de su carpeta Invoices del Drive.
 */
export default async function Facturas({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso, cliente, desde: desdeParam, hasta: hastaParam } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  const todas = await listarFacturas(ctx);
  const codigo = interno && cliente && /^\d+$/.test(cliente) ? Number(cliente) : undefined;
  const desde = esFecha(desdeParam);
  const hasta = esFecha(hastaParam);
  const filtrado = Boolean(codigo || desde || hasta);
  // Fechas ISO (AAAA-MM-DD): se comparan como texto. Sin fecha → fuera si hay filtro de fechas.
  const facturas = todas.filter(
    (f) =>
      (!codigo || f.codigoCliente === codigo) &&
      (!desde || (f.fecha !== null && f.fecha.slice(0, 10) >= desde)) &&
      (!hasta || (f.fecha !== null && f.fecha.slice(0, 10) <= hasta)),
  );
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
        {(interno || todas.length > 0) && (
          <form action="/facturas" className="flex flex-wrap items-end gap-3 rounded-xl border border-borde bg-white p-4">
            {interno && (
              <label className="flex flex-col gap-1 text-sm text-suave">
                Client
                <select name="cliente" defaultValue={codigo ?? ""} className="h-10 min-w-72 rounded-lg border border-borde bg-white px-3 text-tinta">
                  <option value="">All clients ({todas.length} invoices)</option>
                  {clientes.map(([c, n]) => (
                    <option key={c} value={c}>{c} · {n}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1 text-sm text-suave">
              From
              <input type="date" name="desde" defaultValue={desde ?? ""} className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta" />
            </label>
            <label className="flex flex-col gap-1 text-sm text-suave">
              To
              <input type="date" name="hasta" defaultValue={hasta ?? ""} className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta" />
            </label>
            <button className="h-10 rounded-lg bg-marino px-4 font-semibold text-white hover:bg-acento-oscuro">Filter</button>
            {filtrado && <Link href="/facturas" className="flex h-10 items-center text-sm">Show all</Link>}
            {filtrado && (
              <p className="w-full text-sm text-suave">
                {facturas.length} of {todas.length} invoices
              </p>
            )}
            {interno && todas.length === 0 && <p className="w-full text-sm text-suave">No invoices imported yet. Import them in Administración → ERP (facturas).</p>}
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
      />
    </div>
  );
}
