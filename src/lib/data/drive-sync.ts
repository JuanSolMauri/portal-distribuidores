import "server-only";
import { CARPETA, EXPORTAR, configuracionDrive, descargar, listarArchivos, listarCarpeta, type ArchivoDrive } from "@/lib/drive";
import { nombreSeguro, normalizar, tipoVista } from "@/lib/formato";
import { crearMiniatura, guardarMiniatura, rutaMiniatura } from "@/lib/miniaturas";
import type { crearClienteServidor } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof crearClienteServidor>>;

export const MAX_BYTES = 50 * 1024 * 1024;

const PALABRAS_VACIAS = new Set(["de", "del", "la", "las", "el", "los", "y", "the", "of"]);

/** Nombre de carpeta para comparar: sin tildes, mayúsculas ni palabras como «de» o «del». */
export function clave(texto: string) {
  return normalizar(texto)
    .split(" ")
    .filter((p) => p && !PALABRAS_VACIAS.has(p))
    .join(" ");
}

/** Un archivo del Drive que hay que copiar al portal (nuevo o cambiado). */
export interface Copia {
  accion: "nuevo" | "cambiado";
  driveId: string;
  nombre: string;
  mimeDrive: string;
  modificado: string;
  categoria: string;
  marcaId: string | null;
  distribuidorId: string | null;
  /** Texto para mostrar: «Común · Sergio Tacchini · Presentación». */
  destino: string;
}

/** Un material que vino del Drive y allí ya no está. */
export interface Quitar {
  materialId: string;
  titulo: string;
}

export interface Plan {
  copias: Copia[];
  quitar: Quitar[];
  iguales: number;
  avisos: string[];
}

interface Destino {
  categoria: string;
  marcaId: string | null;
  distribuidorId: string | null;
  texto: string;
}

/**
 * Recorre Drive y lo compara con el portal:
 *   Comun/<Marca>/<Carpeta>, Clientes/<Cliente>/<Marca>/<Carpeta> y Clientes/<Cliente>/<Carpeta>.
 */
export async function calcularPlan(supabase: Supabase): Promise<Plan> {
  const cfg = configuracionDrive();
  if (!cfg.ok) throw new Error(`Falta configurar en Vercel: ${cfg.falta.join(", ")}.`);

  const [{ data: marcas }, { data: clientes }, { data: categorias }, { data: existentes }] = await Promise.all([
    supabase.from("marcas").select("id, slug, nombre"),
    supabase.from("distribuidores").select("id, nombre"),
    supabase.from("categorias_marketing").select("slug, nombre"),
    supabase
      .from("materiales")
      .select("id, titulo, drive_id, drive_modificado, categoria, marca_id, distribuidor_id")
      .not("drive_id", "is", null),
  ]);

  const avisos: string[] = [];
  // Nombres de carpeta tolerantes: «Fotos Producto» = «Fotos del producto», «Olevi Cosmetics» = «Olevi».
  const buscarCategoria = (nombre: string) =>
    (categorias ?? []).find((c) => clave(c.nombre) === clave(nombre) || clave(c.slug) === clave(nombre));

  const buscarMarca = (nombre: string) => {
    const k = clave(nombre);
    return (
      (marcas ?? []).find((x) => clave(x.nombre) === k || clave(x.slug) === k) ??
      (marcas ?? []).find((x) => k.startsWith(`${clave(x.nombre)} `))
    );
  };

  const raiz = await listarCarpeta(cfg.raiz);
  const carpeta = (nombre: string) => raiz.find((h) => h.mimeType === CARPETA && normalizar(h.name) === nombre);
  const comun = carpeta("comun");
  const clientesDrive = carpeta("clientes");
  if (!comun && !clientesDrive) avisos.push("En la carpeta del Drive no hay ninguna carpeta «Comun» ni «Clientes».");

  const encontrados: { archivo: ArchivoDrive; destino: Destino }[] = [];

  /** Dentro de la carpeta de una marca o de un cliente: una subcarpeta por categoría. */
  async function recorrer(carpetaId: string, ruta: string, base: Omit<Destino, "categoria" | "texto">, hijos?: ArchivoDrive[]) {
    for (const hijo of hijos ?? (await listarCarpeta(carpetaId))) {
      if (hijo.mimeType !== CARPETA) {
        avisos.push(`${ruta}/${hijo.name}: está suelto; ponlo dentro de una carpeta (Presentacion, Logotipos…).`);
        continue;
      }
      // Excel de ventas para Administración → Datos: es interno, nunca se copia a los clientes.
      if (normalizar(hijo.name) === "datos") continue;
      const cat = buscarCategoria(hijo.name);
      if (!cat) {
        avisos.push(`${ruta}/${hijo.name}: el portal no tiene ninguna carpeta con ese nombre; se ignora.`);
        continue;
      }
      for (const archivo of await listarArchivos(hijo.id)) {
        encontrados.push({ archivo, destino: { ...base, categoria: cat.slug, texto: `${ruta.replace(/\//g, " · ")} · ${cat.nombre}` } });
      }
    }
  }

  if (comun) {
    for (const m of await listarCarpeta(comun.id)) {
      if (m.mimeType !== CARPETA) continue;
      const marca = buscarMarca(m.name);
      if (!marca) {
        avisos.push(`Comun/${m.name}: no hay ninguna marca con ese nombre en el portal; se ignora.`);
        continue;
      }
      await recorrer(m.id, `Común/${marca.nombre}`, { marcaId: marca.id, distribuidorId: null });
    }
  }
  if (clientesDrive) {
    for (const c of await listarCarpeta(clientesDrive.id)) {
      if (c.mimeType !== CARPETA) continue;
      const cliente = (clientes ?? []).find((x) => normalizar(x.nombre) === normalizar(c.name));
      if (!cliente) {
        avisos.push(`Clientes/${c.name}: crea antes el cliente «${c.name}» en Clientes y usuarios; mientras tanto se ignora.`);
        continue;
      }
      // Dentro del cliente puede haber una carpeta por marca (Clientes/<Cliente>/<Marca>/<Carpeta>)
      // o directamente las carpetas (Clientes/<Cliente>/<Carpeta>, documentos sin marca).
      const sueltos: ArchivoDrive[] = [];
      for (const h of await listarCarpeta(c.id)) {
        const marca = h.mimeType === CARPETA ? buscarMarca(h.name) : undefined;
        if (marca) {
          await recorrer(h.id, `Clientes/${cliente.nombre}/${marca.nombre}`, { marcaId: marca.id, distribuidorId: cliente.id });
        } else {
          sueltos.push(h);
        }
      }
      await recorrer(c.id, `Clientes/${cliente.nombre}`, { marcaId: null, distribuidorId: cliente.id }, sueltos);
    }
  }

  const porDriveId = new Map((existentes ?? []).map((e) => [e.drive_id as string, e]));
  const vistos = new Set<string>();
  const copias: Copia[] = [];
  let iguales = 0;

  for (const { archivo: a, destino: d } of encontrados) {
    if (a.mimeType.startsWith("application/vnd.google-apps.") && !EXPORTAR[a.mimeType]) {
      avisos.push(`${d.texto} · ${a.name}: este tipo de documento de Google no se puede copiar; se ignora.`);
      continue;
    }
    if (a.size && Number(a.size) > MAX_BYTES) {
      avisos.push(`${d.texto} · ${a.name}: pesa más de 50 MB, el máximo de Supabase gratis; se ignora.`);
      continue;
    }
    vistos.add(a.id);
    const e = porDriveId.get(a.id);
    const titulo = tituloDe(a);
    const igual =
      e &&
      e.drive_modificado &&
      new Date(e.drive_modificado) >= new Date(a.modifiedTime) &&
      e.categoria === d.categoria &&
      e.marca_id === d.marcaId &&
      e.distribuidor_id === d.distribuidorId &&
      e.titulo === titulo;
    if (igual) {
      iguales++;
      continue;
    }
    copias.push({
      accion: e ? "cambiado" : "nuevo",
      driveId: a.id,
      nombre: a.name,
      mimeDrive: a.mimeType,
      modificado: a.modifiedTime,
      categoria: d.categoria,
      marcaId: d.marcaId,
      distribuidorId: d.distribuidorId,
      destino: d.texto,
    });
  }

  const quitar = (existentes ?? [])
    .filter((e) => !vistos.has(e.drive_id as string))
    .map((e) => ({ materialId: e.id, titulo: e.titulo }));

  return { copias, quitar, iguales, avisos };
}

/** Nombre del archivo tal como se guarda (los documentos de Google llevan la extensión del formato exportado). */
function nombreFinal(nombre: string, mimeDrive: string) {
  const exp = EXPORTAR[mimeDrive];
  return exp && !nombre.toLowerCase().endsWith(`.${exp.ext}`) ? `${nombre}.${exp.ext}` : nombre;
}

function tituloDe(a: { name: string; mimeType: string }) {
  return nombreFinal(a.name, a.mimeType).replace(/\.[^.]+$/, "");
}

/** Copia un archivo del Drive al portal: registra el material, sube el archivo y marca la fecha. */
export async function copiar(supabase: Supabase, c: Copia): Promise<void> {
  const { datos, mime } = await descargar(c.driveId, c.mimeDrive);
  if (datos.byteLength > MAX_BYTES) throw new Error("Pesa más de 50 MB, el máximo de Supabase gratis.");

  let carpeta: string;
  let slugMarca: string | null = null;
  if (c.marcaId) {
    const { data: marca } = await supabase.from("marcas").select("slug").eq("id", c.marcaId).maybeSingle();
    if (!marca) throw new Error("La marca ya no existe en el portal.");
    slugMarca = marca.slug;
  }
  if (c.distribuidorId) {
    carpeta = slugMarca ? `clientes/${c.distribuidorId}/${slugMarca}/${c.categoria}` : `clientes/${c.distribuidorId}/${c.categoria}`;
  } else {
    if (!slugMarca) throw new Error("Falta la marca.");
    carpeta = `comun/${slugMarca}/${c.categoria}`;
  }

  const final = nombreFinal(c.nombre, c.mimeDrive);
  let ruta = `${carpeta}/${nombreSeguro(final) || "archivo"}`;
  // Si ya hay otro archivo con el mismo nombre en esa carpeta, se distingue con el id de Drive.
  const { data: ocupada } = await supabase.from("materiales").select("id, drive_id").eq("ruta_archivo", ruta).maybeSingle();
  let { data: anterior } = await supabase.from("materiales").select("ruta_archivo").eq("drive_id", c.driveId).maybeSingle();
  if (ocupada && ocupada.drive_id === null && !anterior) {
    // Es el mismo archivo subido antes a mano: se adopta en lugar de duplicarlo.
    const { error } = await supabase.from("materiales").update({ drive_id: c.driveId }).eq("id", ocupada.id);
    if (error) throw new Error(error.message);
    anterior = { ruta_archivo: ruta };
  } else if (ocupada && ocupada.drive_id !== c.driveId) {
    ruta = ruta.replace(/(\.[^./]+)?$/, `-${c.driveId.slice(0, 8)}$1`);
  }

  const { error: errorFila } = await supabase.from("materiales").upsert(
    {
      marca_id: c.marcaId,
      distribuidor_id: c.distribuidorId,
      categoria: c.categoria,
      titulo: tituloDe({ name: c.nombre, mimeType: c.mimeDrive }),
      ruta_archivo: ruta,
      mime,
      tamano_bytes: datos.byteLength,
      publicado: true,
      publicado_en: c.modificado,
      drive_id: c.driveId,
      drive_modificado: null,
    },
    { onConflict: "drive_id" },
  );
  if (errorFila) throw new Error(errorFila.message);

  const { error: errorArchivo } = await supabase.storage.from("marketing").upload(ruta, datos, { upsert: true, contentType: mime });
  if (errorArchivo) {
    if (!anterior) await supabase.from("materiales").delete().eq("drive_id", c.driveId);
    throw new Error(errorArchivo.message);
  }
  if (anterior && anterior.ruta_archivo !== ruta) {
    await supabase.storage.from("marketing").remove([anterior.ruta_archivo, rutaMiniatura(anterior.ruta_archivo)]);
  }

  // Miniatura para Marketing y el Order Form (si falla, se crea luego al abrir Marketing).
  if (tipoVista(mime, ruta) === "imagen") {
    try {
      const { data: fila } = await supabase.from("materiales").select("id").eq("drive_id", c.driveId).maybeSingle();
      if (fila) await guardarMiniatura(supabase, fila.id, ruta, await crearMiniatura(datos));
    } catch (e) {
      console.error("[drive] miniatura", ruta, e);
    }
  }

  await supabase.from("materiales").update({ drive_modificado: c.modificado }).eq("drive_id", c.driveId);
}

/** Quita del portal un material que vino del Drive. Los subidos a mano no se tocan. */
export async function quitar(supabase: Supabase, materialId: string): Promise<void> {
  const { data: m } = await supabase
    .from("materiales")
    .select("ruta_archivo")
    .eq("id", materialId)
    .not("drive_id", "is", null)
    .maybeSingle();
  if (!m) throw new Error("No encontrado.");
  const { error: e1 } = await supabase.storage.from("marketing").remove([m.ruta_archivo, rutaMiniatura(m.ruta_archivo)]);
  if (e1) throw new Error(e1.message);
  const { error: e2 } = await supabase.from("materiales").delete().eq("id", materialId);
  if (e2) throw new Error(e2.message);
}
