import "server-only";
import { descargar, listarCarpeta, type ArchivoDrive } from "@/lib/drive";
import type { crearClienteServidor } from "@/lib/supabase/server";
import { leerDbf, type FilaDbf } from "./dbf";
import { prepararFacturas } from "./facturas";
import { descripcionesProductos, prepararStock } from "./stock";

type Supabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Clave en «configuracion» con el id de la carpeta DADES del Drive. */
export const CLAVE_CARPETA_ERP = "erp_carpeta";
/** Clave en «configuracion» con la carpeta donde está TstockJoan.dbf (si no, la del ERP). */
export const CLAVE_CARPETA_STOCK = "erp_carpeta_stock";
/** Clave en «configuracion» con el nombre del archivo de stock (por defecto TstockJoan.dbf). */
export const CLAVE_ARCHIVO_STOCK = "erp_archivo_stock";
export const ARCHIVO_STOCK = "TstockJoan.dbf";

/** Saca el id de carpeta de un enlace de Drive (…/folders/<id>) o lo devuelve tal cual. */
export function idCarpeta(texto: string): string | null {
  const t = texto.trim();
  const m = t.match(/folders\/([A-Za-z0-9_-]{10,})/) ?? t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  const id = m ? m[1] : t;
  return /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
}

/** El archivo más reciente con ese nombre (el ERP a veces deja TFACTURES.DBF y tfactures.DBF). */
function buscar(archivos: ArchivoDrive[], nombre: string): ArchivoDrive | undefined {
  return archivos
    .filter((a) => a.name.toLowerCase() === nombre.toLowerCase())
    .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))[0];
}

async function tabla(archivos: ArchivoDrive[], nombre: string): Promise<FilaDbf[]> {
  const a = buscar(archivos, nombre);
  if (!a) throw new Error(`En la carpeta del ERP no está ${nombre}.`);
  return leer(a);
}

async function leer(a: ArchivoDrive): Promise<FilaDbf[]> {
  const { datos } = await descargar(a.id, a.mimeType);
  return leerDbf(datos);
}

async function dbfs(carpeta: string) {
  return (await listarCarpeta(carpeta)).filter((a) => /\.dbf$/i.test(a.name));
}


/**
 * Guarda la descripción de cada producto (por EAN) de tmatpr.dbf, para Marketing → Product Photos.
 * Devuelve cuántos productos; null si falta la tabla (migración 0012 sin ejecutar).
 */
async function guardarDescripciones(supabase: Supabase, productos: FilaDbf[]): Promise<number | null> {
  const filas = descripcionesProductos(productos).map((p) => ({ ...p, actualizado_en: new Date().toISOString() }));
  for (let i = 0; i < filas.length; i += 1000) {
    const { error } = await supabase.from("productos_erp").upsert(filas.slice(i, i + 1000), { onConflict: "ean" });
    if (error) {
      console.error("[erp] descripciones", error);
      return null;
    }
  }
  return filas.length;
}

export interface ResultadoErp {
  facturas: number;
  lineas: number;
  clientes: number;
  /** Productos con descripción guardados (null si no se pudo). */
  descripciones: number | null;
}

/**
 * Copia las facturas del ERP (tfactures + tlinfac, con el nombre de tclient) a Supabase.
 * Sustituye todas las facturas anteriores: el ERP es la fuente.
 */
export async function importarFacturas(supabase: Supabase, carpeta: string): Promise<ResultadoErp> {
  const archivos = await dbfs(carpeta);
  const tmatpr = buscar(archivos, "tmatpr.dbf");
  const [cabeceras, lineas, clientes, productos] = await Promise.all([
    tabla(archivos, "tfactures.dbf"),
    tabla(archivos, "tlinfac.dbf"),
    tabla(archivos, "tclient.dbf"),
    tmatpr ? leer(tmatpr) : Promise.resolve([] as FilaDbf[]),
  ]);

  const { facturas, lineas: unicas } = prepararFacturas(cabeceras, lineas, clientes);

  const borrar = await supabase.from("facturas").delete().neq("id", "");
  if (borrar.error) throw new Error(borrar.error.message);
  for (let i = 0; i < facturas.length; i += 500) {
    const { error } = await supabase.from("facturas").insert(facturas.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < unicas.length; i += 1000) {
    const { error } = await supabase.from("factura_lineas").insert(unicas.slice(i, i + 1000));
    if (error) throw new Error(error.message);
  }
  const descripciones = productos.length ? await guardarDescripciones(supabase, productos) : null;
  return { facturas: facturas.length, lineas: unicas.length, clientes: new Set(facturas.map((f) => f.codigo_cliente)).size, descripciones };
}

export interface ResultadoStock {
  productos: number;
  unidades: number;
  sinEan: number;
  archivo: string;
  descripciones: number | null;
}

/**
 * Copia el stock del ERP (TstockJoan.dbf: CODI → STOCK) al portal, por EAN (BARRES de tmatpr.dbf).
 * El EAN sale del tmatpr.dbf de la carpeta del ERP: solo se importan sus artículos.
 * Sustituye todo el stock anterior. Se guarda para cada marca: el EAN identifica el producto.
 */
export async function importarStockErp(
  supabase: Supabase,
  carpetaErp: string,
  carpetaStock: string | null,
  nombre: string = ARCHIVO_STOCK,
): Promise<ResultadoStock> {
  const delErp = await dbfs(carpetaErp);
  const delStock = carpetaStock && carpetaStock !== carpetaErp ? await dbfs(carpetaStock) : delErp;
  const archivo = buscar(delStock, nombre);
  if (!archivo) throw new Error(`En la carpeta del stock no está ${nombre}.`);
  const tmatpr = buscar(delErp, "tmatpr.dbf");
  if (!tmatpr) throw new Error("En la carpeta del ERP no está tmatpr.dbf (hace falta para saber el EAN de cada código).");
  const [stock, productos] = await Promise.all([leer(archivo), leer(tmatpr)]);

  const { porEan, sinEan } = prepararStock(stock, productos);
  if (!porEan.size) throw new Error(`Ningún artículo de ${nombre} está en tmatpr.dbf con EAN.`);

  const { data: marcas, error: errorMarcas } = await supabase.from("marcas").select("id");
  if (errorMarcas) throw new Error(errorMarcas.message);
  const borrar = await supabase.from("stock_productos").delete().neq("ean", "");
  if (borrar.error) throw new Error(borrar.error.message);
  const ahora = new Date().toISOString();
  const filas = (marcas ?? []).flatMap((m) =>
    [...porEan].map(([ean, unidades]) => ({ marca_id: m.id, ean, unidades, archivo: archivo.name, actualizado_en: ahora })),
  );
  for (let i = 0; i < filas.length; i += 1000) {
    const { error } = await supabase.from("stock_productos").insert(filas.slice(i, i + 1000));
    if (error) throw new Error(error.message);
  }
  let unidades = 0;
  for (const n of porEan.values()) unidades += n;
  const descripciones = await guardarDescripciones(supabase, productos);
  return { productos: porEan.size, unidades, sinEan, archivo: archivo.name, descripciones };
}
