"use client";

import { useMemo, useState, useTransition } from "react";
import type { ProductoLista } from "@/lib/data/pedidos";
import { dinero } from "@/lib/formato";
import { enviarPedido } from "./acciones";

type Producto = ProductoLista & { foto: string | null };

interface Props {
  distribuidorId: string | null;
  /** Solo para el equipo interno: a nombre de quién queda el pedido. */
  nombreDistribuidor: string | null;
  marcaId: string;
  marcaNombre: string;
  listaNombre: string;
  moneda: string;
  logo: string | null;
  /** El stock solo se enseña al equipo interno. */
  mostrarStock: boolean;
  productos: Producto[];
}

/** Pedido por líneas, agrupado por secciones de la lista de precios, como en el portal de Danbel. */
export function FormularioPedido({ distribuidorId, nombreDistribuidor, marcaId, marcaNombre, listaNombre, moneda, logo, mostrarStock, productos }: Props) {
  const [unidades, setUnidades] = useState<Record<string, number>>({});
  const [busqueda, setBusqueda] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const secciones = useMemo(() => {
    const q = busqueda.trim().toLocaleLowerCase();
    const grupos = new Map<string, Producto[]>();
    for (const p of productos) {
      if (q && !`${p.referencia ?? ""} ${p.ean ?? ""} ${p.descripcion}`.toLocaleLowerCase().includes(q)) continue;
      const nombre = p.seccion || "Products";
      grupos.set(nombre, [...(grupos.get(nombre) ?? []), p]);
    }
    return [...grupos.entries()];
  }, [productos, busqueda]);

  const lineas = productos.filter((p) => (unidades[p.id] ?? 0) > 0);
  const total = lineas.reduce((s, p) => s + Math.round(p.precio * unidades[p.id] * 100) / 100, 0);
  const totalUnidades = lineas.reduce((s, p) => s + unidades[p.id], 0);
  const conCaja = productos.some((p) => p.caja);
  const conFormato = productos.some((p) => p.formato);

  const cambiar = (id: string, valor: string) => {
    const n = Math.floor(Number(valor));
    setUnidades((u) => ({ ...u, [id]: Number.isFinite(n) ? Math.min(100000, Math.max(0, n)) : 0 }));
  };

  const enviar = () => {
    setError(null);
    iniciar(async () => {
      const r = await enviarPedido({
        distribuidorId,
        marcaId,
        lineas: lineas.map((p) => ({ producto: p.id, unidades: unidades[p.id] })),
        observaciones,
      });
      if (r?.error) setError(r.error);
    });
  };

  return (
    <section aria-label={`Order ${marcaNombre}`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-xl border border-borde bg-[#f8fafb] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt={marcaNombre} className="h-20 w-auto max-w-[220px] self-start rounded border border-borde bg-white object-contain p-2" />
            )}
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#b8894a]">{listaNombre}</p>
            <h3 className="text-2xl font-semibold text-marino">Order by lines</h3>
            <p className="text-sm text-suave">
              Prices from {nombreDistribuidor ? `${nombreDistribuidor}'s` : "your"} price list, excluding taxes. Enter the units on each line.
            </p>
          </div>
          <strong className="text-xl tabular-nums text-marino">
            {lineas.length} {lineas.length === 1 ? "product" : "products"} · {dinero(total, moneda)}
          </strong>
        </div>
        <label className="flex flex-col gap-1 text-sm text-suave">
          <span className="sr-only">Search</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Search product, reference or EAN…"
            className="h-11 w-full max-w-md rounded-lg border border-borde bg-white px-3 text-tinta"
          />
        </label>
      </div>

      {secciones.length === 0 && <p className="rounded-lg bg-white p-4 text-suave">No products match your search.</p>}

      {secciones.map(([nombre, lista]) => (
        <div key={nombre} className="overflow-hidden rounded-xl border border-borde bg-white">
          <div className="flex items-center justify-between bg-marino px-5 py-3 text-white">
            <h4 className="text-lg font-semibold uppercase">{nombre}</h4>
            <span className="text-xs text-[#d9b98a]">{lista.length} references</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] table-fixed text-sm">
              <colgroup>
                <col className="w-[150px]" />
                <col />
                {conFormato && <col className="w-[90px]" />}
                {conCaja && <col className="w-[60px]" />}
                <col className="w-[90px]" />
                <col className="w-[90px]" />
                {mostrarStock && <col className="w-[80px]" />}
                <col className="w-[120px]" />
                <col className="w-[110px]" />
              </colgroup>
              <thead className="bg-[#e9edf1] text-left text-xs font-semibold text-marino">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">EAN / Ref.</th>
                  <th scope="col" className="px-2 py-2 font-medium">Description</th>
                  {conFormato && <th scope="col" className="px-2 py-2 font-medium">Size</th>}
                  {conCaja && <th scope="col" className="px-2 py-2 text-right font-medium">Box</th>}
                  <th scope="col" className="px-2 py-2 text-right font-medium">RRP</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Price</th>
                  {mostrarStock && <th scope="col" className="px-2 py-2 text-right font-medium">Stock</th>}
                  <th scope="col" className="px-2 py-2 text-right font-medium">Units</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => {
                  const u = unidades[p.id] ?? 0;
                  return (
                    <tr key={p.id} className={`border-t border-borde ${u > 0 ? "bg-acento-claro/40" : ""}`}>
                      <td className="px-4 py-2 align-middle tabular-nums">
                        {p.ean ?? "—"}
                        {p.referencia && <span className="block text-xs text-suave">{p.referencia}</span>}
                      </td>
                      <td className="px-2 py-2 align-middle">
                        <span className="flex items-center gap-3">
                          {p.foto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.foto} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded border border-borde bg-white object-contain" />
                          ) : null}
                          <span>{p.descripcion}</span>
                        </span>
                      </td>
                      {conFormato && <td className="px-2 py-2 align-middle text-suave">{p.formato ?? ""}</td>}
                      {conCaja && <td className="px-2 py-2 text-right align-middle tabular-nums text-suave">{p.caja ?? ""}</td>}
                      <td className="px-2 py-2 text-right align-middle tabular-nums text-suave">{p.pvp == null ? "—" : dinero(p.pvp, moneda)}</td>
                      <td className="px-2 py-2 text-right align-middle font-semibold tabular-nums">{dinero(p.precio, moneda)}</td>
                      {mostrarStock && (
                        <td className={`px-2 py-2 text-right align-middle tabular-nums ${p.stock != null && u > p.stock ? "font-semibold text-red-700" : ""}`}>
                          {p.stock ?? "—"}
                        </td>
                      )}
                      <td className="px-2 py-1.5 text-right align-middle">
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          step={1}
                          inputMode="numeric"
                          value={u || ""}
                          placeholder="0"
                          onChange={(e) => cambiar(p.id, e.target.value)}
                          aria-label={`Units of ${p.descripcion}`}
                          className="h-9 w-24 rounded-md border border-borde px-2 text-right tabular-nums"
                        />
                        {p.caja && u > 0 && u % p.caja !== 0 && (
                          <span className="mt-1 block text-xs text-amber-800">Box of {p.caja}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right align-middle tabular-nums">{u ? dinero(Math.round(p.precio * u * 100) / 100, moneda) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="sticky bottom-0 flex flex-col gap-3 rounded-xl border border-borde bg-white p-4 shadow-[0_-4px_16px_rgba(18,38,58,0.08)]">
        <label className="flex flex-col gap-1 text-sm text-suave">
          Order notes
          <textarea
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Delivery, your PO number or other instructions…"
            className="rounded-lg border border-borde px-3 py-2 text-tinta"
          />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-sm text-suave">{lineas.length} products · {totalUnidades} units</span>
            <strong className="text-xl tabular-nums">Total {dinero(total, moneda)}</strong>
          </div>
          <button
            type="button"
            onClick={enviar}
            disabled={!lineas.length || enviando}
            className="h-11 rounded-lg bg-acento px-6 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50"
          >
            {enviando ? "Sending…" : "Send order"}
          </button>
        </div>
      </div>
    </section>
  );
}
