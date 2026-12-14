import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { salir } from "@/app/acciones";
import { BarraDemo } from "@/components/barra-demo";
import { Navegacion } from "@/components/navegacion";
import { COOKIE_DEMO, obtenerAcceso } from "@/lib/data";
import { usuarioDemoPorDefecto, usuariosDemo } from "@/lib/data/demo";
import { esInterno } from "@/lib/types";

export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  const acceso = await obtenerAcceso();
  if (!("ctx" in acceso)) {
    const q = new URLSearchParams({ motivo: acceso.motivo });
    if (acceso.detalle) q.set("detalle", acceso.detalle.slice(0, 200));
    redirect(acceso.motivo === "sin-sesion" ? "/login" : `/login?${q}`);
  }
  const { ctx } = acceso;
  const claveDemo = (await cookies()).get(COOKIE_DEMO)?.value ?? usuarioDemoPorDefecto;

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-marino px-6 py-3.5 text-white">
        <div className="flex flex-col">
          <span className="text-[15px] font-semibold">Distributor Portal</span>
          <span className="text-xs text-[#b8c7d6]">Danbel Group</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[13px] font-semibold">{ctx.distribuidor?.nombre ?? "Internal team"}</span>
            <span className="text-xs text-[#b8c7d6]">
              {ctx.distribuidor ? `${ctx.distribuidor.pais} · ` : ""}
              {ctx.usuario.nombre}
            </span>
          </div>
          {ctx.modo === "supabase" && (
            <form action={salir}>
              <button className="min-h-9 rounded-md border border-white/30 px-3 text-[13px] hover:bg-white/10">Sign out</button>
            </form>
          )}
        </div>
      </header>

      {ctx.modo === "demo" && (
        <BarraDemo
          actual={claveDemo}
          opciones={Object.entries(usuariosDemo).map(([clave, u]) => ({ clave, nombre: u.usuario.nombre }))}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-borde bg-white px-6 py-2.5">
        <span className="mr-1 text-xs text-suave">{esInterno(ctx.usuario.rol) ? "Brands:" : "Authorised brands:"}</span>
        {ctx.marcas.length === 0 && <span className="text-xs text-suave">none yet</span>}
        {ctx.marcas.map((m) => (
          <span key={m.id} className="rounded-full border border-acento px-3 py-1 text-[13px] font-medium text-acento">
            {m.nombre}
          </span>
        ))}
      </div>

      <div className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-[1360px] px-4 md:px-6">
          <Navegacion interno={esInterno(ctx.usuario.rol)} />
        </div>
      </div>

      <main className="mx-auto min-w-0 max-w-[1360px] p-4 md:p-6">{children}</main>
    </div>
  );
}
