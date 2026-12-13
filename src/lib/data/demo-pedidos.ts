import { marcas, usuariosDemo } from "./demo";
import type { Asignacion, CatalogoMarca, LineaPedido, ListaPrecios, Pedido, ProductoLista } from "./pedidos";

/**
 * Pedidos del modo demo. Los productos y precios son los de las listas de exportación del Drive
 * (Sergio Tacchini EU 2026, House of Helios); los distribuidores y pedidos son ficticios.
 */

const p = (id: string, seccion: string, referencia: string | null, ean: string | null, descripcion: string, formato: string | null, caja: number | null, precio: number, pvp: number | null): ProductoLista =>
  ({ id, seccion, referencia, ean, descripcion, formato, caja, precio, pvp });

const ST_EU: ProductoLista[] = [
  p("st1", "I LOVE ITALY", "SRT267", "810876032674", "SERGIO TACCHINI - I LOVE ITALY MAN EDT 100 ML", null, null, 6, 19.9),
  p("st2", "I LOVE ITALY", "SRT278", "810876032780", "SERGIO TACCHINI - I LOVE ITALY WOMAN EDT 100 ML", null, null, 6, 19.9),
  p("st3", "I LOVE ITALY", "SRT272", "810876032728", "SERGIO TACCHINI - *SET I LOVE ITALY MAN 100ML EDT + S GEL 100ML + AS BALM 100ML", null, null, 7.2, 24.5),
  p("st4", "I LOVE ITALY", "SRT273", "810876032735", "SERGIO TACCHINI - TESTER I LOVE ITALY MAN EDT 100 ML", null, null, 4, null),
  p("st5", "CLUB", "SRT352", "810876033527", "SERGIO TACCHINI - CLUB EDT 100 ML", null, null, 6, 19.9),
  p("st6", "CLUB", "SRT662", "810876036627", "SERGIO TACCHINI - CLUB AFTER SHAVE LOTION 100 ML", null, null, 3.9, 13),
  p("st7", "CLUB", "SRT202", "810876032025", "SERGIO TACCHINI - *SET CLUB 100ML EDT+100ML ASL", null, null, 7.2, 24.5),
  p("st8", "OCEAN CLUB", "SRT359", "810876033596", "SERGIO TACCHINI - OCEAN CLUB EDT 100ML", null, null, 6, 19.9),
  p("st9", "OCEAN CLUB", "SRT360", "810876033602", "SERGIO TACCHINI - TESTER OCEAN CLUB EDT 100 ML", null, null, 4, null),
];

// Misma marca, otra lista: así se ve que cada distribuidor tiene sus precios.
const ST_RU: ProductoLista[] = ST_EU.map((x) => ({ ...x, id: `${x.id}-ru`, precio: Math.round(x.precio * 1.1 * 100) / 100 }));

const HOH: ProductoLista[] = [
  p("h1", "Full size 100ml", null, "8435747991014", "House of Helios nº1 THE REFORMER", "100", 12, 39, 195),
  p("h2", "Full size 100ml", null, "8435747992011", "House of Helios nº2 THE HELPER", "100", 12, 39, 195),
  p("h3", "Full size 100ml", null, "8435747993018", "House of Helios nº3 THE ACHIEVER", "100", 12, 39, 195),
  p("h4", "Travel set 15mlx3", null, "8435747991045", "House of Helios nº1 THE REFORMER", "3x15ml", 17, 18, 90),
  p("h5", "Discovery Set 9x3ml", null, "8435747991018", "House of Helios Discover Set", "9x1.5ml", null, 9, 45),
  p("h6", "POS MATERIALS", null, "8435747991014", "TESTER - House of Helios nº1 THE REFORMER", "100", null, 20, null),
];

const LISTAS: Record<string, { lista: ListaPrecios; productos: ProductoLista[] }> = {
  "l-st-eu": { lista: { id: "l-st-eu", marcaId: "m-st", nombre: "Sergio Tacchini EU 2026", moneda: "EUR", archivo: "Export Price List EU 2026_ST.xlsx", hoja: "Price list", importadoEn: "2026-12-13T09:00:00Z", productos: ST_EU.length }, productos: ST_EU },
  "l-st-ru": { lista: { id: "l-st-ru", marcaId: "m-st", nombre: "Sergio Tacchini RU 2026", moneda: "EUR", archivo: "Export Price List RU 2026_ST.xlsx", hoja: "Price list", importadoEn: "2026-12-13T09:00:00Z", productos: ST_RU.length }, productos: ST_RU },
  "l-hoh": { lista: { id: "l-hoh", marcaId: "m-hoh", nombre: "House of Helios Export", moneda: "EUR", archivo: "Export_Price List_House of Helios.xlsx", hoja: "Hoja1", importadoEn: "2026-12-13T09:00:00Z", productos: HOH.length }, productos: HOH },
};

export const listas: ListaPrecios[] = Object.values(LISTAS).map((x) => x.lista);

/** d1 (México) usa la lista EU; d2 (Chile) la RU; d3 (Brasil) aún no tiene lista asignada. */
const ASIGNADA: Record<string, Record<string, string | null>> = {
  d1: { "m-st": "l-st-eu", "m-hoh": "l-hoh" },
  d2: { "m-st": "l-st-ru" },
  d3: { "m-hoh": null },
};

export const asignaciones: Asignacion[] = Object.values(usuariosDemo)
  .filter((u) => u.distribuidor)
  .map((u) => ({
    distribuidorId: u.distribuidor!.id,
    distribuidor: u.distribuidor!.nombre,
    activo: true,
    marcas: u.marcaIds.map((marcaId) => ({ marcaId, listaId: ASIGNADA[u.distribuidor!.id]?.[marcaId] ?? null })),
  }));

export function catalogo(distribuidorId: string): CatalogoMarca[] {
  const a = asignaciones.find((x) => x.distribuidorId === distribuidorId);
  if (!a) return [];
  return a.marcas
    .map(({ marcaId, listaId }) => {
      const marca = marcas.find((m) => m.id === marcaId)!;
      const l = listaId ? LISTAS[listaId] : null;
      return {
        marca,
        lista: l ? { id: l.lista.id, nombre: l.lista.nombre, moneda: l.lista.moneda } : null,
        productos: l?.productos ?? [],
      };
    })
    .sort((x, y) => x.marca.nombre.localeCompare(y.marca.nombre));
}

const linea = (n: number, x: ProductoLista, unidades: number): LineaPedido => ({
  linea: n, seccion: x.seccion, referencia: x.referencia, ean: x.ean, descripcion: x.descripcion, formato: x.formato,
  unidades, precio: x.precio, subtotal: Math.round(x.precio * unidades * 100) / 100,
});

export const lineas: Record<string, LineaPedido[]> = {
  "pd-1": [linea(1, ST_EU[0], 120), linea(2, ST_EU[2], 48), linea(3, ST_EU[3], 6)],
  "pd-2": [linea(1, HOH[0], 24), linea(2, HOH[1], 12), linea(3, HOH[5], 2)],
  "pd-3": [linea(1, ST_RU[4], 60)],
};

const total = (id: string) => Math.round(lineas[id].reduce((s, l) => s + l.subtotal, 0) * 100) / 100;
const uds = (id: string) => lineas[id].reduce((s, l) => s + l.unidades, 0);

export const pedidos: Pedido[] = [
  { id: "pd-3", numero: 3, distribuidorId: "d2", distribuidor: "Distribuidor Demo Chile", marcaId: "m-st", marca: "Sergio Tacchini", listaNombre: "Sergio Tacchini RU 2026", creadoPor: "Marc (solo Sergio Tacchini)", estado: "enviado", observaciones: null, moneda: "EUR", unidades: uds("pd-3"), total: total("pd-3"), creadoEn: "2026-12-12T10:15:00Z" },
  { id: "pd-2", numero: 2, distribuidorId: "d1", distribuidor: "Distribuidor Demo México", marcaId: "m-hoh", marca: "House of Helios", listaNombre: "House of Helios Export", creadoPor: "Ana (distribuidor con 2 marcas)", estado: "en_proceso", observaciones: "Entregar antes de fin de mes.", moneda: "EUR", unidades: uds("pd-2"), total: total("pd-2"), creadoEn: "2026-12-05T16:40:00Z" },
  { id: "pd-1", numero: 1, distribuidorId: "d1", distribuidor: "Distribuidor Demo México", marcaId: "m-st", marca: "Sergio Tacchini", listaNombre: "Sergio Tacchini EU 2026", creadoPor: "Ana (distribuidor con 2 marcas)", estado: "servido", observaciones: null, moneda: "EUR", unidades: uds("pd-1"), total: total("pd-1"), creadoEn: "2026-11-28T09:05:00Z" },
];

export const archivosExcel = [
  { id: "d1-Export Price List EU 2026_ST 26-11-16.xlsx", titulo: "Export Price List EU 2026_ST 26-11-16", donde: "Distribuidor Demo México", categoria: "lista-de-precios" },
  { id: "d2-Export Price List RU 2026_ST.xlsx", titulo: "Export Price List RU 2026_ST", donde: "Distribuidor Demo Chile", categoria: "lista-de-precios" },
];
