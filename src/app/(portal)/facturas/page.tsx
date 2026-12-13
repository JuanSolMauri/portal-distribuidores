import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { esInterno } from "@/lib/types";

type Params = Promise<{ marca?: string; aviso?: string }>;

/** Facturas del cliente: Clientes/<Cliente>/<Marca>/Invoices (o «Facturas») en el Drive. */
export default async function Facturas({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  return (
    <Biblioteca
      ctx={ctx}
      ambito="cliente"
      ruta="/facturas"
      titulo="Invoices"
      descripcion={interno ? "Invoices in each client's folders." : `Invoices for ${ctx.distribuidor?.nombre ?? "your company"}, to view and download.`}
      marca={marca}
      categoria="facturas"
      soloCategoria
      aviso={aviso}
      filtroMarca={ctx.marcas.length > 1}
    />
  );
}
