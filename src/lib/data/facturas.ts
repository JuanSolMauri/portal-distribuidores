import "server-only";
import { modoDemo } from "@/lib/config";
import { CLAVE_AUTOMATICO, type EstadoAutomatico } from "@/lib/erp/importar";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno, type Contexto } from "@/lib/types";

/** Factura del programa de gestión (ERP). */
export interface Factura {
  id: string;
  serie: string;
  ejercicio: number;
  numero: number;
  codigoCliente: number;
  cliente: string | null;
  fecha: string | null;
  base: number;
  ivaPct: number;
  cuotaIva: number;
  recargo: number;
  total: number;
  referencia: string | null;
}

export interface LineaFactura {
  linea: number;
  material: string | null;
  descripcion: string | null;
  cantidad: number;
  precio: number;
  dto: number;
  total: number;
  regalo: boolean;
  albaran: number | null;
}

/** «A-2026-58» → «A 58/2026», como en el programa de gestión. */
export const numeroFactura = (f: Pick<Factura, "serie" | "numero" | "ejercicio">) => `${f.serie} ${f.numero}/${f.ejercicio}`;

const COLUMNAS = "id, serie, ejercicio, numero, codigo_cliente, cliente_nombre, fecha, base, iva_pct, cuota_iva, recargo, total, referencia";

type Fila = {
  id: string; serie: string; ejercicio: number; numero: number; codigo_cliente: number; cliente_nombre: string | null;
  fecha: string | null; base: number | string; iva_pct: number | string; cuota_iva: number | string; recargo: number | string;
  total: number | string; referencia: string | null;
};

const aFactura = (r: Fila): Factura => ({
  id: r.id,
  serie: r.serie,
  ejercicio: r.ejercicio,
  numero: r.numero,
  codigoCliente: r.codigo_cliente,
  cliente: r.cliente_nombre,
  fecha: r.fecha,
  base: Number(r.base),
  ivaPct: Number(r.iva_pct),
  cuotaIva: Number(r.cuota_iva),
  recargo: Number(r.recargo),
  total: Number(r.total),
  referencia: r.referencia,
});

const DEMO: Factura[] = [
  { id: "A-2026-57", serie: "A", ejercicio: 2026, numero: 57, codigoCliente: 10017, cliente: "Distribuidor Demo México", fecha: "2026-11-20", base: 32274, ivaPct: 0, cuotaIva: 0, recargo: 0, total: 32274, referencia: "PO 4471" },
  { id: "A-2026-53", serie: "A", ejercicio: 2026, numero: 53, codigoCliente: 10017, cliente: "Distribuidor Demo México", fecha: "2026-09-23", base: 40908, ivaPct: 0, cuotaIva: 0, recargo: 0, total: 40908, referencia: null },
  { id: "A-2026-58", serie: "A", ejercicio: 2026, numero: 58, codigoCliente: 10046, cliente: "Distribuidor Demo Chile", fecha: "2026-11-24", base: 1902, ivaPct: 0, cuotaIva: 0, recargo: 0, total: 1902, referencia: null },
];
const DEMO_LINEAS: LineaFactura[] = [
  { linea: 1, material: "SRT267", descripcion: "SERGIO TACCHINI - I LOVE ITALY MAN EDT 100 ML", cantidad: 1200, precio: 6, dto: 0, total: 7200, regalo: false, albaran: 455 },
  { linea: 2, material: "SRT278", descripcion: "SERGIO TACCHINI - I LOVE ITALY WOMAN EDT 100 ML", cantidad: 1200, precio: 6, dto: 0, total: 7200, regalo: false, albaran: 455 },
  { linea: 3, material: "SRTTEST", descripcion: "TESTER I LOVE ITALY", cantidad: 24, precio: 0, dto: 100, total: 0, regalo: true, albaran: 455 },
];
/** En demo, el distribuidor d1 hace de cliente 10017. */
const codigoDemo = (ctx: Contexto) => (ctx.distribuidor?.id === "d1" ? 10017 : ctx.distribuidor?.id === "d2" ? 10046 : null);

/** Facturas visibles: todas para el equipo interno; las de su número de cliente para un distribuidor (RLS). */
export async function listarFacturas(ctx: Contexto, codigoCliente?: number): Promise<Factura[]> {
  const interno = esInterno(ctx.usuario.rol);
  if (modoDemo) {
    const propio = codigoDemo(ctx);
    return DEMO.filter((f) => (interno ? !codigoCliente || f.codigoCliente === codigoCliente : f.codigoCliente === propio));
  }
  const supabase = await crearClienteServidor();
  let q = supabase.from("facturas").select(COLUMNAS).order("fecha", { ascending: false }).order("numero", { ascending: false }).limit(5000);
  if (interno && codigoCliente) q = q.eq("codigo_cliente", codigoCliente);
  const { data, error } = await q;
  if (error) console.error("[facturas]", error);
  return ((data ?? []) as Fila[]).map(aFactura);
}

export async function obtenerFactura(ctx: Contexto, id: string): Promise<{ factura: Factura; lineas: LineaFactura[] } | null> {
  if (modoDemo) {
    const factura = (await listarFacturas(ctx)).find((f) => f.id === id);
    return factura ? { factura, lineas: DEMO_LINEAS } : null;
  }
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("facturas").select(COLUMNAS).eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: lineas } = await supabase
    .from("factura_lineas")
    .select("linea, material, descripcion, cantidad, precio, dto, total, regalo, albaran")
    .eq("factura_id", id)
    .order("linea");
  return {
    factura: aFactura(data as Fila),
    lineas: (lineas ?? []).map((l) => ({
      ...l,
      cantidad: Number(l.cantidad),
      precio: Number(l.precio),
      dto: Number(l.dto),
      total: Number(l.total),
    })),
  };
}

/** Estado de la importación del ERP, para Administración. */
export interface EstadoErp {
  carpeta: string | null;
  carpetaStock: string | null;
  archivoStock: string | null;
  facturas: number;
  importadoEn: string | null;
  automatico: EstadoAutomatico | null;
  stockProductos: number;
  stockEn: string | null;
  stockArchivo: string | null;
}

function leerAutomatico(valor: string | undefined): EstadoAutomatico | null {
  try {
    return valor ? (JSON.parse(valor) as EstadoAutomatico) : null;
  } catch {
    return null;
  }
}

export async function estadoErp(): Promise<EstadoErp> {
  if (modoDemo)
    return { carpeta: null, carpetaStock: null, archivoStock: null, facturas: DEMO.length, importadoEn: null, automatico: null, stockProductos: 0, stockEn: null, stockArchivo: null };
  const supabase = await crearClienteServidor();
  const [{ data: cfg }, { count }, { data: ultima }, { data: stock }, { data: marca }] = await Promise.all([
    supabase.from("configuracion").select("clave, valor").in("clave", ["erp_carpeta", "erp_carpeta_stock", "erp_archivo_stock", CLAVE_AUTOMATICO]),
    supabase.from("facturas").select("id", { count: "exact", head: true }),
    supabase.from("facturas").select("importado_en").order("importado_en", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("stock_productos").select("actualizado_en, archivo, marca_id").order("actualizado_en", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("marcas").select("id").limit(1).maybeSingle(),
  ]);
  // El stock del ERP se guarda igual para cada marca: se cuentan los productos de una.
  const marcaId = (stock?.marca_id as string | undefined) ?? marca?.id;
  const { count: productos } = marcaId
    ? await supabase.from("stock_productos").select("ean", { count: "exact", head: true }).eq("marca_id", marcaId)
    : { count: 0 };
  return {
    carpeta: cfg?.find((c) => c.clave === "erp_carpeta")?.valor ?? null,
    carpetaStock: cfg?.find((c) => c.clave === "erp_carpeta_stock")?.valor ?? null,
    archivoStock: cfg?.find((c) => c.clave === "erp_archivo_stock")?.valor ?? null,
    facturas: count ?? 0,
    importadoEn: ultima?.importado_en ?? null,
    automatico: leerAutomatico(cfg?.find((c) => c.clave === CLAVE_AUTOMATICO)?.valor),
    stockProductos: productos ?? 0,
    stockEn: stock?.actualizado_en ?? null,
    stockArchivo: stock?.archivo ?? null,
  };
}
