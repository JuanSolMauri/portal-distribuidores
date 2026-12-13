/**
 * Lee una lista de precios a partir de las filas de una hoja de Excel.
 *
 * Las listas de exportación no tienen un formato fijo, pero todas siguen el mismo patrón:
 *   - Filas de título de sección ("I LOVE ITALY", "POS MATERIALS"…), con un solo texto.
 *   - Una fila de cabecera con al menos EAN y una columna de precio (EXW PRICE, EXPORT PRICE…).
 *   - Las filas de producto debajo, hasta la siguiente sección, cabecera o fila TOTAL.
 * Las filas sin precio (testers "- €", "NFS"…) no se pueden pedir y se cuentan como omitidas.
 */

export type Celda = string | number | null;

export interface ProductoLeido {
  seccion: string;
  referencia: string | null;
  ean: string | null;
  descripcion: string;
  formato: string | null;
  caja: number | null;
  precio: number;
  pvp: number | null;
}

export interface HojaLeida {
  hoja: string;
  productos: ProductoLeido[];
  secciones: string[];
  /** Filas de producto sin precio válido. */
  omitidos: number;
  /** Columnas reconocidas en la primera cabecera, para enseñarlas en la vista previa. */
  columnas: string[];
}

type Campo = "ean" | "referencia" | "descripcion" | "formato" | "caja" | "precio" | "pvp";

const texto = (c: Celda): string => (c == null ? "" : String(c).replace(/\s+/g, " ").trim());

const quitarAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Qué es cada cabecera. El orden importa: "QTY MINIMUM" es caja; "QTY" a secas es la columna de pedir. */
function campoDe(cabecera: string): Campo | "ignorar" | null {
  const c = quitarAcentos(cabecera).toUpperCase();
  if (!c) return null;
  if (/^EAN|BARCODE|CODIGO DE BARRAS/.test(c)) return "ean";
  if (/^(REF|CODE|CODIGO|SKU|ARTICULO|ITEM)/.test(c)) return "referencia";
  if (/(EXW|EX ?WORKS|EXPORT PRICE|WHOLESALE|NET PRICE|PRECIO|PRICE EXW|DISTRIBUTOR PRICE)/.test(c)) return "precio";
  if (/(RRP|RETAIL|PVP|SUGGESTED)/.test(c)) return "pvp";
  if (/(QTY MIN|MINIMUM|BOX|CAJA|UNITS PER|PACK)/.test(c)) return "caja";
  if (/^(ML|GR|VOLUME|VOLUMEN|SIZE|FORMAT|CONTENT|QTY ?\/ ?ML)/.test(c)) return "formato";
  if (/^(QTY|QUANTITY|CANTIDAD|UNIDADES|TOTAL|SUBTOTAL)\b/.test(c)) return "ignorar";
  if (/(DESCRIPTION|DESCRIPCION|PRODUCT|PRODUCTO|NAME|NOMBRE)/.test(c)) return "descripcion";
  return null;
}

interface Cabecera {
  columnas: Partial<Record<Campo, number>>;
  /** Columnas donde buscar la descripción, por orden de preferencia. */
  descripcionCandidatas: number[];
  /** Si la columna de descripción no tiene un nombre reconocible, ese texto es el nombre de la sección. */
  seccion: string | null;
  cajaPorDefecto: number | null;
}

function leerCabecera(fila: Celda[]): Cabecera | null {
  const columnas: Partial<Record<Campo, number>> = {};
  const sinNombre: number[] = [];
  fila.forEach((c, i) => {
    const t = texto(c);
    if (!t) return;
    const campo = campoDe(t);
    if (campo === "ignorar") return;
    if (campo == null) sinNombre.push(i);
    else if (columnas[campo] === undefined) columnas[campo] = i;
  });
  if (columnas.ean === undefined || columnas.precio === undefined) return null;

  let seccion: string | null = null;
  let descripcionCandidatas: number[] = [];
  if (columnas.descripcion === undefined) {
    // P. ej. House of Helios: "Full size 100ml | ML | QTY MINIMUM… | EAN | EXW PRICE | RRP".
    // La descripción está en alguna columna sin nombre a la izquierda de las reconocidas;
    // primero la que tiene texto en la cabecera (que además es el nombre de la sección).
    const usadas = new Set(Object.values(columnas));
    const primeraUsada = Math.min(...usadas);
    const libres = Array.from({ length: primeraUsada }, (_, i) => i).filter((i) => !usadas.has(i));
    descripcionCandidatas = [...libres.filter((i) => texto(fila[i])), ...libres.filter((i) => !texto(fila[i]))];
    if (!descripcionCandidatas.length) descripcionCandidatas = sinNombre;
    if (!descripcionCandidatas.length) return null;
    seccion = texto(fila[descripcionCandidatas[0]]) || null;
  } else {
    // P. ej. Olevi: "POS MATERIALS | ML / GR | …": el nombre de la columna es la sección.
    descripcionCandidatas = [columnas.descripcion];
    const t = texto(fila[columnas.descripcion]);
    if (!/(DESCRIPTION|DESCRIPCION|NAME|NOMBRE)/i.test(quitarAcentos(t)) && !/^PRODUCTS?$/i.test(t)) seccion = t;
  }
  const textoCaja = columnas.caja !== undefined ? texto(fila[columnas.caja]) : "";
  const m = textoCaja.match(/=\s*(\d+)/);
  return { columnas, descripcionCandidatas, seccion, cajaPorDefecto: m ? Number(m[1]) : null };
}

/** "6,00€" · "39.00 €" · "1.234,50" · 47.5 → número. "- €", "NFS", "" → null. */
export function leerPrecio(c: Celda): number | null {
  if (typeof c === "number") return Number.isFinite(c) && c > 0 ? Math.round(c * 100) / 100 : null;
  let t = texto(c).replace(/[€$£\s]|EUR|USD/gi, "");
  if (!t || !/\d/.test(t)) return null;
  if (t.includes(",") && t.includes(".")) {
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (t.includes(",")) {
    t = t.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? Math.round(n * 100) / 100 : null;
}

function leerEan(c: Celda): string | null {
  const t = typeof c === "number" ? Math.round(c).toString() : texto(c).replace(/\s/g, "");
  return /^\d{8,14}$/.test(t) ? t : null;
}

function leerEntero(c: Celda): number | null {
  const n = typeof c === "number" ? c : Number(texto(c));
  return Number.isInteger(n) && n > 0 && n < 100000 ? n : null;
}

const vacia = (fila: Celda[]) => fila.every((c) => texto(c) === "");
const rellenas = (fila: Celda[]) => fila.filter((c) => texto(c) !== "");

export function interpretarHoja(hoja: string, filas: Celda[][]): HojaLeida {
  const productos: ProductoLeido[] = [];
  const secciones: string[] = [];
  let omitidos = 0;
  let cabecera: Cabecera | null = null;
  let seccion = "";
  let primeraCabecera: Cabecera | null = null;

  for (const fila of filas) {
    if (vacia(fila)) continue;

    const nueva = leerCabecera(fila);
    if (nueva) {
      cabecera = nueva;
      primeraCabecera ??= nueva;
      if (nueva.seccion) seccion = nueva.seccion;
      continue;
    }

    const celdas = rellenas(fila);
    // Una sola celda con texto: título de sección (antes o después de una cabecera).
    if (celdas.length === 1 && typeof celdas[0] === "string" && leerPrecio(celdas[0]) == null) {
      // Los títulos del documento ("Export Price List 2026", "Version: June") no son secciones.
      seccion = /PRICE ?LIST|ORDER FORM|^VERSION|LISTA DE PRECIOS|TARIFA/i.test(texto(celdas[0])) ? "" : texto(celdas[0]);
      continue;
    }
    if (!cabecera) continue;

    const col = cabecera.columnas;
    const valor = (campo: Campo) => (col[campo] === undefined ? null : fila[col[campo]!] ?? null);
    const descripcion = cabecera.descripcionCandidatas.map((i) => texto(fila[i] ?? null)).find(Boolean) ?? "";
    if (/^(SUB)?TOTAL\b/i.test(descripcion) || /^(SUB)?TOTAL\b/i.test(texto(celdas[0]))) {
      cabecera = null; // fin del bloque: lo que sigue son totales del formulario
      continue;
    }
    if (!descripcion) continue;

    const precio = leerPrecio(valor("precio"));
    if (precio == null) {
      omitidos++;
      continue;
    }
    const referencia = texto(valor("referencia"));
    const formato = texto(valor("formato"));
    if (seccion && !secciones.includes(seccion)) secciones.push(seccion);
    productos.push({
      seccion,
      referencia: referencia && referencia !== "-" ? referencia.slice(0, 60) : null,
      ean: leerEan(valor("ean")),
      descripcion: descripcion.slice(0, 300),
      formato: formato && formato !== "-" ? formato.slice(0, 40) : null,
      caja: leerEntero(valor("caja")) ?? cabecera.cajaPorDefecto,
      precio,
      pvp: leerPrecio(valor("pvp")),
    });
  }

  const nombres: Record<Campo, string> = {
    ean: "EAN", referencia: "Referencia", descripcion: "Descripción", formato: "Formato",
    caja: "Unidades por caja", precio: "Precio", pvp: "PVP",
  };
  const columnas = primeraCabecera
    ? (["descripcion", ...Object.keys(primeraCabecera.columnas)] as Campo[])
        .filter((c, i, a) => a.indexOf(c) === i)
        .map((c) => nombres[c])
    : [];
  return { hoja, productos, secciones, omitidos, columnas };
}
