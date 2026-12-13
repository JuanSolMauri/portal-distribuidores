-- Portal en inglés: nombres de las carpetas (categorías) en inglés y carpeta nueva Invoices.
-- El slug no cambia, así que en el Drive siguen valiendo los nombres en español
-- (Presentacion, Fotos del Producto, Lista de Precios, Contrato, Facturas…) y también los ingleses.
-- Se puede ejecutar varias veces.

insert into public.categorias_marketing (slug, nombre, ambito, orden) values
  ('presentacion', 'Presentation', 'comun', 1),
  ('fotos-del-producto', 'Product Photos', 'comun', 2),
  ('logotipos', 'Logos', 'comun', 3),
  ('videos-de-presentacion', 'Presentation Videos', 'comun', 4),
  ('material-plv', 'POS Material', 'comun', 5),
  ('lista-de-precios', 'Price List', 'cliente', 10),
  ('contrato', 'Contract', 'cliente', 11),
  ('business-plan', 'Business Plan', 'cliente', 12),
  ('forecast', 'Forecast', 'cliente', 13),
  ('documentos', 'Documents', 'cliente', 14),
  ('order-form', 'Order Form', 'cliente', 15),
  ('facturas', 'Invoices', 'cliente', 16)
on conflict (slug) do update set nombre = excluded.nombre, ambito = excluded.ambito, orden = excluded.orden;
