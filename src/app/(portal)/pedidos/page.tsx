import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { catalogoPedido, listarAsignaciones, listarPedidos } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { FormularioPedido } from "./formulario";
import { TablaPedidos } from "./tabla";

type Params = Promise<{ marca?: string; distribuidor?: string }>;

const chip = (activo: boolean) =>
  `inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] no-underline ${
    activo ? "border-acento bg-acento text-white hover:text-white" : "border-[#c5ced8] bg-white text-tinta"
  }`;

export default async function Pedidos({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, distribuidor } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);

  // El equipo interno elige el distribuidor y ve el portal como él (sus marcas y sus precios).
  const clientes = interno ? (await listarAsignaciones()).filter((c) => c.activo) : [];
  const distribuidorId = interno ? clientes.find((c) => c.distribuidorId === distribuidor)?.distribuidorId ?? null : ctx.distribuidor?.id ?? null;
  const nombreDistribuidor = interno ? clientes.find((c) => c.distribuidorId === distribuidorId)?.distribuidor : ctx.distribuidor?.nombre;

  const catalogo = distribuidorId ? await catalogoPedido(ctx, distribuidorId) : [];
  const elegida = catalogo.find((c) => c.marca.slug === marca) ?? catalogo.find((c) => c.lista) ?? catalogo[0];
  const pedidos = distribuidorId ? (await listarPedidos(ctx, { distribuidorId })).slice(0, 20) : [];
  const enlace = (q: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]));
    return `/pedidos${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Pedidos</h1>
          <p className="text-suave">
            {interno
              ? "Elige un distribuidor para ver sus precios y hacer un pedido en su nombre."
              : "Haz tu pedido por referencia y unidades con los precios de tu lista."}
          </p>
        </div>
        {interno && (
          <Link href="/admin/pedidos" className="inline-flex min-h-10 items-center rounded-lg border border-[#c5ced8] bg-white px-4 text-sm text-tinta no-underline">
            Ver todos los pedidos
          </Link>
        )}
      </div>

      {interno && (
        <form className="flex flex-wrap items-end gap-3 rounded-xl border border-borde bg-white p-4" action="/pedidos">
          <label className="flex flex-col gap-1 text-sm text-suave">
            Ver como
            <select name="distribuidor" defaultValue={distribuidorId ?? ""} className="h-10 min-w-64 rounded-lg border border-borde bg-white px-3 text-tinta">
              <option value="">Elige un distribuidor…</option>
              {clientes.map((c) => (
                <option key={c.distribuidorId} value={c.distribuidorId}>{c.distribuidor}</option>
              ))}
            </select>
          </label>
          <button className="h-10 rounded-lg bg-acento px-4 font-semibold text-white hover:bg-acento-oscuro">Ver</button>
          {clientes.length === 0 && <p className="text-sm text-suave">Todavía no hay clientes. Créalos en Administración → Clientes y usuarios.</p>}
        </form>
      )}

      {distribuidorId && catalogo.length === 0 && (
        <p className="rounded-lg bg-white p-4 text-suave">{nombreDistribuidor} no tiene ninguna marca autorizada.</p>
      )}

      {elegida && (
        <>
          {catalogo.length > 1 && (
            <nav aria-label="Marca del pedido" className="flex flex-wrap gap-2">
              {catalogo.map((c) => (
                <Link key={c.marca.id} href={enlace({ distribuidor: interno ? distribuidorId! : undefined, marca: c.marca.slug })} className={chip(c.marca.id === elegida.marca.id)}>
                  {c.marca.nombre}
                </Link>
              ))}
            </nav>
          )}
          {interno && <p className="text-sm text-suave">Estás viendo los precios de <strong className="text-tinta">{nombreDistribuidor}</strong>. Si envías el pedido, quedará a su nombre.</p>}
          {!elegida.lista ? (
            <p className="rounded-lg bg-amber-50 p-4 text-amber-900">
              Todavía no hay lista de precios asignada para {elegida.marca.nombre}.{" "}
              {interno ? <Link href="/admin/listas">Asígnala en Administración → Listas de precios.</Link> : "Contacta con tu responsable de exportación."}
            </p>
          ) : elegida.productos.length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-4 text-amber-900">La lista {elegida.lista.nombre} no tiene productos con precio.</p>
          ) : (
            <FormularioPedido
              key={`${distribuidorId}-${elegida.lista.id}`}
              distribuidorId={interno ? distribuidorId : null}
              marcaId={elegida.marca.id}
              marcaNombre={elegida.marca.nombre}
              listaNombre={elegida.lista.nombre}
              moneda={elegida.lista.moneda}
              productos={elegida.productos}
            />
          )}
        </>
      )}

      {distribuidorId && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{interno ? `Pedidos de ${nombreDistribuidor}` : "Mis pedidos"}</h2>
          <TablaPedidos pedidos={pedidos} conDistribuidor={false} />
        </section>
      )}
    </div>
  );
}
