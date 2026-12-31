/** Convierte las tablas del ERP (tfactures, tlinfac, tclient) en filas para Supabase. Sin dependencias. */
import type { FilaDbf } from "./dbf";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const redondear = (n: number) => Math.round(n * 100) / 100;

export function prepararFacturas(cabeceras: FilaDbf[], lineas: FilaDbf[], clientes: FilaDbf[]) {
  const nombreCliente = new Map<number, string>();
  for (const c of clientes) {
    const codigo = num(c.CODI);
    if (codigo) nombreCliente.set(codigo, txt(c.NOMCOM) ?? txt(c.NOMFIS) ?? String(codigo));
  }

  const clave = (r: FilaDbf) => `${txt(r.SERIE) ?? "-"}-${num(r.EXERCICI)}-${num(r.FACTURA)}`;
  const facturas = cabeceras
    .filter((r) => r.ACT !== false && num(r.FACTURA) && num(r.CLIENT))
    .map((r) => {
      const base = redondear(num(r.BASEIMPON));
      const cuota = redondear(num(r.CUOTAIVA));
      const recargo = redondear(num(r.IMPREC));
      return {
        id: clave(r),
        serie: txt(r.SERIE) ?? "-",
        ejercicio: num(r.EXERCICI),
        numero: num(r.FACTURA),
        codigo_cliente: num(r.CLIENT),
        cliente_nombre: txt(r.RAZON) ?? nombreCliente.get(num(r.CLIENT)) ?? null,
        fecha: typeof r.DATAFAC === "string" ? r.DATAFAC : null,
        base,
        iva_pct: num(r.IVA),
        cuota_iva: cuota,
        recargo,
        total: redondear(base + cuota + recargo),
        referencia: txt(r.REFERENCIA),
      };
    });
  const ids = new Set(facturas.map((f) => f.id));

  const filasLineas = lineas
    // Sin mirar ACT: el ERP lo deja en falso en las líneas de los abonos, que también cuentan.
    .filter((r) => ids.has(clave(r)))
    .map((r) => ({
      factura_id: clave(r),
      linea: num(r.LINIAFAC),
      material: txt(r.MATERIAL),
      descripcion: txt(r.DESCRIPCIO),
      cantidad: num(r.CANTITAT),
      precio: num(r.PREUUNI),
      dto: num(r.DTO),
      total: redondear(num(r.TOTALLIN)),
      regalo: r.REGAL === true,
      albaran: num(r.ALBARA) || null,
    }));
  // Una sola fila por (factura, línea), por si el ERP repite alguna.
  const unicas = [...new Map(filasLineas.map((l) => [`${l.factura_id}|${l.linea}`, l])).values()];

  return { facturas, lineas: unicas };
}
