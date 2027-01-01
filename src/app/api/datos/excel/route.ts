import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { obtenerContexto } from "@/lib/data";
import { anosConFacturas, codigosPorEan, excelDatos, ventasDelAno } from "@/lib/data/ventas";
import { familiasDatos, MESES, repartirVentas, suma, sumarMeses, TOTAL, totalesPorMarca, type Medida } from "@/lib/erp/ventas";
import { esInterno } from "@/lib/types";

export const maxDuration = 60;

const FORMATO: Record<Medida, string> = { cantidad: "#,##0", euros: '#,##0.00 "€"' };
const AZUL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF12263A" } };
const GRIS: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE9EDF1" } };

interface Fila {
  textos: string[];
  meses: number[];
}

/** La pestaña de Datos en Excel: una hoja con las unidades y otra con los euros. */
export async function GET(req: Request) {
  const ctx = await obtenerContexto();
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url));
  if (!esInterno(ctx.usuario.rol)) return new NextResponse("Not found", { status: 404 });

  const q = new URL(req.url).searchParams;
  const { marcas, familias } = familiasDatos(ctx.marcas);
  const familia = familias.find((f) => f.slug === q.get("familia")) ?? familias[0];
  const anos = await anosConFacturas();
  const ano = anos.find((a) => String(a) === q.get("ano")) ?? anos[0];
  if (ano === undefined) return new NextResponse("No hay facturas", { status: 404 });

  const esTotal = familia.slug === TOTAL;
  const [ventas, excel, codigos] = await Promise.all([
    ventasDelAno(ano),
    esTotal ? null : excelDatos(familia.nombre),
    esTotal ? null : codigosPorEan(),
  ]);

  const libro = new ExcelJS.Workbook();
  for (const [medida, nombre] of [["cantidad", "Ventas x Cantidad"], ["euros", "Ventas x €"]] as [Medida, string][]) {
    const bloques: { titulo: string | null; filas: Fila[] }[] =
      excel && codigos
        ? repartirVentas(ventas[familia.slug], medida, excel.secciones, codigos).map((s) => ({
            titulo: s.titulo,
            filas: s.filas.map((f) => ({ textos: [f.ean ?? "", f.referencia ?? "", f.descripcion, f.formato ?? ""], meses: f.meses })),
          }))
        : [{ titulo: null, filas: totalesPorMarca(ventas, marcas, medida).map((f) => ({ textos: [f.nombre], meses: f.meses })) }];
    escribirHoja(libro.addWorksheet(nombre), `${familia.nombre} ${ano} · ${nombre}`, esTotal ? ["Familia"] : ["EAN", "REF", "DESCRIPCIÓN", "TAMAÑO"], bloques, FORMATO[medida]);
  }

  const datos = await libro.xlsx.writeBuffer();
  return new NextResponse(datos as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="ventas-${familia.slug}-${ano}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

function escribirHoja(hoja: ExcelJS.Worksheet, titulo: string, columnas: string[], bloques: { titulo: string | null; filas: Fila[] }[], formato: string) {
  const n = columnas.length;
  const letra = (c: number) => hoja.getColumn(c).letter;
  const [ene, dic, total] = [letra(n + 1), letra(n + 12), letra(n + 13)];

  hoja.addRow([titulo]).font = { bold: true, size: 14 };
  hoja.addRow([]);
  const cabecera = hoja.addRow([...columnas, ...MESES, "TOTAL"]);
  cabecera.eachCell((c, i) => {
    c.font = { bold: true };
    c.fill = GRIS;
    if (i > n) c.alignment = { horizontal: "right" };
  });
  hoja.views = [{ state: "frozen", xSplit: n, ySplit: cabecera.number }];

  const escritas: { numero: number; meses: number[] }[] = [];
  for (const b of bloques) {
    if (b.titulo) {
      const r = hoja.addRow([b.titulo, ...Array(n + 12).fill("")]);
      r.eachCell((c) => {
        c.fill = AZUL;
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      });
    }
    for (const f of b.filas) {
      const r = hoja.addRow([...f.textos, ...f.meses.map((m) => m || null)]);
      r.getCell(n + 13).value = { formula: `SUM(${ene}${r.number}:${dic}${r.number})`, result: suma(f.meses) };
      r.getCell(n + 13).font = { bold: true };
      escritas.push({ numero: r.number, meses: f.meses });
    }
  }

  const pie = hoja.addRow(["TOTAL"]);
  const meses = sumarMeses(escritas);
  const [desde, hasta] = [cabecera.number + 1, pie.number - 1];
  [...meses, suma(meses)].forEach((m, i) => {
    const col = letra(n + 1 + i);
    pie.getCell(n + 1 + i).value = escritas.length ? { formula: `SUM(${col}${desde}:${col}${hasta})`, result: m } : 0;
  });
  for (let c = 1; c <= n + 13; c++) {
    pie.getCell(c).font = { bold: true };
    pie.getCell(c).fill = GRIS;
  }

  const anchos = n === 1 ? [24] : [16, 13, 60, 11];
  anchos.forEach((a, i) => (hoja.getColumn(i + 1).width = a));
  for (let c = n + 1; c <= n + 13; c++) {
    hoja.getColumn(c).width = c === n + 13 ? 15 : 12;
    hoja.getColumn(c).numFmt = formato;
  }
  hoja.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}
