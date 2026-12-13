import "server-only";
import { modoDemo } from "@/lib/config";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esInterno, type Contexto, type Marca } from "@/lib/types";
import * as demo from "./demo-pedidos";

export type EstadoPedido = "enviado" | "en_proceso" | "servido" | "cancelado";

export const NOMBRE_ESTADO: Record<EstadoPedido, string> = {
  enviado: "Sent",
  en_proceso: "In preparation",
  servido: "Shipped",
  cancelado: "Cancelled",
};
export const ESTADOS = Object.keys(NOMBRE_ESTADO) as EstadoPedido[];

export interface ListaPrecios {
  id: string;
  marcaId: string;
  nombre: string;
  moneda: string;
  archivo: string | null;
  hoja: string | null;
  importadoEn: string;
  productos: number;
}

export interface ProductoLista {
  id: string;
  seccion: string;
  referencia: string | null;
  ean: string | null;
  descripcion: string;
  formato: string | null;
  caja: number | null;
  precio: number;
  pvp: number | null;
  /** Solo para el equipo interno: unidades en stock (null si no se ha importado). */
  stock?: number | null;
}

/** Lo que un distribuidor puede pedir de una marca. */
export interface CatalogoMarca {
  marca: Marca;
  lista: { id: string; nombre: string; moneda: string } | null;
  productos: ProductoLista[];
}

export interface Pedido {
  id: string;
  numero: number;
  distribuidorId: string;
  distribuidor: string;
  marcaId: string;
  marca: string;
  listaNombre: string;
  creadoPor: string;
  estado: EstadoPedido;
  observaciones: string | null;
  moneda: string;
  unidades: number;
  total: number;
  creadoEn: string;
}

export interface LineaPedido {
  linea: number;
  seccion: string;
  referencia: string | null;
  ean: string | null;
  descripcion: string;
  formato: string | null;
  unidades: number;
  precio: number;
  subtotal: number;
}

const num = (v: unknown) => (v == null ? null : Number(v));

// ---------------------------------------------------------------------------
// Catálogo para pedir
// ---------------------------------------------------------------------------

/**
 * Marcas del distribuidor con su lista de precios y productos.
 * Un distribuidor solo puede pedir para sí mismo; el equipo interno elige el distribuidor.
 */
export async function catalogoPedido(ctx: Contexto, distribuidorId: string): Promise<CatalogoMarca[]> {
  if (!esInterno(ctx.usuario.rol) && distribuidorId !== ctx.distribuidor?.id) return [];
  if (modoDemo) {
    const c = demo.catalogo(distribuidorId);
    if (!esInterno(ctx.usuario.rol)) return c;
    // Stock de ejemplo para la vista del equipo interno.
    return c.map((m) => ({ ...m, productos: m.productos.map((p, i) => ({ ...p, stock: (i * 137) % 900 })) }));
  }

  const supabase = await crearClienteServidor();
  const { data: filas, error } = await supabase
    .from("distribuidor_marca")
    .select("marca_id, activa, marcas(id, slug, nombre), listas_precios(id, nombre, moneda)")
    .eq("distribuidor_id", distribuidorId)
    .eq("activa", true);
  if (error) console.error("[pedidos] catálogo", error);

  const resultado: CatalogoMarca[] = [];
  for (const f of filas ?? []) {
    const marca = f.marcas as unknown as Marca | null;
    if (!marca) continue;
    // Para un distribuidor, RLS ya oculta las marcas no vigentes; se vuelve a comprobar con su contexto.
    if (!esInterno(ctx.usuario.rol) && !ctx.marcas.some((m) => m.id === marca.id)) continue;
    const lista = f.listas_precios as unknown as { id: string; nombre: string; moneda: string } | null;
    let productos: ProductoLista[] = [];
    if (lista) {
      const { data } = await supabase
        .from("productos_lista")
        .select("id, seccion, referencia, ean, descripcion, formato, caja, precio, pvp")
        .eq("lista_id", lista.id)
        .order("orden")
        .limit(5000);
      productos = (data ?? []).map((p) => ({ ...p, precio: Number(p.precio), pvp: num(p.pvp) }));
      // El stock solo lo ve el equipo interno (y RLS lo oculta a los distribuidores).
      if (esInterno(ctx.usuario.rol)) {
        const { data: st } = await supabase.from("stock_productos").select("ean, unidades").eq("marca_id", marca.id);
        const porEan = new Map((st ?? []).map((x) => [x.ean as string, Number(x.unidades)]));
        productos = productos.map((p) => ({ ...p, stock: p.ean ? porEan.get(p.ean) ?? null : null }));
      }
    }
    resultado.push({ marca, lista, productos });
  }
  return resultado.sort((a, b) => a.marca.nombre.localeCompare(b.marca.nombre));
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

const COLUMNAS_PEDIDO =
  "id, numero, distribuidor_id, marca_id, lista_nombre, creado_por_nombre, estado, observaciones, moneda, unidades, total, creado_en, distribuidores(nombre), marcas(nombre)";

type FilaPedido = {
  id: string; numero: number; distribuidor_id: string; marca_id: string; lista_nombre: string;
  creado_por_nombre: string; estado: EstadoPedido; observaciones: string | null; moneda: string;
  unidades: number; total: number | string; creado_en: string;
  distribuidores: { nombre: string } | null; marcas: { nombre: string } | null;
};

const aPedido = (r: FilaPedido): Pedido => ({
  id: r.id,
  numero: Number(r.numero),
  distribuidorId: r.distribuidor_id,
  distribuidor: r.distribuidores?.nombre ?? "—",
  marcaId: r.marca_id,
  marca: r.marcas?.nombre ?? "—",
  listaNombre: r.lista_nombre,
  creadoPor: r.creado_por_nombre,
  estado: r.estado,
  observaciones: r.observaciones,
  moneda: r.moneda,
  unidades: r.unidades,
  total: Number(r.total),
  creadoEn: r.creado_en,
});

export interface FiltroPedidos {
  distribuidorId?: string;
  estado?: EstadoPedido;
}

/** Pedidos visibles para el usuario (RLS: los de su empresa, o todos si es interno). */
export async function listarPedidos(ctx: Contexto, filtro: FiltroPedidos = {}): Promise<Pedido[]> {
  const distribuidorId = esInterno(ctx.usuario.rol) ? filtro.distribuidorId : ctx.distribuidor?.id;
  if (!esInterno(ctx.usuario.rol) && !distribuidorId) return [];
  if (modoDemo) {
    return demo.pedidos.filter(
      (p) => (!distribuidorId || p.distribuidorId === distribuidorId) && (!filtro.estado || p.estado === filtro.estado),
    );
  }
  const supabase = await crearClienteServidor();
  let consulta = supabase.from("pedidos").select(COLUMNAS_PEDIDO).order("creado_en", { ascending: false }).limit(500);
  if (distribuidorId) consulta = consulta.eq("distribuidor_id", distribuidorId);
  if (filtro.estado) consulta = consulta.eq("estado", filtro.estado);
  const { data, error } = await consulta;
  if (error) console.error("[pedidos] listar", error);
  return ((data ?? []) as unknown as FilaPedido[]).map(aPedido);
}

export async function obtenerPedido(ctx: Contexto, id: string): Promise<{ pedido: Pedido; lineas: LineaPedido[] } | null> {
  if (modoDemo) {
    const pedido = demo.pedidos.find((p) => p.id === id);
    if (!pedido || (!esInterno(ctx.usuario.rol) && pedido.distribuidorId !== ctx.distribuidor?.id)) return null;
    return { pedido, lineas: demo.lineas[id] ?? [] };
  }
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("pedidos").select(COLUMNAS_PEDIDO).eq("id", id).maybeSingle();
  if (!data) return null;
  const pedido = aPedido(data as unknown as FilaPedido);
  if (!esInterno(ctx.usuario.rol) && pedido.distribuidorId !== ctx.distribuidor?.id) return null;
  const { data: lineas } = await supabase
    .from("pedido_lineas")
    .select("linea, seccion, referencia, ean, descripcion, formato, unidades, precio, subtotal")
    .eq("pedido_id", id)
    .order("linea");
  return {
    pedido,
    lineas: (lineas ?? []).map((l) => ({ ...l, precio: Number(l.precio), subtotal: Number(l.subtotal) })),
  };
}

// ---------------------------------------------------------------------------
// Administración de listas
// ---------------------------------------------------------------------------

export async function listarListas(): Promise<ListaPrecios[]> {
  if (modoDemo) return demo.listas;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("listas_precios")
    .select("id, marca_id, nombre, moneda, archivo, hoja, importado_en, productos_lista(count)")
    .order("nombre");
  if (error) console.error("[pedidos] listas", error);
  return (data ?? []).map((l) => ({
    id: l.id,
    marcaId: l.marca_id,
    nombre: l.nombre,
    moneda: l.moneda,
    archivo: l.archivo,
    hoja: l.hoja,
    importadoEn: l.importado_en,
    productos: (l.productos_lista as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

export interface Asignacion {
  distribuidorId: string;
  distribuidor: string;
  activo: boolean;
  marcas: { marcaId: string; listaId: string | null }[];
}

/** Qué lista usa cada cliente para cada una de sus marcas. */
export async function listarAsignaciones(): Promise<Asignacion[]> {
  if (modoDemo) return demo.asignaciones;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("distribuidores")
    .select("id, nombre, activo, distribuidor_marca(marca_id, lista_id, activa)")
    .order("nombre");
  if (error) console.error("[pedidos] asignaciones", error);
  return (data ?? []).map((d) => ({
    distribuidorId: d.id,
    distribuidor: d.nombre,
    activo: d.activo,
    marcas: ((d.distribuidor_marca ?? []) as { marca_id: string; lista_id: string | null; activa: boolean }[])
      .filter((x) => x.activa)
      .map((x) => ({ marcaId: x.marca_id, listaId: x.lista_id })),
  }));
}

/** Archivos Excel del portal que pueden ser listas de precios (los de la carpeta "Lista de precios" primero). */
export async function archivosExcel(): Promise<{ id: string; titulo: string; donde: string; categoria: string }[]> {
  if (modoDemo) return demo.archivosExcel;
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("materiales")
    .select("id, titulo, categoria, ruta_archivo, marcas(nombre), distribuidores(nombre)")
    .or("ruta_archivo.ilike.%.xlsx,ruta_archivo.ilike.%.xlsm")
    .order("titulo");
  return (data ?? [])
    .map((m) => ({
      id: m.id,
      titulo: m.titulo,
      categoria: m.categoria,
      donde:
        (m.distribuidores as unknown as { nombre: string } | null)?.nombre ??
        (m.marcas as unknown as { nombre: string } | null)?.nombre ??
        "",
    }))
    .sort((a, b) => Number(b.categoria === "lista-de-precios") - Number(a.categoria === "lista-de-precios"));
}
