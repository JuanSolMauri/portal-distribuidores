import Link from "next/link";
import { listarCategorias, listarMateriales } from "@/lib/data";
import { formatoTamano, tipoArchivo, tipoVista } from "@/lib/formato";
import { Miniatura } from "@/components/miniatura";
import { descripcionesErp, eanDeTitulo } from "@/lib/data/imagenes";
import type { Ambito, Contexto } from "@/lib/types";

interface Props {
  ctx: Contexto;
  ambito: Ambito;
  /** Ruta de la página, para construir los filtros. */
  ruta: string;
  titulo: string;
  descripcion: string;
  marca?: string;
  categoria?: string;
  aviso?: string;
  /** Página de una sola categoría (Invoices): sin filtro de tipo. */
  soloCategoria?: boolean;
  /** Dentro de otra página (Invoices), el título va como subtítulo. */
  subseccion?: boolean;
}

const chip = (activo: boolean) =>
  `inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] no-underline ${
    activo ? "border-acento bg-acento font-semibold text-white hover:text-white" : "border-[#c5ced8] bg-white text-tinta"
  }`;

/** Lista de materiales con filtros por marca y categoría y botón de descarga. */
export async function Biblioteca({ ctx, ambito, ruta, titulo, descripcion, marca, categoria, aviso, soloCategoria = false, subseccion = false }: Props) {
  // La marca se elige arriba, en la barra de marcas; sin elegir, la primera.
  const marcaSel = ctx.marcas.find((m) => m.slug === marca) ?? ctx.marcas[0];

  const enlace = (c?: string) => {
    const q = new URLSearchParams();
    if (marcaSel) q.set("marca", marcaSel.slug);
    if (c && !soloCategoria) q.set("categoria", c);
    const s = q.toString();
    return s ? `${ruta}?${s}` : ruta;
  };

  const [categorias, lista] = await Promise.all([listarCategorias(ambito), listarMateriales(ctx, { ambito })]);
  // En las carpetas de cliente, lo que no es de ninguna marca se ve con todas.
  const todos = lista.filter((m) => !marcaSel || m.marcaId === marcaSel.id || (ambito === "cliente" && !m.marcaId));
  const cuenta = (slug: string) => todos.filter((m) => m.categoria === slug).length;
  // Sin «All»: por defecto, el primer tipo con archivos (Presentation, si tiene).
  const tipo = soloCategoria
    ? categoria
    : (categorias.find((c) => c.slug === categoria) ?? categorias.find((c) => cuenta(c.slug) > 0) ?? categorias[0])?.slug;
  const materiales = tipo ? todos.filter((m) => m.categoria === tipo) : todos;
  // Fotos de producto: el EAN del nombre del archivo y su descripción del ERP, sin tamaño ni fecha.
  const esFoto = (m: { categoria: string }) => m.categoria === "fotos-del-producto";
  const descripcionErp = await descripcionesErp(
    materiales.filter(esFoto).map((m) => eanDeTitulo(m.titulo)).filter((e): e is string => !!e),
  );
  const nombreMarca = new Map(ctx.marcas.map((m) => [m.id, m.nombre]));
  const nombreCategoria = new Map(categorias.map((c) => [c.slug, c.nombre]));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        {subseccion ? <h2 className="text-lg font-semibold">{titulo}</h2> : <h1 className="text-2xl font-semibold">{titulo}</h1>}
        <p className="text-suave">{descripcion}</p>
      </div>

      {aviso === "demo" && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">
          Demo mode has no real files. With Supabase connected, this button downloads the file through a link that expires in 5 minutes.
        </p>
      )}

      {!soloCategoria && (
      <div className="flex flex-col gap-2">
        <span className="text-xs text-suave">Type</span>
        <div className="flex flex-wrap gap-2">
          {categorias.map((c) => (
            <Link key={c.slug} href={enlace(c.slug)} className={chip(tipo === c.slug)}>
              {c.nombre} ({cuenta(c.slug)})
            </Link>
          ))}
        </div>
      </div>
      )}

      {materiales.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#c5ced8] bg-white p-8 text-center text-suave">
          Nothing here yet{marcaSel ? ` for ${marcaSel.nombre}` : ""}{tipo ? ` in ${nombreCategoria.get(tipo) ?? "this category"}` : ""}. It will appear here once published.
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {materiales.map((m) => (
            <li key={m.id} className="flex flex-col overflow-hidden rounded-xl border border-borde bg-white">
              {ctx.modo !== "demo" && tipoVista(m.mime, m.rutaArchivo) === "imagen" ? (
                <Link
                  href={`/ver/${encodeURIComponent(m.id)}?volver=${encodeURIComponent(ruta)}`}
                  aria-label={`View ${m.titulo}`}
                  className="flex h-40 items-center justify-center border-b border-borde bg-white p-2 text-xs font-semibold tracking-wide text-suave no-underline"
                >
                  <Miniatura
                    src={`/api/miniatura/${encodeURIComponent(m.id)}?v=${encodeURIComponent(m.publicadoEn)}`}
                    alt={m.titulo}
                    texto={tipoArchivo(m.mime, m.rutaArchivo)}
                  />
                </Link>
              ) : (
                <div className="flex h-24 items-center justify-center bg-[#e3eaf0] text-xs font-semibold tracking-wide text-suave">
                  {tipoArchivo(m.mime, m.rutaArchivo)}
                </div>
              )}
              <div className="flex flex-1 flex-col gap-1 p-3.5">
                {esFoto(m) ? (
                  (() => {
                    const ean = eanDeTitulo(m.titulo);
                    const texto = ean ? descripcionErp.get(ean) : undefined;
                    return (
                      <>
                        <span className="font-semibold break-words">{ean ?? m.titulo}</span>
                        {texto && <span className="text-sm break-words">{texto}</span>}
                        <span className="text-xs text-suave">{m.marcaId ? nombreMarca.get(m.marcaId) : null}</span>
                      </>
                    );
                  })()
                ) : (
                  <>
                    <span className="font-semibold break-words">{m.titulo}</span>
                    <span className="text-xs text-suave">
                      {[m.marcaId ? nombreMarca.get(m.marcaId) : null, nombreCategoria.get(m.categoria) ?? m.categoria].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-xs text-suave">
                      {formatoTamano(m.tamanoBytes)} · {new Date(m.publicadoEn).toLocaleDateString("en-GB")}
                    </span>
                  </>
                )}
                <div className="mt-3 flex gap-2">
                {tipoVista(m.mime, m.rutaArchivo) && (
                  <Link
                    href={`/ver/${encodeURIComponent(m.id)}?volver=${encodeURIComponent(ruta)}`}
                    className="flex min-h-10 flex-1 items-center justify-center rounded-lg border border-acento font-semibold no-underline"
                  >
                    View
                  </Link>
                )}
                <a
                  href={`/api/descargar/${encodeURIComponent(m.id)}?volver=${encodeURIComponent(ruta)}`}
                  className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-acento font-semibold text-white no-underline hover:bg-acento-oscuro hover:text-white"
                >
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 20h16" />
                  </svg>
                  Download
                </a>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
