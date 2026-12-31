import "server-only";
import { unstable_cache } from "next/cache";
import { modoDemo } from "@/lib/config";
import { CARPETA, configuracionDrive, descargar, listarCarpeta } from "@/lib/drive";
import { leerPlantilla, PREFIJO_MARCA, type LineaVenta, type SeccionPlantilla } from "@/lib/erp/ventas";
import { normalizar } from "@/lib/formato";
import { leerFilasExcel } from "@/lib/listas/excel";
import { crearClienteServidor } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Cliente del Drive con los Excel de ventas: Clientes/Olevi Biotech/<Marca>/Datos. */
const CLIENTE_DATOS = "Olevi Biotech";

const PAGINA = 1000; // máximo de filas por petición en Supabase

async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const salida: T[] = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await pedir(i, i + PAGINA - 1);
    if (error) throw new Error(error.message);
    const filas = (data ?? []) as T[];
    salida.push(...filas);
    if (filas.length < PAGINA) return salida;
  }
}

/** Años con facturas, del más reciente al más antiguo. */
export async function anosConFacturas(): Promise<number[]> {
  if (modoDemo) return [2026];
  const supabase = await crearClienteServidor();
  const filas = await todas<{ fecha: string }>((a, b) =>
    supabase.from("facturas").select("fecha").not("fecha", "is", null).order("id").range(a, b),
  );
  return [...new Set(filas.map((f) => Number(f.fecha.slice(0, 4))))].sort((a, b) => b - a);
}

/** Líneas facturadas en un año, por marca (slug). Los portes, comisiones y otros cargos no son de ninguna marca. */
export async function ventasDelAno(ano: number): Promise<Record<string, LineaVenta[]>> {
  const salida: Record<string, LineaVenta[]> = Object.fromEntries(Object.keys(PREFIJO_MARCA).map((s) => [s, []]));
  if (modoDemo) {
    salida["sergio-tacchini"] = DEMO;
    return salida;
  }
  const supabase = await crearClienteServidor();
  const [facturas, lineas] = await Promise.all([facturasDelAno(supabase, ano), lineasDelAno(supabase, ano)]);

  // Descuento de cabecera (p. ej. pedidos web): la base es menor que la suma de líneas y se reparte entre ellas.
  const sumas = new Map<string, number>();
  for (const l of lineas) sumas.set(l.factura_id, (sumas.get(l.factura_id) ?? 0) + Number(l.total));
  const cabecera = new Map(
    facturas.map((f) => {
      const suma = sumas.get(f.id) ?? 0;
      const base = Number(f.base);
      return [f.id, { mes: Number(f.fecha.slice(5, 7)), factor: base > 0 && suma > base ? base / suma : 1 }];
    }),
  );

  for (const l of lineas) {
    const material = (l.material ?? "").toUpperCase();
    const marca = Object.keys(PREFIJO_MARCA).find((s) => material.startsWith(PREFIJO_MARCA[s]));
    const f = cabecera.get(l.factura_id);
    if (!marca || !f) continue;
    salida[marca].push({
      mes: f.mes,
      material,
      descripcion: l.descripcion,
      cantidad: Number(l.cantidad),
      euros: Number(l.total) * f.factor,
    });
  }
  return salida;
}

function facturasDelAno(supabase: Supabase, ano: number) {
  return todas<{ id: string; fecha: string; base: number | string }>((a, b) =>
    supabase.from("facturas").select("id, fecha, base").gte("fecha", `${ano}-01-01`).lte("fecha", `${ano}-12-31`).order("id").range(a, b),
  );
}

function lineasDelAno(supabase: Supabase, ano: number) {
  return todas<{ factura_id: string; material: string | null; descripcion: string | null; cantidad: number | string; total: number | string }>((a, b) =>
    supabase
      .from("factura_lineas")
      .select("factura_id, material, descripcion, cantidad, total, facturas!inner(fecha)")
      .gte("facturas.fecha", `${ano}-01-01`)
      .lte("facturas.fecha", `${ano}-12-31`)
      .order("factura_id")
      .order("linea")
      .range(a, b),
  );
}

/** EAN → código del ERP, para los productos del Excel que no llevan referencia. */
export async function codigosPorEan(): Promise<Map<string, string>> {
  if (modoDemo) return new Map();
  const supabase = await crearClienteServidor();
  const filas = await todas<{ ean: string; codigo: string | null }>((a, b) =>
    supabase.from("productos_erp").select("ean, codigo").order("ean").range(a, b),
  );
  return new Map(filas.filter((f) => f.codigo).map((f) => [f.ean, f.codigo!.toUpperCase()]));
}

export interface ExcelDatos {
  archivo: string | null;
  secciones: SeccionPlantilla[];
}

const leerExcelDatos = unstable_cache(
  async (marca: string): Promise<ExcelDatos> => {
    const cfg = configuracionDrive();
    if (!cfg.ok) throw new Error(`Falta configurar en Vercel: ${cfg.falta.join(", ")}.`);
    let id = cfg.raiz;
    for (const nombre of ["Clientes", CLIENTE_DATOS, marca, "Datos"]) {
      const hijo = (await listarCarpeta(id)).find((h) => h.mimeType === CARPETA && normalizar(h.name) === normalizar(nombre));
      if (!hijo) return { archivo: null, secciones: [] };
      id = hijo.id;
    }
    const excel = (await listarCarpeta(id))
      .filter((a) => /\.xlsx$/i.test(a.name) && !a.name.startsWith("~$"))
      .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))[0];
    if (!excel) return { archivo: null, secciones: [] };
    const hojas = await leerFilasExcel((await descargar(excel.id, excel.mimeType)).datos);
    const secciones = hojas.map((h) => leerPlantilla(h.filas)).find((s) => s.length) ?? [];
    return { archivo: excel.name, secciones };
  },
  ["excel-datos"],
  { revalidate: 600 },
);

/** Productos y bloques del Excel de la carpeta Datos de la marca (se vuelve a leer cada 10 minutos). */
export async function excelDatos(marca: string): Promise<ExcelDatos & { error?: string }> {
  if (modoDemo) return marca === "Sergio Tacchini" ? DEMO_EXCEL : { archivo: null, secciones: [] };
  try {
    return await leerExcelDatos(marca);
  } catch (e) {
    console.error("[datos] excel", e);
    return { archivo: null, secciones: [], error: e instanceof Error ? e.message : String(e) };
  }
}

const DEMO: LineaVenta[] = [
  { mes: 9, material: "SRT267", descripcion: "I LOVE ITALY MAN EDT 100 ML", cantidad: 1200, euros: 7200 },
  { mes: 11, material: "SRT278", descripcion: "I LOVE ITALY WOMAN EDT 100 ML", cantidad: 1200, euros: 7200 },
  { mes: 11, material: "SRT199", descripcion: "CLASSIC EDT 30ML", cantidad: 24, euros: 96 },
];
const DEMO_EXCEL: ExcelDatos = {
  archivo: "Unidades Vendidas (demo).xlsx",
  secciones: [
    {
      titulo: "I LOVE ITALY",
      productos: [
        { ean: "810876032674", referencia: "SRT267", descripcion: "I LOVE ITALY MAN EDT 100 ML", formato: "100 ml" },
        { ean: "810876032780", referencia: "SRT278", descripcion: "I LOVE ITALY WOMAN EDT 100 ML", formato: "100 ml" },
      ],
    },
  ],
};
