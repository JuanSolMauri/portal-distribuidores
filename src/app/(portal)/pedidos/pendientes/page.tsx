import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { listarPedidos, type EstadoPedido } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { TablaPedidos } from "../tabla";

type Params = Promise<{ todos?: string }>;

/** Pedidos aún no servidos: enviados o en preparación. */
const PENDIENTES: EstadoPedido[] = ["enviado", "en_proceso"];

const chip = (activo: boolean) =>
  `inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] no-underline ${
    activo ? "border-acento bg-acento text-white hover:text-white" : "border-[#c5ced8] bg-white text-tinta"
  }`;

export default async function PedidosPendientes({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const todos = (await searchParams).todos === "1";
  const interno = esInterno(ctx.usuario.rol);

  const lista = await listarPedidos(ctx);
  const pendientes = lista.filter((p) => PENDIENTES.includes(p.estado));
  const pedidos = todos ? lista : pendientes;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Orders Pending</h1>
          <p className="text-suave">
            {interno
              ? "Orders from all distributors that have not been shipped yet."
              : "Your orders that have not been shipped yet. Open an order to see its lines or download it in Excel."}
          </p>
        </div>
        <Link href="/pedidos" className="inline-flex min-h-10 items-center rounded-lg bg-acento px-4 font-semibold text-white no-underline hover:bg-acento-oscuro hover:text-white">
          New order
        </Link>
      </div>

      <nav aria-label="Filter orders" className="flex flex-wrap gap-2">
        <Link href="/pedidos/pendientes" className={chip(!todos)}>Pending ({pendientes.length})</Link>
        <Link href="/pedidos/pendientes?todos=1" className={chip(todos)}>All orders ({lista.length})</Link>
      </nav>

      <TablaPedidos pedidos={pedidos} conDistribuidor={interno} />
    </div>
  );
}
