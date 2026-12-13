-- Facturas del programa de gestión (ERP, ficheros DBF de la carpeta DADES del Drive).
-- Se copian con «Importar del ERP» en Administración. El equipo interno ve todas;
-- cada distribuidor solo las de su número de cliente (distribuidores.codigo_cliente).
-- Se puede ejecutar varias veces.

create table if not exists public.configuracion (
  clave text primary key,
  valor text not null,
  actualizado_en timestamptz not null default now()
);
alter table public.configuracion enable row level security;
drop policy if exists configuracion_admin on public.configuracion;
create policy configuracion_admin on public.configuracion for all
  using (public.mi_rol() in ('admin', 'gestor'))
  with check (public.mi_rol() in ('admin', 'gestor'));
grant select, insert, update, delete on public.configuracion to authenticated;
revoke all on public.configuracion from anon;

create table if not exists public.facturas (
  id text primary key,                 -- «A-2026-58»: serie, ejercicio y número
  serie text not null,
  ejercicio integer not null,
  numero integer not null,
  codigo_cliente integer not null,
  cliente_nombre text,
  fecha date,
  base numeric(14, 2) not null default 0,
  iva_pct numeric(5, 2) not null default 0,
  cuota_iva numeric(14, 2) not null default 0,
  recargo numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  referencia text,
  importado_en timestamptz not null default now()
);
create index if not exists facturas_cliente on public.facturas (codigo_cliente, fecha desc);

create table if not exists public.factura_lineas (
  factura_id text not null references public.facturas(id) on delete cascade,
  linea integer not null,
  material text,
  descripcion text,
  cantidad numeric(12, 2) not null default 0,
  precio numeric(14, 3) not null default 0,
  dto numeric(6, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  regalo boolean not null default false,
  albaran integer,
  primary key (factura_id, linea)
);

alter table public.facturas enable row level security;
alter table public.factura_lineas enable row level security;

create or replace function public.mi_codigo_cliente()
returns integer
language sql stable security definer set search_path = public
as $$
  select codigo_cliente from public.distribuidores where id = public.mi_distribuidor()
$$;

drop policy if exists facturas_ver on public.facturas;
create policy facturas_ver on public.facturas for select
  using (public.es_interno() or codigo_cliente = public.mi_codigo_cliente());
drop policy if exists facturas_gestion on public.facturas;
create policy facturas_gestion on public.facturas for all
  using (public.mi_rol() in ('admin', 'gestor'))
  with check (public.mi_rol() in ('admin', 'gestor'));

drop policy if exists factura_lineas_ver on public.factura_lineas;
create policy factura_lineas_ver on public.factura_lineas for select
  using (exists (select 1 from public.facturas f where f.id = factura_id));
drop policy if exists factura_lineas_gestion on public.factura_lineas;
create policy factura_lineas_gestion on public.factura_lineas for all
  using (public.mi_rol() in ('admin', 'gestor'))
  with check (public.mi_rol() in ('admin', 'gestor'));

grant select, insert, update, delete on public.facturas, public.factura_lineas to authenticated;
grant execute on function public.mi_codigo_cliente() to authenticated;
revoke all on public.facturas, public.factura_lineas from anon;
