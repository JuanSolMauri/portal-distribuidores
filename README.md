# Portal de distribuidores

Portal web privado para los distribuidores internacionales. Cada distribuidor entra con su usuario y solo ve las marcas que tiene autorizadas.

Pestañas: Inicio, Marketing, Mis documentos, Business Plan, Pedidos, Contrato, Documentación y Contacto.

## Carpetas

Igual que la carpeta "Internacional" de Drive:

```
Internacional/
├── Comun/<Marca>/<Categoría>     → Marketing: lo ven todos los clientes con esa marca
└── Clientes/<Cliente>/<Marca>/<Categoría> → Mis documentos: solo lo ve ese cliente
    (también vale Clientes/<Cliente>/<Categoría> para documentos sin marca)
```

- Categorías comunes: Presentación, Fotos del producto, Logotipos, Vídeos de presentación, Material PLV.
- Categorías de cliente: Lista de precios, Contrato, Business Plan, Forecast.

## Estado

| Parte | Estado |
| --- | --- |
| Base de la web, diseño y pestañas | Hecho |
| Base de datos con permisos por marca (Supabase, RLS) | Hecho |
| Inicio, Marketing (común por marca) y Mis documentos (carpeta del cliente) | Hecho |
| Pedidos con la lista de precios de cada distribuidor | Hecho |
| Carga de materiales desde Google Drive | Hecho |
| Business Plan, Contrato, Documentación, Contacto | Próximamente |

## Probarlo en local

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Sin variables de entorno arranca en **modo demo**: sin login, con datos de ejemplo y un selector arriba para ver el portal como distintos distribuidores (con 2 marcas, solo Sergio Tacchini o solo House of Helios).

## Conectarlo a Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) (región UE).
2. En el editor SQL ejecuta, en orden, los archivos de `supabase/migrations/` y después `supabase/seed.sql`.
3. Copia `.env.example` a `.env.local` y rellena la URL y la clave `anon` del proyecto.
4. Crea el primer usuario administrador en Authentication y su fila en `perfiles` con rol `admin`.
5. A partir de ahí, todo se hace desde la pestaña **Administración** del portal (solo la ve el equipo interno):
   - **Archivos:** subir archivos a una carpeta común de marca o a la carpeta privada de un cliente, y borrarlos. Se suben directamente del navegador a Supabase (máximo 50 MB por archivo en el plan gratuito).
   - **Google Drive:** copia al portal la carpeta del Drive (`Comun/<Marca>/<Carpeta>` y `Clientes/<Cliente>/<Marca>/<Carpeta>`). Necesita en Vercel `GOOGLE_SERVICE_ACCOUNT_JSON` (clave JSON de una cuenta de servicio de Google Cloud con la Drive API activada) y `DRIVE_CARPETA_RAIZ` (id de la carpeta), y la carpeta compartida como lector con el email de la cuenta de servicio. Migración `0004_drive.sql`; las carpetas Documentos y Order Form, `0006_carpetas_cliente.sql`.
   - **Listas de precios:** importar un Excel del portal (las Export Price List del Drive) como lista de una marca, y elegir qué lista usa cada cliente para cada marca. Se reconocen las columnas EAN, REF, DESCRIPTION, RRP y EXPORT/EXW PRICE y los títulos de sección; antes de guardar se ve una vista previa. Migración `0005_pedidos.sql`.
   - **Pedidos:** todos los pedidos de todos los clientes, con filtros y cambio de estado. En la pestaña Pedidos, el equipo interno elige «Ver como» un cliente para ver sus precios y pedir en su nombre. El precio de cada línea lo pone la base de datos (`crear_pedido`) con la lista del cliente, nunca el navegador.
   - **Datos:** unidades y euros facturados por producto y mes, por marca y en total. Las cantidades salen de las facturas importadas del ERP; los productos y su orden, del Excel de `Clientes/Olevi Biotech/<Marca>/Datos` en el Drive (si no hay, se listan los productos vendidos).
   - **Importación automática de facturas:** Vercel llama cada hora (7:00–21:00, `vercel.json`) a `/api/cron/facturas`. Necesita en Vercel `SUPABASE_SECRET_KEY` (clave secreta de Supabase, solo servidor) y `CRON_SECRET` (texto aleatorio), y la migración `0013`.
   - **Clientes y usuarios:** crear clientes, elegir sus marcas y dar acceso a personas. El usuario se crea antes en Supabase (Authentication → Users → Add user) y después se le asigna cliente y tipo con «Dar acceso».

## Cómo funcionan los permisos

- Roles internos: `admin`, `gestor`, `marketing`. Roles del distribuidor: `dist_admin`, `dist_usuario`.
- `distribuidor_marca` dice qué marcas lleva cada distribuidor, con fechas de vigencia.
- Las políticas RLS de la base de datos filtran marcas, materiales y archivos: aunque la web tuviera un fallo, la base de datos no devuelve datos de otra marca.
- Un material de la carpeta de un cliente (`distribuidor_id` relleno) solo lo ve ese cliente. Un material común lo ven los clientes que tienen su marca.
- Los archivos están en un bucket privado (`marketing`, rutas `comun/<marca>/<categoría>/<archivo>` y `clientes/<id-cliente>/<categoría>/<archivo>`) y se descargan con enlaces que caducan en 5 minutos.
