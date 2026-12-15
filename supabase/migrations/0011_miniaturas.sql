-- Miniaturas de las fotos (Marketing y Order Form).
-- Cada imagen tiene una copia pequeña (480 px, WebP) en el bucket "marketing",
-- en miniaturas/<ruta del archivo>.webp. La crea el portal la primera vez que
-- alguien del equipo abre Marketing, y al copiar del Drive.
-- Quien puede ver un material puede ver también su miniatura.
-- Se puede ejecutar varias veces.

alter table public.materiales add column if not exists miniatura text;

drop policy if exists marketing_leer on storage.objects;
create policy marketing_leer on storage.objects for select
  using (
    bucket_id = 'marketing'
    and exists (
      select 1 from public.materiales m
      where (m.ruta_archivo = storage.objects.name or m.miniatura = storage.objects.name)
        and public.puede_ver_material(m.marca_id, m.distribuidor_id, m.publicado)
    )
  );
