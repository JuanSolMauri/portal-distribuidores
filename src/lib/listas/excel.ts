import "server-only";
import ExcelJS from "exceljs";
import { interpretarHoja, type Celda, type HojaLeida } from "./interpretar";

/** Valor visible de una celda de ExcelJS: números como número, el resto como texto. */
function valorCelda(v: ExcelJS.CellValue): Celda {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v) return valorCelda((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join("");
    if ("text" in v) return String((v as ExcelJS.CellHyperlinkValue).text);
    if ("error" in v) return null;
  }
  return null;
}

/** Lee todas las hojas de un .xlsx y devuelve lo que se ha reconocido en cada una. */
export async function leerListaExcel(datos: ArrayBuffer): Promise<HojaLeida[]> {
  return (await leerFilasExcel(datos)).map((h) => interpretarHoja(h.hoja, h.filas));
}

/** Filas de cada hoja visible de un .xlsx, con los valores tal como se ven. */
export async function leerFilasExcel(datos: ArrayBuffer): Promise<{ hoja: string; filas: Celda[][] }[]> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(datos);
  const hojas: { hoja: string; filas: Celda[][] }[] = [];
  libro.eachSheet((hoja) => {
    if (hoja.state && hoja.state !== "visible") return;
    const filas: Celda[][] = [];
    hoja.eachRow({ includeEmpty: false }, (fila) => {
      const celdas: Celda[] = [];
      for (let c = 1; c <= fila.cellCount; c++) {
        const celda = fila.getCell(c);
        // En celdas combinadas solo cuenta la primera; las demás repiten su valor.
        celdas.push(celda.isMerged && celda.master !== celda ? null : valorCelda(celda.value));
      }
      filas.push(celdas);
    });
    hojas.push({ hoja: hoja.name, filas });
  });
  return hojas;
}
