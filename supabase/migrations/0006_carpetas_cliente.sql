-- Carpetas de cliente por marca: Clientes/<Cliente>/<Marca>/<Carpeta>.
-- El esquema ya permite material de cliente con marca (marca_id + distribuidor_id);
-- aquí solo se añaden las dos carpetas nuevas que usa el Drive.
-- Se puede ejecutar varias veces.

insert into public.categorias_marketing (slug, nombre, ambito, orden) values
  ('documentos', 'Documentos', 'cliente', 14),
  ('order-form', 'Order Form', 'cliente', 15)
on conflict (slug) do update set nombre = excluded.nombre, ambito = excluded.ambito, orden = excluded.orden;
