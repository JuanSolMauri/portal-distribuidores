import { redirect } from "next/navigation";
import { Biblioteca } from "@/components/biblioteca";
import { obtenerContexto } from "@/lib/data";
import { esInterno } from "@/lib/types";

type Params = Promise<{ marca?: string; aviso?: string }>;

/** Archivos de la carpeta «Contract» del cliente (Clientes/<Cliente>/<Marca>/Contract en el Drive). */
export default async function Contrato({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, aviso } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);
  return (
    <Biblioteca
      ctx={ctx}
      ambito="cliente"
      ruta="/contrato"
      titulo={interno ? "Contracts" : "Contract"}
      descripcion={interno ? "Contract files in each client's folders." : `${ctx.distribuidor?.nombre ?? "Your company"}: your distribution contract and its annexes for each brand, to view and download.`}
      marca={marca}
      categoria="contrato"
      soloCategoria
      aviso={aviso}
    />
  );
}
