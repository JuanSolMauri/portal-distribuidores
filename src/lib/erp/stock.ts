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
