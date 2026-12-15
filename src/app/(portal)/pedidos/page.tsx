import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { fotoDeProducto, imagenesMarca, productoDeFoto } from "@/lib/data/imagenes";
import { catalogoPedido, listarAsignaciones } from "@/lib/data/pedidos";
import { esInterno } from "@/lib/types";
import { FormularioPedido } from "./formulario";

type Params = Promise<{ marca?: string; distribuidor?: string; vista?: string }>;

/**
 * Order Form, con el mismo diseño que el catálogo del portal de Danbel:
 * marcas a la izquierda, pestañas Order / Photos y el pedido por líneas con los precios
 * de la lista de precios del cliente. El stock solo lo ve el equipo interno.
 */
export default async function Pedidos({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { marca, distribuidor, vista } = await searchParams;
  const interno = esInterno(ctx.usuario.rol);

  // El equipo interno elige el distribuidor y ve el catálogo como él (sus marcas y sus precios).
  const clientes = interno ? (await listarAsignaciones()).filter((c) => c.activo) : [];
  const distribuidorId = interno ? clientes.find((c) => c.distribuidorId === distribuidor)?.distribuidorId ?? null : ctx.distribuidor?.id ?? null;
  const nombreDistribuidor = interno ? clientes.find((c) => c.distribuidorId === distribuidorId)?.distribuidor : ctx.distribuidor?.nombre;

  const catalogo = distribuidorId ? await catalogoPedido(ctx, distribuidorId) : [];
  const elegida = catalogo.find((c) => c.marca.slug === marca) ?? catalogo.find((c) => c.lista) ?? catalogo[0];
  const fotos = vista === "fotos" ? "fotos" : "pedido";
  const imagenes = elegida ? await imagenesMarca(ctx, elegida.marca.slug) : { logo: null, fotos: [] };
  const referencias = catalogo.reduce((s, c) => s + c.productos.length, 0);

  const enlace = (q: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]));
    return `/pedidos${p.size ? `?${p}` : ""}`;
  };
  const deCliente = interno ? distribuidorId ?? undefined : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-acento">
            Distributor Portal{nombreDistribuidor ? ` · ${nombreDistribuidor}` : ""}
          </p>
          <h1 className="text-3xl font-semibold">Order Form</h1>
          <p className="text-suave">
            {interno
              ? "Internal view: choose a client to see their brands and prices and order on their behalf. Stock is only shown to the internal team."
              : "Order by reference and units at the prices of your price list."}
          </p>
        </div>
        {catalogo.length > 0 && (
          <span className="text-sm text-suave">
            {catalogo.length} {catalogo.length === 1 ? "brand" : "brands"} · {referencias} references
          </span>
        )}
      </div>

      {interno && (
        <form action="/pedidos" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borde bg-white p-4">
          <label htmlFor="ver-como" className="font-semibold">View the catalogue as a client</label>
          <div className="flex flex-wrap gap-2">
            <select id="ver-como" name="distribuidor" defaultValue={distribuidorId ?? ""} className="h-11 min-w-64 rounded-lg border border-borde bg-white px-3 text-tinta">
              <option value="">Choose a client…</option>
              {clientes.map((c) => (
                <option key={c.distribuidorId} value={c.distribuidorId}>{c.distribuidor}</option>
              ))}
            </select>
            <button className="h-11 rounded-lg bg-marino px-5 font-semibold text-white hover:bg-acento-oscuro">View catalogue</button>
          </div>
          {clientes.length === 0 && <p className="w-full text-sm text-suave">No clients yet. Create them in Administración → Clientes y usuarios.</p>}
        </form>
      )}

      {distribuidorId && catalogo.length === 0 && (
        <p className="rounded-lg bg-white p-4 text-suave">{nombreDistribuidor} has no authorised brands.</p>
      )}

      {elegida && (
        <div className="flex flex-col gap-4">
          {catalogo.length > 1 && (
            <nav aria-label="Brands" className="flex gap-1 overflow-x-auto border-b border-borde">
              {catalogo.map((c) => {
                const activa = c.marca.id === elegida.marca.id;
                return (
                  <Link
                    key={c.marca.id}
                    href={enlace({ distribuidor: deCliente, marca: c.marca.slug, vista: fotos === "fotos" ? "fotos" : undefined })}
                    aria-current={activa ? "page" : undefined}
                    className={`-mb-px flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-4 uppercase no-underline ${
                      activa ? "border-[#b8894a] font-semibold text-marino" : "border-transparent text-suave hover:text-tinta"
                    }`}
                  >
                    <span>{c.marca.nombre}</span>
                    <span className="text-xs tabular-nums text-suave">{c.productos.length}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {catalogo.length === 1 && (
              <div className="flex flex-col gap-0.5">
                <h2 className="text-2xl font-semibold uppercase text-marino">{elegida.marca.nombre}</h2>
                <span className="text-sm text-suave">{elegida.productos.length} references</span>
              </div>
            )}

            <nav aria-label="View" className="inline-flex self-start rounded-xl bg-[#e3e8ee] p-1">
              {[
                { clave: "pedido", nombre: "Order" },
                { clave: "fotos", nombre: "Photos" },
              ].map((t) => (
                <Link
                  key={t.clave}
                  href={enlace({ distribuidor: deCliente, marca: elegida.marca.slug, vista: t.clave === "fotos" ? "fotos" : undefined })}
                  aria-current={fotos === t.clave ? "page" : undefined}
                  className={`rounded-lg px-5 py-2 font-semibold no-underline ${fotos === t.clave ? "bg-white text-tinta shadow-sm" : "text-suave"}`}
                >
                  {t.nombre}
                </Link>
              ))}
            </nav>

            {fotos === "fotos" ? (
              imagenes.fotos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#c5ced8] bg-white p-8 text-center text-suave">
                  No product photos for {elegida.marca.nombre} yet. They come from Marketing → Product Photos.
                </div>
              ) : (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
                  {imagenes.fotos.map((f) => {
                    const producto = productoDeFoto(f.titulo, elegida.productos);
                    return (
                      <li key={f.id} className="flex flex-col overflow-hidden rounded-xl border border-borde bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.miniatura} alt={producto?.descripcion ?? f.titulo} loading="lazy" className="aspect-square w-full bg-white object-contain p-2" />
                        <div className="flex flex-1 flex-col gap-1 border-t border-borde px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate text-xs" title={f.titulo}>{f.titulo}</span>
                            <a href={`/api/descargar/${encodeURIComponent(f.id)}?volver=/marketing`} className="shrink-0 text-xs font-semibold">Download</a>
                          </div>
                          {producto && (
                            <span className="line-clamp-2 text-xs text-suave" title={producto.descripcion}>
                              {producto.descripcion}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : !elegida.lista ? (
              <p className="rounded-lg bg-amber-50 p-4 text-amber-900">
                No price list assigned yet for {elegida.marca.nombre}.{" "}
                {interno ? <Link href="/admin/listas">Assign it in Administración → Listas de precios.</Link> : "Please contact your export manager."}
              </p>
            ) : elegida.productos.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-4 text-amber-900">Price list {elegida.lista.nombre} has no priced products.</p>
            ) : (
              <FormularioPedido
                key={`${distribuidorId}-${elegida.lista.id}`}
                distribuidorId={interno ? distribuidorId : null}
                nombreDistribuidor={interno ? nombreDistribuidor ?? null : null}
                marcaId={elegida.marca.id}
                marcaNombre={elegida.marca.nombre}
                listaNombre={elegida.lista.nombre}
                moneda={elegida.lista.moneda}
                logo={imagenes.logo}
                mostrarStock={interno}
                productos={elegida.productos.map((p) => ({ ...p, foto: fotoDeProducto(imagenes.fotos, p.ean, p.referencia) }))}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
