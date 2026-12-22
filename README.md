# Jeroser Fashion: tienda online

Tienda de ropa estática (HTML, CSS y JavaScript con ES Modules, sin frameworks ni compilación) con **Supabase** (base de datos, autenticación e imágenes) y publicación en **Cloudflare Pages**. Los pedidos se guardan en la base de datos y se confirman por **WhatsApp**. No hay pagos en línea.

---

## Estructura

```
/
├── index.html            Inicio
├── catalogo.html         Catálogo con búsqueda, filtros, orden y "Cargar más"
├── producto.html         Detalle (?slug=...)
├── pedido.html           Checkout: formulario + WhatsApp
├── nosotros.html · contacto.html · envios.html · privacidad.html · 404.html
├── admin/index.html      Panel de administración
├── css/                  base · layout · components · admin
├── js/
│   ├── config.js         ← ÚNICO archivo que debes editar
│   ├── main.js           Encabezado, menú, carrito (todas las páginas)
│   ├── lib/supabase.js   Cliente de Supabase y manejo de errores
│   ├── api/              Consultas del catálogo y creación de pedidos
│   ├── store/cart.js     Carrito en localStorage
│   ├── components/       Piezas reutilizables (tarjeta, carrito, paneles…)
│   ├── pages/            Lógica de cada página
│   └── admin/            Lógica del panel
├── assets/img/           Imágenes de ejemplo, placeholder y Open Graph
├── supabase/schema.sql   Base de datos completa (ejecutar una vez)
├── _headers              Cabeceras de seguridad para Cloudflare Pages
├── robots.txt · sitemap.xml · favicon.svg
```

---

## 1. Crear el proyecto en Supabase

1. Entra a <https://supabase.com>, crea una cuenta y un **New project** (plan gratuito). Elige la región más cercana a tus clientes.
2. Cuando termine de crearse, ve a **SQL Editor → New query**, pega **todo** el contenido de `supabase/schema.sql` y pulsa **Run**.
   - Esto crea las tablas, los índices, las funciones, las políticas de seguridad (RLS), el bucket de imágenes `product-images` y **12 productos de ejemplo**.
   - Puedes volver a ejecutarlo: no duplica datos.
3. Comprueba en **Table Editor** que aparecen `categories`, `products`, `product_variants`, `product_images`, `orders`, `order_items` y `admins`, todas con la etiqueta *RLS enabled*.
4. En **Authentication → Sign In / Providers → Email**:
   - Desactiva **Allow new users to sign up**, así nadie puede registrarse por su cuenta.
   - Si quieres, desactiva también *Confirm email* (los administradores se crean a mano).

## 2. Crear el primer administrador

1. **Authentication → Users → Add user → Create new user**: escribe el correo y una contraseña segura. Marca *Auto Confirm User*.
2. En **SQL Editor** ejecuta (cambia el correo):

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'correo-del-admin@ejemplo.com'
   on conflict do nothing;
   ```

3. Para quitar a un administrador: `delete from public.admins where user_id = (select id from auth.users where email = '...');`

> Estar registrado en Authentication **no basta**: solo los usuarios que están en la tabla `admins` pueden ver pedidos y modificar el catálogo. Lo controla la base de datos, no el navegador.

## 3. Configurar el sitio

1. En Supabase ve a **Project Settings → API Keys** (o *Data API*) y copia:
   - **Project URL** (`https://xxxx.supabase.co`)
   - La clave **publishable** (`sb_publishable_...`) o, en proyectos antiguos, la **anon public**.
2. Abre `js/config.js` y completa:

   ```js
   export const SUPABASE_URL = 'https://xxxx.supabase.co';
   export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_...';
   ```

   ⚠️ **Nunca** pegues la clave `secret` ni `service_role`: daría control total de la base de datos a cualquiera.

3. En el mismo archivo completa los datos del negocio (todos están marcados como PENDIENTE):
   - `whatsapp`: solo dígitos con código de país, sin `+` ni espacios (ej. `5215512345678`). **Sin este dato no se abre WhatsApp al confirmar un pedido.**
   - `email` y `socials` (Instagram, Facebook, TikTok). Los vacíos no se muestran.
   - `currency` (código ISO, ej. `MXN`, `COP`, `EUR`, `USD`) y `locale` (ej. `es-MX`, `es-CO`, `es-ES`).
   - `siteUrl`: la URL final del sitio.
4. Si tu dominio **no** es `https://jeroserfashion.pages.dev`, busca y reemplaza ese texto en todo el proyecto (HTML, `robots.txt`, `sitemap.xml`, `js/config.js`). En VS Code: `Ctrl+Shift+H`.

## 4. Probar en local

Hace falta un servidor local (los ES Modules no funcionan abriendo el archivo con doble clic). Desde la carpeta del proyecto:

```bash
npx serve .
```

y abre <http://localhost:3000>. `serve` admite las URLs sin `.html` (`/catalogo`, `/producto?slug=...`), igual que Cloudflare Pages.

Alternativa que emula Cloudflare Pages, incluido el archivo `_headers`:

```bash
npx wrangler pages dev .
```

> Con *Live Server* de VS Code o `python -m http.server`, las URLs sin `.html` dan 404. Usa una de las dos opciones anteriores.

El panel está en <http://localhost:3000/admin/>.

## 5. Publicar en Cloudflare Pages (gratis)

**Opción A: con Git (recomendada)**

1. Sube el proyecto a un repositorio de GitHub o GitLab.
2. En <https://dash.cloudflare.com> ve a **Workers & Pages → Create → Pages → Connect to Git** y elige el repositorio.
3. Configuración de compilación:
   - *Framework preset*: **None**
   - *Build command*: vacío
   - *Build output directory*: `/` (la raíz)
4. **Save and Deploy**. Cada vez que subas cambios se publica solo.

**Opción B: subida directa**

1. **Workers & Pages → Create → Pages → Upload assets**.
2. Pon de nombre `jeroserfashion` (así la URL será `jeroserfashion.pages.dev`) y arrastra la carpeta del proyecto.

**Después de publicar**

- En Supabase → **Authentication → URL Configuration**, pon la URL del sitio en *Site URL*.
- Si usas un dominio propio (**Custom domains** en Cloudflare), actualiza `siteUrl` y reemplaza la URL en los archivos (paso 3.4).

## 6. Uso del panel (`/admin/`)

- **Pedidos**: filtra por estado, busca por número, nombre o teléfono, revisa el detalle y cambia el estado (*pendiente → confirmado → enviado → entregado*, o *cancelado*). Al **cancelar**, el stock vuelve automáticamente y el pedido ya no se puede reactivar.
- **Productos**: crea, edita, oculta (deja de verse en la tienda sin borrarse) o elimina productos.
  - **Variantes**: cada combinación de talla y color tiene su propio stock. Guarda cada fila.
  - **Imágenes**: se convierten a WebP, se redimensionan (máx. 1600 px) y se guardan con sus medidas. La primera es la principal y la segunda aparece al pasar el cursor. Usa fotos verticales 3:4.
  - **Precio anterior**: si es mayor que el precio, el producto muestra la etiqueta "Oferta".
  - **Generar sitemap**: descarga un `sitemap.xml` con todos los productos visibles. Reemplaza el del proyecto y vuelve a publicar.
- **Categorías**: crea, edita, ordena, oculta, marca como destacadas (aparecen en el inicio) y sube su imagen.

## 7. Reemplazar el contenido de ejemplo

Todo el contenido de ejemplo está marcado como tal:

| Qué | Dónde |
|---|---|
| 12 productos y 4 categorías | Panel → Productos / Categorías (edítalos o elimínalos) |
| Ilustraciones "Foto de ejemplo" | `assets/img/ejemplo/`; se reemplazan al subir fotos reales desde el panel |
| Imagen principal del inicio | `index.html` (`hero.svg`): cámbiala por una foto WebP de unos 1200×1500 px |
| Textos de Nosotros, Envíos y Privacidad | `nosotros.html`, `envios.html`, `privacidad.html` (completa lo que va `[entre corchetes]`) |
| Guía de tallas | `producto.html` (tabla dentro de `<dialog id="size-guide">`) |
| Imagen para redes sociales | `assets/img/og-image.png` (1200×630) |

## 8. Seguridad (resumen)

- **RLS activado en todas las tablas.** El público solo lee categorías y productos activos, con sus variantes e imágenes. Solo quien está en `admins` modifica el catálogo y ve o gestiona pedidos (y solo puede cambiar su **estado**).
- **Los pedidos se crean únicamente con la función `create_order`**: valida los datos, bloquea el stock, recalcula precios y total desde la base de datos (ignora los del navegador), descuenta el stock y limita los pedidos repetidos.
- **Storage**: bucket público de solo lectura. Solo los administradores pueden subir, reemplazar o borrar archivos (máx. 5 MB; WebP, JPEG, PNG o AVIF).
- **Frontend**: solo usa la clave pública. Nunca se inserta texto de usuarios con `innerHTML`. El archivo `_headers` añade la política CSP y otras cabeceras de seguridad.

## 9. Mantenimiento

- **Plan gratuito de Supabase**: los proyectos sin actividad durante 7 días se **pausan**. Si la tienda tiene poco tráfico, entra al panel de Supabase de vez en cuando o reactívalo desde allí.
- **Versión de supabase-js**: se carga `@supabase/supabase-js@2` desde jsDelivr (`js/lib/supabase.js`). Para fijar una versión exacta, cambia `@2` por, por ejemplo, `@2.49.4`.
- **Caché**: Cloudflare sirve HTML, CSS y JS revalidando en cada visita, así los cambios se ven al momento. Las imágenes de `/assets/` se guardan en caché 7 días.
- **Copias de seguridad**: el plan gratuito no incluye backups automáticos descargables. Exporta las tablas periódicamente (Table Editor → Export to CSV).
