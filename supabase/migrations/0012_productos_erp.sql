-- Descripción de cada producto (por EAN) sacada del ERP (tmatpr.dbf: BARRES → descripción).
-- Se rellena al importar facturas o stock en Administración → ERP.
-- La ve cualquier usuario del portal: en Marketing → Product Photos sale debajo del EAN.
-- Se puede ejecutar varias veces.

create table if not exists public.productos_erp (
  ean text primary key check (ean ~ '^[0-9]{8,14}$'),
  codigo text,
  descripcion text not null,
  actualizado_en timestamptz not null default now()
);

alter table public.productos_erp enable row level security;

drop policy if exists productos_erp_ver on public.productos_erp;
create policy productos_erp_ver on public.productos_erp for select
  using (auth.uid() is not null);

drop policy if exists productos_erp_gestion on public.productos_erp;
create policy productos_erp_gestion on public.productos_erp for all
  using (public.mi_rol() in ('admin', 'gestor'))
  with check (public.mi_rol() in ('admin', 'gestor'));

grant select, insert, update, delete on public.productos_erp to authenticated;
revoke all on public.productos_erp from anon;
