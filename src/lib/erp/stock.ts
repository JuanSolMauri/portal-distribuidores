/** Convierte TstockJoan.dbf (CODI → STOCK) y tmatpr.dbf (CODI → BARRES) en stock por EAN. Sin dependencias. */
import type { FilaDbf } from "./dbf";

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export interface StockErp {
  /** EAN → unidades. */
  porEan: Map<string, number>;
  /** Artículos de tmatpr con stock pero sin EAN (no se pueden casar con las listas de precios). */
  sinEan: number;
}

/**
 * @param stock filas de TstockJoan.dbf (CODI, STOCK).
 * @param productos filas de tmatpr.dbf (CODI, BARRES) del ERP del portal: solo cuentan sus artículos.
 */
export function prepararStock(stock: FilaDbf[], productos: FilaDbf[]): StockErp {
  const ean = new Map<string, string | null>();
  for (const p of productos) {
    const codi = txt(p.CODI).toUpperCase();
    const barres = txt(p.BARRES).replace(/\s/g, "");
    if (codi && !ean.get(codi)) ean.set(codi, /^[0-9]{8,14}$/.test(barres) ? barres : null);
  }
  const porEan = new Map<string, number>();
  let sinEan = 0;
  for (const s of stock) {
    const codi = txt(s.CODI).toUpperCase();
    if (!codi) continue;
    const unidades = Math.round(num(s.STOCK));
    if (!ean.has(codi)) continue; // artículo de otra empresa
    const e = ean.get(codi);
    if (!e) {
      if (unidades) sinEan++;
      continue;
    }
    porEan.set(e, (porEan.get(e) ?? 0) + unidades);
  }
  return { porEan, sinEan };
}

/** Posibles nombres del campo de descripción en tmatpr.dbf (el ERP usa DESCRIPCIO en tlinfac). */
const CAMPOS_DESCRIPCION = ["DESCRIPCIO", "DESCRIPCION", "DESCRIP", "DESCRI", "NOMBRE", "NOM"];

/** EAN → descripción de cada artículo de tmatpr.dbf (BARRES + DESCRIPCIO). */
export function descripcionesProductos(productos: FilaDbf[]): { ean: string; codigo: string | null; descripcion: string }[] {
  const salida = new Map<string, { ean: string; codigo: string | null; descripcion: string }>();
  for (const p of productos) {
    if (p.ACT === false) continue;
    const ean = txt(p.BARRES).replace(/\s/g, "");
    if (!/^[0-9]{8,14}$/.test(ean) || salida.has(ean)) continue;
    const campo = CAMPOS_DESCRIPCION.find((c) => txt(p[c]));
    if (!campo) continue;
    salida.set(ean, { ean, codigo: txt(p.CODI) || null, descripcion: txt(p[campo]).replace(/\s+/g, " ") });
  }
  return [...salida.values()];
}
