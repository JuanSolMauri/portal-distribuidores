import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { esInterno } from "@/lib/types";

type Params = Promise<{ marca?: string; aviso?: string }>;

/** Archivos de la carpeta «Business Plan» del cliente (Clientes/<Cliente>/<Marca>/Business Plan en el Drive). */
export default async function BusinessPlan({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  return (
    <Biblioteca
      ctx={ctx}
      ambito="cliente"
      ruta="/business-plan"
      titulo={interno ? "Business Plan files" : "Business Plan"}
      descripcion={interno ? "Business Plan files in each client's folders." : `${ctx.distribuidor?.nombre ?? "Your company"}: your Business Plan for each brand, to view and download.`}
      marca={marca}
      categoria="business-plan"
      soloCategoria
      aviso={aviso}
    />
  );
}
