import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { esInterno } from "@/lib/types";

type Params = Promise<{ marca?: string; categoria?: string; aviso?: string }>;

/** Carpeta propia del cliente: Clientes/<Cliente>/<Marca>/... — solo la ve ese cliente. */
export default async function MisDocumentos({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, categoria, aviso } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  return (
    <Biblioteca
      ctx={ctx}
      ambito="cliente"
      ruta="/mis-documentos"
      titulo={interno ? "Client documents" : "My Documents"}
      descripcion={
        interno
          ? "Everything in each client's folders."
          : `Documents only for ${ctx.distribuidor?.nombre ?? "your company"}: price list, contract, Business Plan, Forecast and Order Form for each brand.`
      }
      marca={marca}
      categoria={categoria}
      aviso={aviso}
      filtroMarca={ctx.marcas.length > 1}
    />
  );
}
