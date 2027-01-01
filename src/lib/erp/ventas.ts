/** Ventas por producto y mes a partir de las líneas de factura del ERP. Sin dependencias. */

type Celda = string | number | null;

export interface ProductoPlantilla {
  ean: string | null;
  referencia: string | null;
  descripcion: string;
  formato: string | null;
}

/** Un bloque del Excel de la carpeta Datos (p. ej. «CLUB FOR HER») con sus productos. */
export interface SeccionPlantilla {
  titulo: string;
  productos: ProductoPlantilla[];
}

/** Una línea de factura ya con su mes (1-12). */
export interface LineaVenta {
  mes: number;
  material: string;
  descripcion: string | null;
  cantidad: number;
  euros: number;
}

export interface FilaVentas extends ProductoPlantilla {
  meses: number[];
  total: number;
}

export interface SeccionVentas {
  titulo: string;
  filas: FilaVentas[];
}

export type Medida = "cantidad" | "euros";

/** Con qué empieza el código de los artículos de cada marca en el ERP. */
export const PREFIJO_MARCA: Record<string, string> = {
  "house-of-helios": "HH",
  olevi: "OL",
  "sergio-tacchini": "SRT",
};

export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
/** Pestaña con la suma de todas las marcas. */
export const TOTAL = "total";

interface Familia {
  slug: string;
  nombre: string;
}

/** Pestañas de Datos: las marcas que están en el ERP y el Total. */
export function familiasDatos(todas: Familia[]): { marcas: Familia[]; familias: Familia[] } {
  const marcas = todas.filter((m) => PREFIJO_MARCA[m.slug]).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return { marcas, familias: [...marcas, { slug: TOTAL, nombre: "Total" }] };
}

export const FUERA_DEL_EXCEL = "Otras referencias vendidas (no están en el Excel)";

const texto = (c: Celda | undefined) => (c == null ? "" : String(c).replace(/\s+/g, " ").trim());

/**
 * Lee los productos del Excel de Datos: cada bloque tiene una fila de título y debajo una cabecera
 * EAN | REF | DESCRIPTION | SIZE (en el primero, la fila del título lleva también los años).
 */
export function leerPlantilla(filas: Celda[][]): SeccionPlantilla[] {
  const secciones: SeccionPlantilla[] = [];
  let col: { ean: number; ref: number; desc: number; formato: number } | null = null;
  let anterior = "";
  for (const fila of filas) {
    const t = fila.map(texto);
    const mayus = t.map((x) => x.toUpperCase());
    const ean = mayus.indexOf("EAN");
    const desc = mayus.indexOf("DESCRIPTION");
    if (ean >= 0 && desc >= 0) {
      col = { ean, ref: mayus.indexOf("REF"), desc, formato: mayus.indexOf("SIZE") };
      secciones.push({ titulo: anterior, productos: [] });
      continue;
    }
    if (col && t[col.desc]) {
      secciones[secciones.length - 1].productos.push({
        ean: t[col.ean] || null,
        referencia: t[col.ref]?.toUpperCase() || null,
        descripcion: t[col.desc],
        formato: t[col.formato] || null,
      });
    }
    anterior = t.find(Boolean) ?? anterior;
  }
  return secciones.filter((s) => s.productos.length);
}

const redondear = (n: number) => Math.round(n * 100) / 100;

function sumarPorMaterial(lineas: LineaVenta[], medida: Medida) {
  const porMaterial = new Map<string, { meses: number[]; descripcion: string | null }>();
  for (const l of lineas) {
    let m = porMaterial.get(l.material);
    if (!m) porMaterial.set(l.material, (m = { meses: Array(12).fill(0), descripcion: null }));
    m.meses[l.mes - 1] += medida === "cantidad" ? l.cantidad : l.euros;
    m.descripcion ??= l.descripcion;
  }
  return porMaterial;
}

export function sumarMeses(filas: { meses: number[] }[]): number[] {
  return Array.from({ length: 12 }, (_, i) => redondear(filas.reduce((s, f) => s + f.meses[i], 0)));
}

export const suma = (meses: number[]) => redondear(meses.reduce((s, n) => s + n, 0));

/**
 * Coloca las ventas en las filas del Excel. Se casa por referencia; los productos sin referencia, por su
 * EAN en el ERP. Cada artículo cuenta una sola vez aunque el Excel repita un EAN. Lo vendido que no está
 * en el Excel va al final, para que el total cuadre con las facturas.
 */
export function repartirVentas(
  lineas: LineaVenta[],
  medida: Medida,
  plantilla: SeccionPlantilla[],
  codigoPorEan: Map<string, string>,
): SeccionVentas[] {
  const porMaterial = sumarPorMaterial(lineas, medida);
  const pendientes = new Set(porMaterial.keys());
  const enExcel = new Set(plantilla.flatMap((s) => s.productos.map((p) => p.referencia)));

  const secciones: SeccionVentas[] = plantilla.map((s) => ({
    titulo: s.titulo,
    filas: s.productos.map((p) => {
      const porEan = !p.referencia && p.ean ? codigoPorEan.get(p.ean) : undefined;
      const material = p.referencia ?? (porEan && !enExcel.has(porEan) ? porEan : null);
      const venta = material && pendientes.delete(material) ? porMaterial.get(material)! : null;
      const meses = (venta?.meses ?? Array<number>(12).fill(0)).map(redondear);
      return { ...p, referencia: material, meses, total: suma(meses) };
    }),
  }));

  if (pendientes.size) {
    const eanDe = new Map([...codigoPorEan].map(([ean, codigo]) => [codigo, ean]));
    secciones.push({
      titulo: plantilla.length ? FUERA_DEL_EXCEL : "Productos vendidos",
      filas: [...pendientes].sort().map((material) => {
        const { meses: m, descripcion } = porMaterial.get(material)!;
        const meses = m.map(redondear);
        return { ean: eanDe.get(material) ?? null, referencia: material, descripcion: descripcion ?? material, formato: null, meses, total: suma(meses) };
      }),
    });
  }
  return secciones;
}

/** Una fila por marca con sus ventas de cada mes. */
export function totalesPorMarca(ventas: Record<string, LineaVenta[]>, marcas: Familia[], medida: Medida) {
  return marcas.map((m) => {
    const meses = sumarMeses(repartirVentas(ventas[m.slug], medida, [], new Map()).flatMap((s) => s.filas));
    return { slug: m.slug, nombre: m.nombre, meses, total: suma(meses) };
  });
}
