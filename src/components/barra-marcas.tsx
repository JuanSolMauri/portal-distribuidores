"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Marca } from "@/lib/types";

/** Páginas donde las marcas de arriba sirven de filtro. */
const CON_FILTRO = ["/marketing", "/mis-documentos", "/facturas"];

/** Marcas del usuario. En Marketing y documentos se pulsan para elegir la marca (por defecto, la primera). */
export function BarraMarcas({ marcas, etiqueta }: { marcas: Pick<Marca, "id" | "slug" | "nombre">[]; etiqueta: string }) {
  const ruta = usePathname();
  const params = useSearchParams();
  const filtra = CON_FILTRO.includes(ruta) && marcas.length > 0;
  const activa = filtra ? (marcas.find((m) => m.slug === params.get("marca")) ?? marcas[0]).slug : null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-borde bg-white px-6 py-2.5">
      <span className="mr-1 text-xs text-suave">{etiqueta}</span>
      {marcas.length === 0 && <span className="text-xs text-suave">none yet</span>}
      {marcas.map((m) =>
        filtra ? (
          <Link
            key={m.id}
            href={`${ruta}?marca=${encodeURIComponent(m.slug)}`}
            aria-current={activa === m.slug ? "true" : undefined}
            className={`rounded-full border border-acento px-3 py-1 text-[13px] font-medium no-underline ${
              activa === m.slug ? "bg-acento text-white hover:text-white" : "text-acento"
            }`}
          >
            {m.nombre}
          </Link>
        ) : (
          <span key={m.id} className="rounded-full border border-acento px-3 py-1 text-[13px] font-medium text-acento">
            {m.nombre}
          </span>
        ),
      )}
    </div>
  );
}
