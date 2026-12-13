import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { listarPedidos } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { TablaPedidos } from "../pedidos/tabla";

type Params = Promise<{ marca?: string; aviso?: string }>;

/**
 * Invoices: los pedidos del cliente (cada uno con su detalle, Excel e impresión)
 * y, debajo, los documentos de factura de su carpeta del Drive (Clientes/<Cliente>/<Marca>/Invoices).
 */
export default async function Facturas({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  const pedidos = await listarPedidos(ctx);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Invoices</h1>
          <p className="text-suave">
            {interno
              ? "Orders from all clients. Open an order to see its lines, download it in Excel or print it."
              : `Orders placed by ${ctx.distribuidor?.nombre ?? "your company"}. Open an order to see its lines, download it in Excel or print it.`}
          </p>
        </div>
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
