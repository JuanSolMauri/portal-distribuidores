-- Sincronización con Google Drive: cada material copiado del Drive guarda
-- el id del archivo de Drive y su fecha de modificación, para saber si cambió.
-- Los archivos subidos a mano tienen drive_id vacío y la sincronización no los toca.

alter table public.materiales
  add column if not exists drive_id text unique,
  add column if not exists drive_modificado timestamptz;
