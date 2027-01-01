import { redirect } from "next/navigation";
import { Mensaje } from "@/components/mensaje";
import { obtenerContexto } from "@/lib/data";
import { estadoErp } from "@/lib/data/facturas";
import { configuracionDrive } from "@/lib/drive";
import { fecha } from "@/lib/formato";
import { faltaParaAutomatico } from "@/lib/supabase/servicio";
import { guardarCarpeta, guardarCarpetaStock, importarErp, importarStock } from "./acciones";

export const maxDuration = 60;

type Params = Promise<{ ok?: string; error?: string }>;

export default async function AdminErp({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const { ok, error } = await searchParams;
  const demo = ctx.modo === "demo";
  const puede = !demo && ["admin", "gestor"].includes(ctx.usuario.rol);
  const estado = await estadoErp();
  const cfg = configuracionDrive();
  const falta = faltaParaAutomatico();

  return (
    <div className="flex flex-col gap-5">
      <Mensaje ok={ok} error={error} />
      <div className="flex flex-col gap-3 rounded-xl border border-borde bg-white p-5 text-sm">
        <h2 className="text-lg font-semibold">Programa de gestión (ERP)</h2>
        <p className="text-suave">
          Copia al portal las facturas del programa de gestión (tfactures, tlinfac y tclient de la carpeta DADES del Drive).
          Cada distribuidor ve en <strong>Invoices</strong> las facturas de su <strong>Nº de cliente</strong>; el equipo interno las ve todas.
          Se importan solas cada hora, de 7:00 a 21:00, si el ERP ha cambiado en el Drive. Con «Importar facturas» las traes al momento.
        </p>
        {cfg.ok && (
          <p className="text-suave">
            La carpeta DADES tiene que estar compartida como lector con <code className="break-all">{cfg.email}</code>.
          </p>
        )}
        <p>
          {estado.facturas} facturas en el portal
          {estado.importadoEn ? ` · última importación ${fecha(estado.importadoEn, true)}` : ""}.
        </p>

        {falta.length > 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
            Importación automática sin activar. Falta en Vercel: {falta.join(", ")}. Mientras tanto, usa el botón.
          </p>
        ) : estado.automatico?.error ? (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
            La última importación automática ({fecha(estado.automatico.revisado, true)}) falló: {estado.automatico.error}
          </p>
        ) : (
          <p className="text-suave">
            Importación automática activada{estado.automatico ? ` · última revisión ${fecha(estado.automatico.revisado, true)}` : ". Todavía no se ha ejecutado"}.
          </p>
        )}

        <form action={guardarCarpeta} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-80 flex-1 flex-col gap-1 text-suave">
            Carpeta DADES (enlace de Google Drive)
            <input
              name="carpeta"
              defaultValue={estado.carpeta ? `https://drive.google.com/drive/folders/${estado.carpeta}` : ""}
              placeholder="https://drive.google.com/drive/folders/…"
              className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta"
            />
          </label>
          <button disabled={!puede} className="h-10 rounded-lg border border-acento px-4 font-semibold text-acento disabled:opacity-50">Guardar carpeta</button>
        </form>

        <form action={importarErp}>
          <button disabled={!puede || !estado.carpeta} className="h-11 rounded-lg bg-acento px-5 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50">
            Importar facturas
          </button>
        </form>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-borde bg-white p-5 text-sm">
        <h2 className="text-lg font-semibold">Stock</h2>
        <p className="text-suave">
          Copia al portal el stock del programa de gestión: un archivo .dbf con una fila por artículo (columnas <strong>CODI</strong> y <strong>STOCK</strong>), como TstockJoan.dbf.
          El EAN de cada código se toma de <strong>tmatpr.dbf</strong> de la carpeta DADES; solo se importan esos artículos. El stock solo lo ve el equipo interno en el Order Form, nunca los distribuidores.
          Sustituye el stock anterior (también el importado desde Excel).
        </p>
        <p>
          {estado.stockProductos} productos con stock en el portal
          {estado.stockEn ? ` · última importación ${fecha(estado.stockEn, true)}` : ""}
          {estado.stockArchivo ? ` (${estado.stockArchivo})` : ""}.
        </p>

        <form action={guardarCarpetaStock} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-80 flex-1 flex-col gap-1 text-suave">
            Carpeta del archivo de stock (vacío = la carpeta DADES de arriba)
            <input
              name="carpeta"
              defaultValue={estado.carpetaStock ? `https://drive.google.com/drive/folders/${estado.carpetaStock}` : ""}
              placeholder="https://drive.google.com/drive/folders/…"
              className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta"
            />
          </label>
          <label className="flex w-56 flex-col gap-1 text-suave">
            Archivo
            <input
              name="archivo"
              defaultValue={estado.archivoStock ?? "TstockJoan.dbf"}
              className="h-10 rounded-lg border border-borde bg-white px-3 text-tinta"
            />
          </label>
          <button disabled={!puede} className="h-10 rounded-lg border border-acento px-4 font-semibold text-acento disabled:opacity-50">Guardar</button>
        </form>

        <form action={importarStock}>
          <button disabled={!puede || !estado.carpeta} className="h-11 rounded-lg bg-acento px-5 font-semibold text-white hover:bg-acento-oscuro disabled:opacity-50">
            Importar stock
          </button>
        </form>
      </div>
    </div>
  );
}
