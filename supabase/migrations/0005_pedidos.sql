-- Pedidos con la lista de precios de cada distribuidor.
--
-- 1. listas_precios / productos_lista: cada lista es de una marca (p. ej. "Sergio Tacchini EU 2026")
--    y se importa desde un Excel del portal (Administración → Listas de precios).
-- 2. distribuidor_marca.lista_id: qué lista usa cada distribuidor para cada marca.
-- 3. pedidos / pedido_lineas: el distribuidor pide por unidades; el precio lo pone la base de datos
--    a partir de su lista (función crear_pedido), nunca el navegador.
--
-- Se puede ejecutar más de una vez.

-- ---------------------------------------------------------------------------
-- Listas de precios
-- ---------------------------------------------------------------------------

create table if not exists public.listas_precios (
  id uuid primary key default gen_random_uuid(),
  marca_id uuid not null references public.marcas(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 120),
  moneda text not null default 'EUR',
  archivo text,
  hoja text,
  importado_en timestamptz not null default now(),
  unique (marca_id, nombre)
);

create table if not exists public.productos_lista (
  id uuid primary key default gen_random_uuid(),
  lista_id uuid not null references public.listas_precios(id) on delete cascade,
  orden int not null,
  seccion text not null default '',
  referencia text,
  ean text,
  descripcion text not null,
  formato text,
  caja int check (caja is null or caja > 0),
  precio numeric(12, 2) not null check (precio > 0),
  pvp numeric(12, 2) check (pvp is null or pvp >= 0)
);

create index if not exists productos_lista_orden on public.productos_lista (lista_id, orden);

alter table public.distribuidor_marca
  add column if not exists lista_id uuid references public.listas_precios(id) on delete set null;

-- La lista asignada tiene que ser de la misma marca.
create or replace function public.comprobar_lista_marca()
returns trigger
language plpgsql
as $$
begin
  if new.lista_id is not null and not exists (
    select 1 from public.listas_precios l where l.id = new.lista_id and l.marca_id = new.marca_id
  ) then
    raise exception 'La lista de precios no es de esta marca.';
  end if;
  return new;
end
$$;

drop trigger if exists distribuidor_marca_lista on public.distribuidor_marca;
create trigger distribuidor_marca_lista
  before insert or update of lista_id, marca_id on public.distribuidor_marca
  for each row execute function public.comprobar_lista_marca();

-- Listas que puede usar el distribuidor del usuario (asignadas y de marcas vigentes).
create or replace function public.mis_listas()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select dm.lista_id
  from public.distribuidor_marca dm
  where dm.distribuidor_id = public.mi_distribuidor()
    and dm.lista_id is not null
    and dm.marca_id in (select public.mis_marcas())
$$;

/**
 * Guarda una lista de precios de una vez: si ya existe una con el mismo nombre en la marca,
 * se sustituyen sus productos (los distribuidores que la usan ven los precios nuevos al momento).
 * p_productos = [{"seccion", "referencia", "ean", "descripcion", "formato", "caja", "precio", "pvp"}, ...]
 */
create or replace function public.guardar_lista(
  p_marca uuid, p_nombre text, p_archivo text, p_hoja text, p_productos jsonb
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_lista uuid;
begin
  if coalesce(public.mi_rol() in ('admin', 'gestor'), false) is false then
    raise exception 'Solo administración o comercial pueden guardar listas de precios.';
  end if;
  if p_productos is null or jsonb_typeof(p_productos) <> 'array' or jsonb_array_length(p_productos) = 0 then
    raise exception 'La lista no tiene productos con precio.';
  end if;
  if jsonb_array_length(p_productos) > 5000 then
    raise exception 'La lista tiene demasiados productos (máximo 5.000).';
  end if;

  insert into public.listas_precios (marca_id, nombre, archivo, hoja)
  values (p_marca, trim(p_nombre), p_archivo, p_hoja)
  on conflict (marca_id, nombre) do update
    set archivo = excluded.archivo, hoja = excluded.hoja, importado_en = now()
  returning id into v_lista;

  delete from public.productos_lista where lista_id = v_lista;
  insert into public.productos_lista (lista_id, orden, seccion, referencia, ean, descripcion, formato, caja, precio, pvp)
  select v_lista, e.n::int, left(coalesce(e.v->>'seccion', ''), 120), left(nullif(e.v->>'referencia', ''), 60),
         left(nullif(e.v->>'ean', ''), 20), left(e.v->>'descripcion', 300), left(nullif(e.v->>'formato', ''), 40),
         nullif(e.v->>'caja', '')::int, (e.v->>'precio')::numeric(12, 2), nullif(e.v->>'pvp', '')::numeric(12, 2)
  from jsonb_array_elements(p_productos) with ordinality as e(v, n);

  return v_lista;
end
$$;

-- ---------------------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.estado_pedido as enum ('enviado', 'en_proceso', 'servido', 'cancelado');
exception when duplicate_object then null;
end $$;

create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  distribuidor_id uuid not null references public.distribuidores(id) on delete restrict,
  marca_id uuid not null references public.marcas(id) on delete restrict,
  lista_id uuid references public.listas_precios(id) on delete set null,
  lista_nombre text not null,
  creado_por uuid references auth.users(id) on delete set null,
  creado_por_nombre text not null,
  estado public.estado_pedido not null default 'enviado',
  observaciones text check (observaciones is null or char_length(observaciones) <= 1000),
  moneda text not null default 'EUR',
  unidades int not null check (unidades > 0),
  total numeric(14, 2) not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists pedidos_distribuidor on public.pedidos (distribuidor_id, creado_en desc);

-- Copia de cada línea en el momento del pedido: si la lista cambia después, el pedido no cambia.
create table if not exists public.pedido_lineas (
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  linea int not null,
  seccion text not null default '',
  referencia text,
  ean text,
  descripcion text not null,
  formato text,
  unidades int not null check (unidades > 0),
  precio numeric(12, 2) not null,
  subtotal numeric(14, 2) not null,
  primary key (pedido_id, linea)
);

/**
 * Crea un pedido. p_lineas = [{"producto": "<id de productos_lista>", "unidades": 12}, ...]
 * - Un distribuidor pide para su empresa; el equipo interno puede pedir en nombre de cualquiera.
 * - La marca tiene que estar autorizada y con lista asignada; los precios salen de esa lista.
 */
create or replace function public.crear_pedido(
  p_distribuidor uuid,
  p_marca uuid,
  p_lineas jsonb,
  p_observaciones text default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_distribuidor uuid;
  v_lista public.listas_precios;
  v_pedido uuid;
  v_nombre text;
  v_unidades int;
  v_total numeric;
  v_lineas int;
begin
  if auth.uid() is null then
    raise exception 'Hay que entrar en el portal para hacer un pedido.';
  end if;

  if public.es_interno() then
    v_distribuidor := p_distribuidor;
    if v_distribuidor is null then
      raise exception 'Elige para qué distribuidor es el pedido.';
    end if;
    if not exists (
      select 1 from public.distribuidor_marca dm join public.distribuidores d on d.id = dm.distribuidor_id
      where dm.distribuidor_id = v_distribuidor and dm.marca_id = p_marca and dm.activa and d.activo
        and dm.fecha_inicio <= current_date and (dm.fecha_fin is null or dm.fecha_fin >= current_date)
    ) then
      raise exception 'Este distribuidor no tiene autorizada esta marca.';
    end if;
  else
    v_distribuidor := public.mi_distribuidor();
    if v_distribuidor is null or (p_distribuidor is not null and p_distribuidor <> v_distribuidor) then
      raise exception 'No puedes hacer pedidos para otro distribuidor.';
    end if;
    if p_marca not in (select public.mis_marcas()) then
      raise exception 'Esta marca no está autorizada para tu empresa.';
    end if;
  end if;

  select l.* into v_lista
  from public.distribuidor_marca dm join public.listas_precios l on l.id = dm.lista_id
  where dm.distribuidor_id = v_distribuidor and dm.marca_id = p_marca;
  if v_lista.id is null then
    raise exception 'Todavía no hay lista de precios asignada para esta marca.';
  end if;

  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'El pedido no tiene ninguna línea.';
  end if;
  if jsonb_array_length(p_lineas) > 2000 then
    raise exception 'El pedido tiene demasiadas líneas.';
  end if;

  -- Cada línea tiene que ser de la lista asignada y con unidades enteras entre 1 y 100.000.
  if exists (
    select 1 from jsonb_array_elements(p_lineas) e
    where jsonb_typeof(e->'unidades') <> 'number'
       or (e->>'unidades')::numeric <> floor((e->>'unidades')::numeric)
       or (e->>'unidades')::numeric not between 1 and 100000
       or (e->>'producto') is null
       or (e->>'producto') !~ '^[0-9a-f-]{36}$'
       or not exists (select 1 from public.productos_lista p where p.id = (e->>'producto')::uuid and p.lista_id = v_lista.id)
  ) then
    raise exception 'Alguna línea del pedido no es válida o ya no está en tu lista de precios. Recarga la página.';
  end if;
  if (select count(distinct e->>'producto') from jsonb_array_elements(p_lineas) e) <> jsonb_array_length(p_lineas) then
    raise exception 'Hay un producto repetido en el pedido.';
  end if;

  select coalesce(nombre, '') into v_nombre from public.perfiles where id = auth.uid();

  select sum((e->>'unidades')::int), sum(round(p.precio * (e->>'unidades')::int, 2)), count(*)
    into v_unidades, v_total, v_lineas
  from jsonb_array_elements(p_lineas) e
  join public.productos_lista p on p.id = (e->>'producto')::uuid;

  insert into public.pedidos (distribuidor_id, marca_id, lista_id, lista_nombre, creado_por, creado_por_nombre,
                              observaciones, moneda, unidades, total)
  values (v_distribuidor, p_marca, v_lista.id, v_lista.nombre, auth.uid(), coalesce(v_nombre, ''),
          nullif(left(trim(coalesce(p_observaciones, '')), 1000), ''), v_lista.moneda, v_unidades, v_total)
  returning id into v_pedido;

  insert into public.pedido_lineas (pedido_id, linea, seccion, referencia, ean, descripcion, formato, unidades, precio, subtotal)
  select v_pedido, row_number() over (order by p.orden), p.seccion, p.referencia, p.ean, p.descripcion, p.formato,
         (e->>'unidades')::int, p.precio, round(p.precio * (e->>'unidades')::int, 2)
  from jsonb_array_elements(p_lineas) e
  join public.productos_lista p on p.id = (e->>'producto')::uuid;

  return v_pedido;
end
$$;

-- ---------------------------------------------------------------------------
-- Permisos (RLS)
-- ---------------------------------------------------------------------------

alter table public.listas_precios enable row level security;
alter table public.productos_lista enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_lineas enable row level security;

drop policy if exists listas_leer on public.listas_precios;
create policy listas_leer on public.listas_precios for select
  using (public.es_interno() or id in (select public.mis_listas()));
drop policy if exists listas_gestion on public.listas_precios;
create policy listas_gestion on public.listas_precios for all
  using (public.mi_rol() in ('admin', 'gestor')) with check (public.mi_rol() in ('admin', 'gestor'));

drop policy if exists productos_lista_leer on public.productos_lista;
create policy productos_lista_leer on public.productos_lista for select
  using (public.es_interno() or lista_id in (select public.mis_listas()));
drop policy if exists productos_lista_gestion on public.productos_lista;
create policy productos_lista_gestion on public.productos_lista for all
  using (public.mi_rol() in ('admin', 'gestor')) with check (public.mi_rol() in ('admin', 'gestor'));

-- Pedidos: el distribuidor ve los de su empresa; el equipo interno, todos.
-- Se crean solo con crear_pedido(); el estado lo cambia administración o el equipo comercial.
drop policy if exists pedidos_leer on public.pedidos;
create policy pedidos_leer on public.pedidos for select
  using (public.es_interno() or distribuidor_id = public.mi_distribuidor());
drop policy if exists pedidos_estado on public.pedidos;
create policy pedidos_estado on public.pedidos for update
  using (public.mi_rol() in ('admin', 'gestor')) with check (public.mi_rol() in ('admin', 'gestor'));
drop policy if exists pedidos_borrar on public.pedidos;
create policy pedidos_borrar on public.pedidos for delete
  using (public.mi_rol() = 'admin');

drop policy if exists pedido_lineas_leer on public.pedido_lineas;
create policy pedido_lineas_leer on public.pedido_lineas for select
  using (exists (
    select 1 from public.pedidos p
    where p.id = pedido_id and (public.es_interno() or p.distribuidor_id = public.mi_distribuidor())
  ));

grant select on public.listas_precios, public.productos_lista, public.pedidos, public.pedido_lineas to authenticated;
grant insert, update, delete on public.listas_precios, public.productos_lista to authenticated;
grant update (estado, actualizado_en) on public.pedidos to authenticated;
grant delete on public.pedidos to authenticated;
grant execute on function public.crear_pedido(uuid, uuid, jsonb, text) to authenticated;
grant execute on function public.mis_listas() to authenticated;
grant execute on function public.guardar_lista(uuid, text, text, text, jsonb) to authenticated;
revoke execute on function public.guardar_lista(uuid, text, text, text, jsonb) from anon, public;
revoke all on public.listas_precios, public.productos_lista, public.pedidos, public.pedido_lineas from anon;
revoke execute on function public.crear_pedido(uuid, uuid, jsonb, text) from anon, public;
