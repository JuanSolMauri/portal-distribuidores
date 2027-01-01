import "server-only";
import { descargar, listarCarpeta, type ArchivoDrive } from "@/lib/drive";
import type { crearClienteServidor } from "@/lib/supabase/server";
import { leerDbf, type FilaDbf } from "./dbf";
import { prepararFacturas } from "./facturas";
import { leerTodas } from "@/lib/supabase/paginar";
import { descripcionesProductos, prepararStock } from "./stock";

type Supabase = Pick<Awaited<ReturnType<typeof crearClienteServidor>>, "from">;

/** Clave en «configuracion» con el id de la carpeta DADES del Drive. */
export const CLAVE_CARPETA_ERP = "erp_carpeta";
/** Clave en «configuracion» con la carpeta donde está TstockJoan.dbf (si no, la del ERP). */
export const CLAVE_CARPETA_STOCK = "erp_carpeta_stock";
/** Clave en «configuracion» con el nombre del archivo de stock (por defecto TstockJoan.dbf). */
export const CLAVE_ARCHIVO_STOCK = "erp_archivo_stock";
export const ARCHIVO_STOCK = "TstockJoan.dbf";

/** Clave en «configuracion» con el resultado de la última importación automática (JSON de EstadoAutomatico). */
export const CLAVE_AUTOMATICO = "erp_auto";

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
 * El ERP es la fuente: primero se guardan las suyas y al final se quitan las que ya no tiene,
 * así que un fallo a medias nunca deja el portal sin facturas.
 */
export async function importarFacturas(supabase: Supabase, carpeta: string): Promise<ResultadoErp> {
  return importarDe(supabase, await dbfs(carpeta), false);
}

async function importarDe(supabase: Supabase, archivos: ArchivoDrive[], automatico: boolean): Promise<ResultadoErp> {
  const tmatpr = buscar(archivos, "tmatpr.dbf");
  const [cabeceras, lineas, clientes, productos] = await Promise.all([
    tabla(archivos, "tfactures.dbf"),
    tabla(archivos, "tlinfac.dbf"),
    tabla(archivos, "tclient.dbf"),
    tmatpr ? leer(tmatpr) : Promise.resolve([] as FilaDbf[]),
  ]);

  const { facturas, lineas: unicas } = prepararFacturas(cabeceras, lineas, clientes);

  if (!facturas.length || !unicas.length) throw new Error("Las tablas del ERP no tienen facturas. No se ha cambiado nada.");
  const [idsAntes, lineasAntes] = await Promise.all([
    leerTodas<{ id: string }>((a, b) => supabase.from("facturas").select("id").order("id").range(a, b)),
    leerTodas<{ factura_id: string; linea: number }>((a, b) =>
      supabase.from("factura_lineas").select("factura_id, linea").order("factura_id").order("linea").range(a, b),
    ),
  ]);
  // Sin nadie mirando, una tabla a medio copiar no debe borrar el histórico.
  if (automatico && facturas.length < idsAntes.length * 0.8) {
    throw new Error(`El ERP trae ${facturas.length} facturas y en el portal hay ${idsAntes.length}. No se ha cambiado nada; si es correcto, pulsa «Importar facturas».`);
  }

  const importado_en = new Date().toISOString();
  for (let i = 0; i < facturas.length; i += 500) {
    const { error } = await supabase.from("facturas").upsert(facturas.slice(i, i + 500).map((f) => ({ ...f, importado_en })), { onConflict: "id" });
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < unicas.length; i += 1000) {
    const { error } = await supabase.from("factura_lineas").upsert(unicas.slice(i, i + 1000), { onConflict: "factura_id,linea" });
    if (error) throw new Error(error.message);
  }

  const ids = new Set(facturas.map((f) => f.id));
  const sobran = idsAntes.filter((f) => !ids.has(f.id)).map((f) => f.id);
  for (let i = 0; i < sobran.length; i += 100) {
    const { error } = await supabase.from("facturas").delete().in("id", sobran.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
  const claves = new Set(unicas.map((l) => `${l.factura_id}|${l.linea}`));
  const lineasQueSobran = new Map<string, number[]>();
  for (const l of lineasAntes) {
    if (!ids.has(l.factura_id) || claves.has(`${l.factura_id}|${l.linea}`)) continue;
    lineasQueSobran.set(l.factura_id, [...(lineasQueSobran.get(l.factura_id) ?? []), l.linea]);
  }
  for (const [factura, numeros] of lineasQueSobran) {
    const { error } = await supabase.from("factura_lineas").delete().eq("factura_id", factura).in("linea", numeros);
    if (error) throw new Error(error.message);
  }
  const descripciones = productos.length ? await guardarDescripciones(supabase, productos) : null;
  return { facturas: facturas.length, lineas: unicas.length, clientes: new Set(facturas.map((f) => f.codigo_cliente)).size, descripciones };
}

export interface EstadoAutomatico {
  /** Última vez que se miró el Drive. */
  revisado: string;
  /** Archivos del ERP ya importados, para no repetir si no han cambiado. */
  version: string | null;
  error: string | null;
}

/** Importación programada: solo importa si las tablas del ERP han cambiado en el Drive, y deja anotado el resultado. */
export async function importarSiHayCambios(supabase: Supabase): Promise<{ importado: ResultadoErp | null }> {
  const { data, error } = await supabase.from("configuracion").select("clave, valor").in("clave", [CLAVE_CARPETA_ERP, CLAVE_AUTOMATICO]);
  if (error) throw new Error(error.message);
  const valor = (clave: string) => data?.find((d) => d.clave === clave)?.valor as string | undefined;
  let version: string | null = null;
  try {
    version = (JSON.parse(valor(CLAVE_AUTOMATICO) ?? "null") as EstadoAutomatico | null)?.version ?? null;
  } catch {
    // Anotación ilegible: se importa de nuevo.
  }
  const anotar = async (e: string | null) => {
    const estado: EstadoAutomatico = { revisado: new Date().toISOString(), version, error: e };
    const r = await supabase.from("configuracion").upsert({ clave: CLAVE_AUTOMATICO, valor: JSON.stringify(estado), actualizado_en: estado.revisado });
    if (r.error) console.error("[erp] anotar", r.error);
  };

  try {
    const carpeta = valor(CLAVE_CARPETA_ERP);
    if (!carpeta) throw new Error("Falta guardar la carpeta DADES en Administración → ERP.");
    const archivos = await dbfs(carpeta);
    const actual = ["tfactures.dbf", "tlinfac.dbf", "tclient.dbf", "tmatpr.dbf"]
      .map((n) => buscar(archivos, n))
      .map((a) => (a ? `${a.id}@${a.modifiedTime}` : "-"))
      .join(" ");
    const importado = actual === version ? null : await importarDe(supabase, archivos, true);
    version = actual;
    await anotar(null);
    return { importado };
  } catch (e) {
    await anotar(e instanceof Error ? e.message : String(e));
    throw e;
  }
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
