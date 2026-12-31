import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { anosConFacturas, codigosPorEan, excelDatos, ventasDelAno } from "@/lib/data/ventas";
import { PREFIJO_MARCA, repartirVentas, suma, sumarMeses, type FilaVentas, type Medida } from "@/lib/erp/ventas";

export const maxDuration = 60;

type Params = Promise<{ familia?: string; ver?: string; ano?: string }>;

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const TOTAL = "total";

/** Datos: unidades y euros facturados por producto y mes, con las filas del Excel de la carpeta Datos del Drive. */
export default async function AdminDatos({ searchParams }: { searchParams: Params }) {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const p = await searchParams;

  const marcas = ctx.marcas.filter((m) => PREFIJO_MARCA[m.slug]).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const familias = [...marcas.map((m) => ({ slug: m.slug, nombre: m.nombre })), { slug: TOTAL, nombre: "Total" }];
  const familia = familias.find((f) => f.slug === p.familia) ?? familias[0];
  const medida: Medida = p.ver === "euros" ? "euros" : "cantidad";
  const anos = await anosConFacturas();
  const ano = anos.find((a) => String(a) === p.ano) ?? anos[0];

  const enlace = (c: { familia?: string; ver?: Medida; ano?: number }) =>
    `/admin/datos?${new URLSearchParams({ familia: c.familia ?? familia.slug, ver: c.ver ?? medida, ano: String(c.ano ?? ano ?? "") })}`;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Datos</h2>
      <nav aria-label="Familias" className="flex flex-wrap gap-1 border-b border-borde">
        {familias.map((f) => (
          <Link
            key={f.slug}
            href={enlace({ familia: f.slug })}
            aria-current={f.slug === familia.slug ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2.5 font-semibold no-underline ${f.slug === familia.slug ? "border-acento text-acento" : "border-transparent text-suave"}`}
          >
            {f.nombre}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Ventas" className="flex flex-wrap gap-2">
          <Pildora href={enlace({ ver: "cantidad" })} activa={medida === "cantidad"}>Ventas x Cantidad</Pildora>
          <Pildora href={enlace({ ver: "euros" })} activa={medida === "euros"}>Ventas x €</Pildora>
        </nav>
        <nav aria-label="Año" className="flex flex-wrap gap-2">
          {anos.map((a) => (
            <Pildora key={a} href={enlace({ ano: a })} activa={a === ano}>{a}</Pildora>
          ))}
        </nav>
      </div>
      {ano === undefined ? (
        <p className="rounded-lg bg-white p-4 text-suave">Todavía no hay facturas. Impórtalas en ERP (facturas y stock).</p>
      ) : (
        <Ventas familia={familia} marcas={marcas} ano={ano} medida={medida} />
      )}
    </div>
  );
}

async function Ventas({ familia, marcas, ano, medida }: { familia: { slug: string; nombre: string }; marcas: { slug: string; nombre: string }[]; ano: number; medida: Medida }) {
  const ventas = await ventasDelAno(ano);

  if (familia.slug === TOTAL) {
    const filas = marcas.map((m) => {
      const meses = sumarMeses(repartirVentas(ventas[m.slug], medida, [], new Map()).flatMap((s) => s.filas));
      return { clave: m.slug, nombre: m.nombre, meses, total: suma(meses) };
    });
    return (
      <>
        <Tabla medida={medida} centimos columnas={["Familia"]} pie={sumarMeses(filas)} titulo={`Total ${ano}`}>
          <tbody>
            {filas.map((f) => (
              <tr key={f.clave} className="border-t border-borde">
                <th scope="row" className="px-3 py-2 text-left font-medium">{f.nombre}</th>
                <Numeros meses={f.meses} total={f.total} medida={medida} centimos />
              </tr>
            ))}
          </tbody>
        </Tabla>
        <Nota medida={medida} />
      </>
    );
  }

  const [excel, codigos] = await Promise.all([excelDatos(familia.nombre), codigosPorEan()]);
  const secciones = repartirVentas(ventas[familia.slug], medida, excel.secciones, codigos);
  const filas: FilaVentas[] = secciones.flatMap((s) => s.filas);
  return (
    <>
      {excel.error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No se pudo leer el Excel del Drive, así que se ven solo los productos vendidos. {excel.error}</p>}
      {filas.length === 0 ? (
        <p className="rounded-lg bg-white p-4 text-suave">No hay ventas de {familia.nombre} en {ano}.</p>
      ) : (
        <Tabla medida={medida} columnas={["EAN", "Ref.", "Descripción", "Tamaño"]} pie={sumarMeses(filas)} titulo={`${familia.nombre} ${ano}`}>
          {secciones.map((s, i) => (
            <tbody key={i}>
              <tr className="bg-marino text-white">
                <th colSpan={17} scope="colgroup" className="px-3 py-1.5 text-left text-xs font-semibold">{s.titulo}</th>
              </tr>
              {s.filas.map((f, j) => (
                <tr key={j} className="border-t border-borde hover:bg-[#f8fafb]">
                  <td className="px-3 py-1.5 tabular-nums text-suave">{f.ean ?? ""}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{f.referencia ?? ""}</td>
                  <td className="min-w-48 px-2 py-1.5">{f.descripcion}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap text-suave">{f.formato ?? ""}</td>
                  <Numeros meses={f.meses} total={f.total} medida={medida} />
                </tr>
              ))}
            </tbody>
          ))}
        </Tabla>
      )}
      <Nota medida={medida} archivo={excel.archivo} />
    </>
  );
}

function Pildora({ href, activa, children }: { href: string; activa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activa ? "page" : undefined}
      className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] font-medium no-underline ${activa ? "border-acento bg-acento text-white hover:text-white" : "border-[#c5ced8] bg-white text-tinta"}`}
    >
      {children}
    </Link>
  );
}

function numero(n: number, d: number) {
  return n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
}

/** Con céntimos solo en la pestaña Total: por producto no cabrían los 12 meses (el importe exacto sale al pasar el ratón). */
function Numeros({ meses, total, medida, centimos }: { meses: number[]; total: number; medida: Medida; centimos?: boolean }) {
  const d = centimos && medida === "euros" ? 2 : 0;
  const exacto = (n: number) => (medida === "euros" && n ? `${numero(n, 2)} €` : undefined);
  return (
    <>
      {meses.map((n, i) => (
        <td key={i} title={exacto(n)} className={`px-1.5 py-1.5 text-right tabular-nums ${n < 0 ? "text-red-700" : ""}`}>{n ? numero(n, d) : ""}</td>
      ))}
      <td title={exacto(total)} className="sticky right-0 border-l border-borde bg-white px-3 py-1.5 text-right font-semibold tabular-nums">{numero(total, d)}</td>
    </>
  );
}

function Tabla({ medida, centimos, columnas, pie, titulo, children }: { medida: Medida; centimos?: boolean; columnas: string[]; pie: number[]; titulo: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-borde bg-white">
      <table className="w-full text-[13px]">
        <caption className="sr-only">{titulo} · Ventas x {medida === "euros" ? "€" : "Cantidad"}</caption>
        <thead className="bg-[#e9edf1] text-xs font-semibold text-marino">
          <tr>
            {columnas.map((c) => <th key={c} scope="col" className="px-3 py-2.5 text-left">{c}</th>)}
            {MESES.map((m) => <th key={m} scope="col" className="px-1.5 py-2.5 text-right">{m}</th>)}
            <th scope="col" className="sticky right-0 border-l border-borde bg-[#e9edf1] px-3 py-2.5 text-right">TOTAL</th>
          </tr>
        </thead>
        {children}
        <tfoot>
          <tr className="border-t-2 border-borde bg-[#f4f6f8] font-semibold">
            <th scope="row" colSpan={columnas.length} className="px-3 py-2.5 text-left">{titulo}</th>
            <Numeros meses={pie} total={suma(pie)} medida={medida} centimos={centimos} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Nota({ medida, archivo }: { medida: Medida; archivo?: string | null }) {
  return (
    <p className="text-sm text-suave">
      {medida === "euros"
        ? "Importe neto de los productos facturados, sin IVA y con los abonos restados. No incluye portes, comisiones ni otros cargos."
        : "Unidades facturadas, incluidas las que van sin cargo (testers, regalos y muestras) y con los abonos restados."}{" "}
      Se actualiza al importar facturas en ERP.
      {archivo && ` Productos según «${archivo}», de la carpeta Datos del Drive.`}
    </p>
  );
}
