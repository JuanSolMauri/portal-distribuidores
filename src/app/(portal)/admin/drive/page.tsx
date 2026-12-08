import { redirect } from "next/navigation";
import { obtenerContexto } from "@/lib/data";
import { configuracionDrive } from "@/lib/drive";
import { Sincronizar } from "./sincronizar";

export default async function AdminDrive() {
  const ctx = await obtenerContexto();
  if (!ctx) redirect("/login");
  const cfg = configuracionDrive();
  const puede = ctx.modo === "supabase" && cfg.ok && ["admin", "marketing"].includes(ctx.usuario.rol);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 rounded-xl border border-borde bg-white p-5 text-sm">
        <h2 className="text-lg font-semibold">Sincronizar con Google Drive</h2>
        <p className="text-suave">
          Copia al portal lo que haya en la carpeta del Drive, con la misma estructura:
        </p>
        <ul className="list-disc pl-5 text-suave">
          <li><strong>Comun / Marca / Carpeta</strong>: lo ven todos los clientes con esa marca.</li>
          <li><strong>Clientes / Cliente / Carpeta</strong>: solo lo ve ese cliente. El cliente tiene que existir en «Clientes y usuarios» con el mismo nombre.</li>
          <li>Las carpetas se llaman como en el portal: Presentacion, Fotos del Producto, Logotipos, Videos de Presentacion, Material PLV, Lista de Precios, Contrato, Business Plan, Forecast.</li>
          <li>Las presentaciones y documentos de Google se copian como PDF y las hojas de cálculo como Excel. Máximo 50 MB por archivo.</li>
          <li>Lo que subas a mano en «Archivos» no se toca. Si el Drive tiene un archivo con el mismo nombre en la misma carpeta, no se duplica: el del portal pasa a seguir al del Drive.</li>
        </ul>
        {cfg.ok ? (
          <p className="text-suave">
            Conectado. La carpeta del Drive tiene que estar compartida (como lector) con <code className="break-all">{cfg.email}</code>.
          </p>
        ) : (
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
            Falta conectar el Drive. En Vercel hay que añadir: {cfg.falta.join(" y ")}.
          </p>
        )}
      </div>
      <Sincronizar puede={puede} />
    </div>
  );
}
