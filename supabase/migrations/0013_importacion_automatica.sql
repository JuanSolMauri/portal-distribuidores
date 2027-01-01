-- Importación automática de facturas (Vercel Schedules → /api/cron/facturas).
-- La tarea entra con la clave secreta de Supabase (rol service_role), sin usuario.
-- Solo se le da acceso a las tablas que necesita. Se puede ejecutar varias veces.

grant usage on schema public to service_role;
grant select, insert, update, delete on
  public.configuracion, public.facturas, public.factura_lineas, public.productos_erp
  to service_role;
