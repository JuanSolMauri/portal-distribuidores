import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { ESTADOS, NOMBRE_ESTADO, listarAsignaciones, listarPedidos, type EstadoPedido } from "@/lib/data/pedidos";
import { dinero } from "@/lib/formato";
import { TablaPedidos } from "../../pedidos/tabla";

type Params = Promise<{ distribuidor?: string; estado?: string }>;

const campo = "h-10 rounded-lg border border-borde bg-white px-3 text-tinta";

/** Todos los pedidos de todos los distribuidores. */
export default async function AdminPedidos({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { distribuidor, estado } = await searchParams;
  const estadoValido = ESTADOS.includes(estado as EstadoPedido) ? (estado as EstadoPedido) : undefined;
  const [clientes, pedidos] = await Promise.all([
    listarAsignaciones(),
    listarPedidos(ctx, { distribuidorId: distribuidor || undefined, estado: estadoValido }),
  ]);
  const pendientes = pedidos.filter((p) => p.estado === "enviado").length;
  const totales = new Map<string, number>();
  for (const p of pedidos) if (p.estado !== "cancelado") totales.set(p.moneda, (totales.get(p.moneda) ?? 0) + p.total);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-borde bg-white p-4"><p className="text-sm text-suave">Pedidos</p><p className="text-2xl font-semibold tabular-nums">{pedidos.length}</p></div>
        <div className="rounded-xl border border-borde bg-white p-4"><p className="text-sm text-suave">Por preparar (enviados)</p><p className="text-2xl font-semibold tabular-nums">{pendientes}</p></div>
        <div className="rounded-xl border border-borde bg-white p-4"><p className="text-sm text-suave">Importe (sin cancelados)</p><p className="text-2xl font-semibold tabular-nums">{[...totales].map(([m, t]) => dinero(t, m)).join(" + ") || dinero(0)}</p></div>
      </div>

      <form action="/admin/pedidos" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-suave">
          Distribuidor
          <select name="distribuidor" defaultValue={distribuidor ?? ""} className={campo}>
            <option value="">Todos</option>
            {clientes.map((c) => <option key={c.distribuidorId} value={c.distribuidorId}>{c.distribuidor}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-suave">
          Estado
          <select name="estado" defaultValue={estadoValido ?? ""} className={campo}>
            <option value="">Todos</option>
            {ESTADOS.map((e) => <option key={e} value={e}>{NOMBRE_ESTADO[e]}</option>)}
          </select>
        </label>
        <button className="h-10 rounded-lg bg-acento px-4 font-semibold text-white hover:bg-acento-oscuro">Filtrar</button>
        <Link href="/pedidos" className="flex h-10 items-center text-sm">Hacer un pedido en nombre de un cliente →</Link>
      </form>

      <TablaPedidos pedidos={pedidos} conDistribuidor />
    </div>
  );
}
