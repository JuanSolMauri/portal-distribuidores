"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const PESTANAS = [
  { href: "/inicio", nombre: "Home" },
  { href: "/marketing", nombre: "Marketing" },
  { href: "/mis-documentos", nombre: "My Documents" },
  { href: "/business-plan", nombre: "Business Plan" },
  { href: "/pedidos", nombre: "Order Form" },
  { href: "/pedidos/pendientes", nombre: "Orders Pending" },
  { href: "/facturas", nombre: "Invoices" },
  { href: "/contrato", nombre: "Contract" },
  { href: "/documentacion", nombre: "Documents" },
  { href: "/contacto", nombre: "Contact" },
] as const;

export function Navegacion({ interno }: { interno: boolean }) {
  const ruta = usePathname();
  const pestanas = interno ? [...PESTANAS, { href: "/admin", nombre: "Administración" }] : PESTANAS;
  return (
    <nav aria-label="Sections" className="flex gap-1 overflow-x-auto md:flex-col">
      {pestanas.map((p) => {
        // La pestaña más concreta gana: /pedidos/pendientes no marca también «Order Form».
        const coincide = (h: string) => ruta === h || ruta.startsWith(`${h}/`);
        const activa = coincide(p.href) && !pestanas.some((o) => o.href.length > p.href.length && o.href.startsWith(p.href) && coincide(o.href));
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={activa ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center rounded-lg px-3.5 no-underline ${
              activa ? "bg-acento-claro font-semibold text-acento-oscuro" : "text-[#33414f] hover:bg-white"
            }`}
          >
            {p.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
