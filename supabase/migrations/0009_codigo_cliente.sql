-- Número de cliente del ERP (TCLIENT.CODI, p. ej. 10017) y nombre comercial (TCLIENT.NOMCOM).
-- «nombre» sigue siendo el nombre de la carpeta del cliente en el Drive (Clientes/<nombre>).
-- Se puede ejecutar varias veces.

alter table public.distribuidores
  add column if not exists codigo_cliente integer,
  add column if not exists nombre_comercial text;

create unique index if not exists distribuidores_codigo_cliente on public.distribuidores (codigo_cliente)
  where codigo_cliente is not null;
