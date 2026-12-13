-- Datos iniciales: marcas y categorías (las carpetas de Drive "Internacional").

insert into public.marcas (slug, nombre) values
  ('sergio-tacchini', 'Sergio Tacchini'),
  ('house-of-helios', 'House of Helios'),
  ('olevi', 'Olevi')
on conflict (slug) do nothing;

insert into public.categorias_marketing (slug, nombre, ambito, orden) values
  -- Comun/<Marca>/...
  ('presentacion', 'Presentation', 'comun', 1),
  ('fotos-del-producto', 'Product Photos', 'comun', 2),
  ('logotipos', 'Logos', 'comun', 3),
  ('videos-de-presentacion', 'Presentation Videos', 'comun', 4),
  ('material-plv', 'POS Material', 'comun', 5),
  -- Clientes/<Cliente>/...
  ('lista-de-precios', 'Price List', 'cliente', 10),
  ('contrato', 'Contract', 'cliente', 11),
  ('business-plan', 'Business Plan', 'cliente', 12),
  ('forecast', 'Forecast', 'cliente', 13),
  ('documentos', 'Documents', 'cliente', 14),
  ('order-form', 'Order Form', 'cliente', 15),
  ('facturas', 'Invoices', 'cliente', 16)
on conflict (slug) do update set nombre = excluded.nombre, ambito = excluded.ambito, orden = excluded.orden;
