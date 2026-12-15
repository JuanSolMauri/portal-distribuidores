import "server-only";
import { modoDemo } from "@/lib/config";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { Contexto } from "@/lib/types";
import { tipoVista } from "@/lib/formato";
import { listarMateriales } from "./index";

export interface Foto {
  id: string;
  titulo: string;
  url: string;
  /** Versión pequeña (480 px) para listas y tarjetas. */
  miniatura: string;
}

export interface ImagenesMarca {
  /** Primer logotipo de la marca (Marketing → Logos), si hay. */
  logo: string | null;
  /** Fotos del producto de la marca (Marketing → Product Photos). */
  fotos: Foto[];
}

/**
 * Logo y fotos de producto de una marca, con enlaces firmados de 1 hora.
 * Usa los mismos permisos que Marketing: el distribuidor solo ve sus marcas.
 */
export async function imagenesMarca(ctx: Contexto, marcaSlug: string): Promise<ImagenesMarca> {
  if (modoDemo) return { logo: null, fotos: [] };
  const materiales = (await listarMateriales(ctx, { ambito: "comun", marca: marcaSlug })).filter(
    (m) => tipoVista(m.mime, m.rutaArchivo) === "imagen" && (m.categoria === "fotos-del-producto" || m.categoria === "logotipos"),
  );
  if (!materiales.length) return { logo: null, fotos: [] };

  const supabase = await crearClienteServidor();
  const { data } = await supabase.storage.from("marketing").createSignedUrls(
    materiales.map((m) => m.rutaArchivo),
    3600,
  );
  const url = new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl]));

  // Para el logo se prefiere uno oscuro sobre fondo claro («Black», «Negro»), si lo hay.
  const logos = materiales.filter((m) => m.categoria === "logotipos" && url.has(m.rutaArchivo));
  const logo = logos.find((m) => /black|negro|dark/i.test(m.titulo)) ?? logos.find((m) => !/white|blanco/i.test(m.titulo)) ?? logos[0];

  return {
    logo: logo ? url.get(logo.rutaArchivo)! : null,
    fotos: materiales
      .filter((m) => m.categoria === "fotos-del-producto" && url.has(m.rutaArchivo))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, "en", { numeric: true }))
      .map((m) => ({
        id: m.id,
        titulo: m.titulo,
        url: url.get(m.rutaArchivo)!,
        miniatura: `/api/miniatura/${encodeURIComponent(m.id)}?v=${encodeURIComponent(m.publicadoEn)}`,
      })),
  };
}

/** Foto de un producto: la que lleva su EAN (o su referencia) en el nombre del archivo. */
export function fotoDeProducto(fotos: Foto[], ean: string | null, referencia: string | null): string | null {
  const claves = [ean, referencia].filter((x): x is string => !!x && x.length >= 3).map((x) => x.toUpperCase());
  if (!claves.length) return null;
  for (const f of fotos) {
    const partes = f.titulo.toUpperCase().split(/[^A-Z0-9]+/);
    if (claves.some((k) => partes.includes(k))) return f.miniatura;
  }
  return null;
}

/** Al revés: el producto de la lista cuya EAN (o referencia) aparece en el nombre de la foto. */
export function productoDeFoto<P extends { ean: string | null; referencia: string | null }>(titulo: string, productos: P[]): P | null {
  const partes = new Set(titulo.toUpperCase().split(/[^A-Z0-9]+/));
  for (const p of productos) {
    const claves = [p.ean, p.referencia].filter((x): x is string => !!x && x.length >= 3).map((x) => x.toUpperCase());
    if (claves.some((k) => partes.has(k))) return p;
  }
  return null;
}

/** El EAN que lleva el nombre de una foto (8 a 14 cifras seguidas), si lo lleva. */
export function eanDeTitulo(titulo: string): string | null {
  return titulo.match(/(?<![0-9])[0-9]{8,14}(?![0-9])/)?.[0] ?? null;
}

/** Descripción de cada EAN según el ERP (tabla productos_erp; vacía si falta la migración 0012). */
export async function descripcionesErp(eans: string[]): Promise<Map<string, string>> {
  if (modoDemo || !eans.length) return new Map();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("productos_erp").select("ean, descripcion").in("ean", [...new Set(eans)]);
  if (error) return new Map();
  return new Map((data ?? []).map((r) => [r.ean as string, r.descripcion as string]));
}
