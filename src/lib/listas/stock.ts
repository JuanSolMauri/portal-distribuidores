/**
 * Lee el stock de una hoja de Excel: una fila de cabecera con una columna EAN y otra de stock
 * (STOCK, EXISTENCIAS, AVAILABLE…) y debajo una fila por producto.
 */
import type { Celda } from "./interpretar";

export interface StockLeido {
  hoja: string;
  /** EAN → unidades (si un EAN se repite, se suman). */
  stock: Map<string, number>;
  columnaStock: string | null;
}

const texto = (c: Celda) => (c == null ? "" : String(c).replace(/\s+/g, " ").trim());
const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

const esEan = (c: string) => /^(EAN|BARCODE|CODIGO DE BARRAS)/.test(c);
const esStock = (c: string) => /(STOCK|EXISTENCIA|DISPONIBLE|AVAILABLE|INVENTORY|INVENTARIO|ON HAND)/.test(c);

function leerEan(c: Celda): string | null {
  const s = typeof c === "number" ? Math.round(c).toString() : texto(c).replace(/\s/g, "");
  return /^\d{8,14}$/.test(s) ? s : null;
}

function leerUnidades(c: Celda): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? Math.round(c) : null;
  const s = texto(c).replace(/\./g, "").replace(",", ".");
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}

export function interpretarStock(hoja: string, filas: Celda[][]): StockLeido {
  const stock = new Map<string, number>();
  let colEan = -1;
  let colStock = -1;
  let columnaStock: string | null = null;
  for (const fila of filas) {
    const cabeceras = fila.map((c) => sinAcentos(texto(c)));
    const e = cabeceras.findIndex(esEan);
    const s = cabeceras.findIndex(esStock);
    if (e >= 0 && s >= 0) {
      colEan = e;
      colStock = s;
      columnaStock = texto(fila[s]);
      continue;
    }
    if (colEan < 0) continue;
    const ean = leerEan(fila[colEan] ?? null);
    const unidades = leerUnidades(fila[colStock] ?? null);
    if (!ean || unidades == null) continue;
    stock.set(ean, (stock.get(ean) ?? 0) + unidades);
  }
  return { hoja, stock, columnaStock };
}
