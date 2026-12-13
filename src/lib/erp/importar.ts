import "server-only";
import { descargar, listarCarpeta, type ArchivoDrive } from "@/lib/drive";
import type { crearClienteServidor } from "@/lib/supabase/server";
import { leerDbf, type FilaDbf } from "./dbf";
import { prepararFacturas } from "./facturas";

type Supabase = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Clave en «configuracion» con el id de la carpeta DADES del Drive. */
export const CLAVE_CARPETA_ERP = "erp_carpeta";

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
  const { datos } = await descargar(a.id, a.mimeType);
  return leerDbf(datos);
}


export interface ResultadoErp {
  facturas: number;
  lineas: number;
  clientes: number;
}

/**
 * Copia las facturas del ERP (tfactures + tlinfac, con el nombre de tclient) a Supabase.
 * Sustituye todas las facturas anteriores: el ERP es la fuente.
 */
export async function importarFacturas(supabase: Supabase, carpeta: string): Promise<ResultadoErp> {
  const archivos = (await listarCarpeta(carpeta)).filter((a) => /\.dbf$/i.test(a.name));
  const [cabeceras, lineas, clientes] = await Promise.all([
    tabla(archivos, "tfactures.dbf"),
    tabla(archivos, "tlinfac.dbf"),
    tabla(archivos, "tclient.dbf"),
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
  return { facturas: facturas.length, lineas: unicas.length, clientes: new Set(facturas.map((f) => f.codigo_cliente)).size };
}
