"use client";

import { useMemo, useState, useTransition } from "react";
import type { ProductoLista } from "@/lib/data/pedidos";
import { dinero } from "@/lib/formato";
import { enviarPedido } from "./acciones";

interface Props {
  distribuidorId: string | null;
  marcaId: string;
  marcaNombre: string;
  listaNombre: string;
  moneda: string;
  productos: ProductoLista[];
}

/** Pedido por líneas, agrupado por secciones de la lista de precios, como en el portal de Danbel. */
export function FormularioPedido({ distribuidorId, marcaId, marcaNombre, listaNombre, moneda, productos }: Props) {
  const [unidades, setUnidades] = useState<Record<string, number>>({});
  const [busqueda, setBusqueda] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const secciones = useMemo(() => {
    const q = busqueda.trim().toLocaleLowerCase("es");
    const grupos = new Map<string, ProductoLista[]>();
    for (const p of productos) {
      if (q && !`${p.referencia ?? ""} ${p.ean ?? ""} ${p.descripcion}`.toLocaleLowerCase("es").includes(q)) continue;
      const nombre = p.seccion || "Productos";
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
    <section aria-label={`Pedido ${marcaNombre}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-acento">{listaNombre}</p>
          <h2 className="text-lg font-semibold">Pedido por líneas · {marcaNombre}</h2>
          <p className="text-sm text-suave">Indica las unidades en cada línea. Los precios son los de tu lista, sin impuestos.</p>
        </div>
        <label className="flex flex-col gap-1 text-sm text-suave">
          Buscar
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Referencia, EAN o nombre"
            className="h-10 w-72 max-w-full rounded-lg border border-borde bg-white px-3 text-tinta"
          />
        </label>
      </div>

      {secciones.length === 0 && <p className="rounded-lg bg-white p-4 text-suave">No hay productos que coincidan con la búsqueda.</p>}

      {secciones.map(([nombre, lista]) => (
        <div key={nombre} className="overflow-hidden rounded-xl border border-borde bg-white">
          <div className="flex items-center justify-between border-b border-borde bg-[#f8fafb] px-4 py-2.5">
            <h3 className="font-semibold">{nombre}</h3>
            <span className="text-xs text-suave">{lista.length} referencias</span>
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
                <col className="w-[120px]" />
                <col className="w-[110px]" />
              </colgroup>
              <thead className="text-left text-xs text-suave">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">EAN / Ref.</th>
                  <th scope="col" className="px-2 py-2 font-medium">Descripción</th>
                  {conFormato && <th scope="col" className="px-2 py-2 font-medium">Formato</th>}
                  {conCaja && <th scope="col" className="px-2 py-2 text-right font-medium">Caja</th>}
                  <th scope="col" className="px-2 py-2 text-right font-medium">PVP</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Precio</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Unidades</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => {
                  const u = unidades[p.id] ?? 0;
                  return (
                    <tr key={p.id} className={`border-t border-borde ${u > 0 ? "bg-acento-claro/40" : ""}`}>
                      <td className="px-4 py-2 align-top tabular-nums">
                        {p.ean ?? "—"}
                        {p.referencia && <span className="block text-xs text-suave">{p.referencia}</span>}
                      </td>
                      <td className="px-2 py-2 align-top">{p.descripcion}</td>
                      {conFormato && <td className="px-2 py-2 align-top text-suave">{p.formato ?? ""}</td>}
                      {conCaja && <td className="px-2 py-2 text-right align-top tabular-nums text-suave">{p.caja ?? ""}</td>}
                      <td className="px-2 py-2 text-right align-top tabular-nums text-suave">{p.pvp == null ? "—" : dinero(p.pvp, moneda)}</td>
                      <td className="px-2 py-2 text-right align-top font-semibold tabular-nums">{dinero(p.precio, moneda)}</td>
                      <td className="px-2 py-1.5 text-right align-top">
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          step={1}
                          inputMode="numeric"
                          value={u || ""}
                          placeholder="0"
                          onChange={(e) => cambiar(p.id, e.target.value)}
                          aria-label={`Unidades de ${p.descripcion}`}
                          className="h-9 w-24 rounded-md border border-borde px-2 text-right tabular-nums"
                        />
                        {p.caja && u > 0 && u % p.caja !== 0 && (
                          <span className="mt-1 block text-xs text-amber-800">Caja de {p.caja}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right align-top tabular-nums">{u ? dinero(Math.round(p.precio * u * 100) / 100, moneda) : ""}</td>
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
          Observaciones para el pedido
          <textarea
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Entrega, referencia interna u otras indicaciones…"
            className="rounded-lg border border-borde px-3 py-2 text-tinta"
          />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-sm text-suave">{lineas.length} productos · {totalUnidades} unidades</span>
            <strong className="text-xl tabular-nums">Total {dinero(total, moneda)}</strong>
          </div>
          <button
            type="button"
            onClick={enviar}
            disabled={!lineas.length || enviando}
            className="h-11 rounded-lg bg-acento px-6 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50"
          >
            {enviando ? "Enviando…" : "Enviar pedido"}
          </button>
        </div>
      </div>
    </section>
  );
}
