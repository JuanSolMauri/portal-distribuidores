-- Stock por producto (EAN) y marca. Solo lo ve el equipo interno: en el Order Form
-- de los distribuidores no aparece. Se importa desde un Excel (Administración → Listas de precios).
-- Se puede ejecutar varias veces.

create table if not exists public.stock_productos (
  marca_id uuid not null references public.marcas(id) on delete cascade,
  ean text not null check (ean ~ '^[0-9]{8,14}$'),
  unidades integer not null,
  archivo text,
  actualizado_en timestamptz not null default now(),
  primary key (marca_id, ean)
);

alter table public.stock_productos enable row level security;

drop policy if exists stock_ver on public.stock_productos;
create policy stock_ver on public.stock_productos for select
  using (public.es_interno());

drop policy if exists stock_gestion on public.stock_productos;
create policy stock_gestion on public.stock_productos for all
  using (public.mi_rol() in ('admin', 'gestor'))
  with check (public.mi_rol() in ('admin', 'gestor'));

grant select, insert, update, delete on public.stock_productos to authenticated;
revoke all on public.stock_productos from anon;
