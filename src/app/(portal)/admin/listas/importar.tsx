"use client";

import { useState, useTransition } from "react";
import type { Marca } from "@/lib/types";
import { dinero } from "@/lib/formato";
import { guardarLista, previsualizar, type VistaPrevia } from "./acciones";

const campo = "h-11 rounded-lg border border-borde bg-white px-3 text-tinta";
const boton = "h-11 rounded-lg bg-acento px-5 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50";

interface Props {
  archivos: { id: string; titulo: string; donde: string; categoria: string }[];
  marcas: Marca[];
  demo: boolean;
}

/** Paso 1: elegir el Excel. Paso 2: ver qué se ha reconocido. Paso 3: guardarlo como lista de una marca. */
export function ImportarLista({ archivos, marcas, demo }: Props) {
  const [material, setMaterial] = useState("");
  const [vista, setVista] = useState<VistaPrevia | null>(null);
  const [hoja, setHoja] = useState("");
  const [leyendo, iniciar] = useTransition();

  const leer = () => {
    setVista(null);
    iniciar(async () => {
      const r = await previsualizar(material);
      setVista(r);
      const mejor = [...(r.hojas ?? [])].sort((a, b) => b.productos - a.productos)[0];
      setHoja(mejor?.hoja ?? "");
    });
  };
  const elegida = vista?.hojas?.find((h) => h.hoja === hoja);
  const marcaSugerida =
    vista?.marcaId ??
    marcas.find((m) => vista?.titulo?.toLowerCase().includes(m.nombre.toLowerCase()) || vista?.titulo?.toLowerCase().includes(m.slug.split("-")[0]))?.id ??
    "";
  const nombreSugerido = (vista?.titulo ?? "").replace(/export|price ?list|[_-]+/gi, " ").replace(/\s+/g, " ").trim();

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-borde bg-white p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Importar una lista de precios</h2>
        <p className="text-sm text-suave">
          Elige el Excel (los de las carpetas «Lista de precios» salen primero). Si no aparece, sincroniza el Drive o súbelo en «Archivos».
          Se reconocen las columnas EAN, REF, DESCRIPTION, RRP y EXPORT/EXW PRICE, y los títulos de sección.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm text-suave">
          Archivo
          <select value={material} onChange={(e) => { setMaterial(e.target.value); setVista(null); }} className={campo}>
            <option value="">Elige un Excel…</option>
            {archivos.map((a) => (
              <option key={a.id} value={a.id}>{a.titulo}{a.donde ? ` · ${a.donde}` : ""}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={leer} disabled={!material || leyendo} className={boton}>
          {leyendo ? "Leyendo…" : "Leer el archivo"}
        </button>
      </div>
      {archivos.length === 0 && <p className="text-sm text-suave">Todavía no hay ningún Excel en el portal.</p>}
      {vista?.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{vista.error}</p>}

      {vista?.hojas && (
        <form action={guardarLista} className="flex flex-col gap-4 border-t border-borde pt-4">
          <input type="hidden" name="material" value={material} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm text-suave">Hoja del Excel</legend>
            {vista.hojas.map((h) => (
              <label key={h.hoja} className="flex min-h-9 items-center gap-2">
                <input type="radio" name="hoja" value={h.hoja} checked={hoja === h.hoja} onChange={() => setHoja(h.hoja)} className="size-4" />
                <span><strong>{h.hoja}</strong>: {h.productos} productos con precio{h.omitidos ? `, ${h.omitidos} sin precio (no se podrán pedir)` : ""}</span>
              </label>
            ))}
          </fieldset>

          {elegida && elegida.productos > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-suave">
                Columnas: {elegida.columnas.join(", ")}.{elegida.secciones.length ? ` Secciones: ${elegida.secciones.join(" · ")}.` : ""}
              </p>
              <div className="overflow-x-auto rounded-lg border border-borde">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-[#f8fafb] text-left text-xs text-suave">
                    <tr><th className="px-3 py-2">Sección</th><th className="px-3 py-2">EAN / Ref.</th><th className="px-3 py-2">Descripción</th><th className="px-3 py-2 text-right">PVP</th><th className="px-3 py-2 text-right">Precio</th></tr>
                  </thead>
                  <tbody>
                    {elegida.muestra.map((p, i) => (
                      <tr key={i} className="border-t border-borde">
                        <td className="px-3 py-1.5 text-suave">{p.seccion}</td>
                        <td className="px-3 py-1.5 tabular-nums">{p.ean ?? "—"}{p.referencia ? ` · ${p.referencia}` : ""}</td>
                        <td className="px-3 py-1.5">{p.descripcion}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{dinero(p.pvp)}</td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{dinero(p.precio)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-suave">Primeras {elegida.muestra.length} de {elegida.productos}. Comprueba que los precios son los correctos antes de guardar.</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
            <label className="flex flex-col gap-1.5 text-sm text-suave">
              Marca
              <select name="marca" defaultValue={marcaSugerida} key={marcaSugerida} required className={campo}>
                <option value="">Elige…</option>
                {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm text-suave">
              Nombre de la lista (si ya existe, se sustituye)
              <input name="nombre" defaultValue={nombreSugerido} key={nombreSugerido} required maxLength={120} placeholder="p. ej. Sergio Tacchini EU 2026" className={campo} />
            </label>
            <button disabled={demo || !elegida?.productos} className={boton}>Guardar lista</button>
          </div>
        </form>
      )}
    </div>
  );
}
