import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { obtenerContexto } from "@/lib/data";
import { obtenerPedido } from "@/lib/data/pedidos";
import { decodificar } from "@/lib/formato";

/** El pedido en Excel (.xlsx), con los EAN como texto para que no se conviertan en 8,1E+11. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await obtenerContexto();
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url));
  const r = await obtenerPedido(ctx, decodificar((await params).id));
  if (!r) return new NextResponse("Pedido no encontrado", { status: 404 });
  const { pedido, lineas } = r;

  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet(`Pedido ${pedido.numero}`);
  const moneda = `#,##0.00 [$${pedido.moneda === "EUR" ? "€" : pedido.moneda}]`;
  hoja.addRow([`Pedido Nº ${pedido.numero} · ${pedido.marca}`]).font = { bold: true, size: 14 };
  hoja.addRow([`${pedido.distribuidor} · ${pedido.creadoEn.slice(0, 10)} · lista ${pedido.listaNombre}`]);
  hoja.addRow([]);
  const cabecera = hoja.addRow(["EAN", "Referencia", "Descripción", "Sección", "Formato", "Unidades", "Precio", "Total"]);
  cabecera.font = { bold: true };
  for (const l of lineas) {
    hoja.addRow([l.ean ?? "", l.referencia ?? "", l.descripcion, l.seccion, l.formato ?? "", l.unidades, l.precio, l.subtotal]);
  }
  const total = hoja.addRow(["", "", "TOTAL", "", "", pedido.unidades, null, pedido.total]);
  total.font = { bold: true };
  if (pedido.observaciones) {
    hoja.addRow([]);
    hoja.addRow(["Observaciones", pedido.observaciones]);
  }
  hoja.getColumn(1).numFmt = "@";
  hoja.getColumn(7).numFmt = moneda;
  hoja.getColumn(8).numFmt = moneda;
  [16, 14, 60, 22, 12, 11, 12, 14].forEach((w, i) => (hoja.getColumn(i + 1).width = w));

  const datos = await libro.xlsx.writeBuffer();
  return new NextResponse(datos as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pedido-${pedido.numero}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
