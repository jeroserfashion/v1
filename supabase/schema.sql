-- =====================================================================
-- Jeroser Fashion — Esquema completo para Supabase (PostgreSQL)
-- ---------------------------------------------------------------------
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO el archivo
-- → Run. Se puede volver a ejecutar sin duplicar datos.
--
-- Contenido:
--   1. Tablas, relaciones e índices
--   2. Funciones auxiliares y disparadores
--   3. Funciones públicas (catálogo y creación de pedidos)
--   4. Permisos y Row Level Security (RLS)
--   5. Storage (bucket de imágenes y sus políticas)
--   6. Datos de ejemplo (4 categorías y 12 productos)
-- =====================================================================


-- =====================================================================
-- 1. TABLAS
-- =====================================================================

-- Administradores: solo los usuarios de Auth listados aquí gestionan la tienda.
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 300),
  image_url   text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  is_featured boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.products (
  id               bigint generated always as identity primary key,
  category_id      bigint references public.categories (id) on delete set null,
  name             text not null check (char_length(btrim(name)) between 2 and 120),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description      text check (description is null or char_length(description) <= 3000),
  price            numeric(12, 2) not null check (price >= 0),
  -- Precio anterior: si es mayor que price, el producto se muestra "en oferta".
  compare_at_price numeric(12, 2) check (compare_at_price is null or compare_at_price > price),
  is_active        boolean not null default true,
  is_new           boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.product_variants (
  id         bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  size       text not null check (char_length(btrim(size)) between 1 and 20),
  color      text not null check (char_length(btrim(color)) between 1 and 40),
  color_hex  text check (color_hex is null or color_hex ~ '^#[0-9a-fA-F]{6}$'),
  sku        text unique check (sku is null or char_length(sku) <= 60),
  stock      integer not null default 0 check (stock >= 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size, color)
);

create table if not exists public.product_images (
  id           bigint generated always as identity primary key,
  product_id   bigint not null references public.products (id) on delete cascade,
  url          text not null check (url ~ '^(https://|/)'),
  storage_path text,  -- ruta en Storage (null para imágenes externas o de ejemplo)
  alt          text not null default '' check (char_length(alt) <= 200),
  width        integer check (width is null or width > 0),
  height       integer check (height is null or height > 0),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

create sequence if not exists public.order_number_seq start 1001;

create table if not exists public.orders (
  id             bigint generated always as identity primary key,
  order_number   text not null unique default ('JF-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  customer_name  text not null check (char_length(customer_name) between 2 and 100),
  customer_phone text not null check (customer_phone ~ '^\+?[0-9\s()-]{7,25}$'),
  address        text not null check (char_length(address) between 10 and 300),
  notes          text check (notes is null or char_length(notes) <= 500),
  status         text not null default 'pendiente'
                 check (status in ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  subtotal       numeric(12, 2) not null default 0 check (subtotal >= 0),
  total          numeric(12, 2) not null default 0 check (total >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.order_items (
  id           bigint generated always as identity primary key,
  order_id     bigint not null references public.orders (id) on delete cascade,
  product_id   bigint references public.products (id) on delete set null,
  variant_id   bigint references public.product_variants (id) on delete set null,
  -- Copia de los datos al momento de la compra (no cambian si se edita el producto).
  product_name text not null,
  size         text not null,
  color        text not null,
  unit_price   numeric(12, 2) not null check (unit_price >= 0),
  quantity     integer not null check (quantity between 1 and 10),
  line_total   numeric(12, 2) not null check (line_total >= 0)
);

-- Índices
create index if not exists categories_active_sort_idx on public.categories (is_active, sort_order);
create index if not exists products_category_idx      on public.products (category_id);
create index if not exists products_active_created_idx on public.products (is_active, created_at desc);
create index if not exists variants_product_idx       on public.product_variants (product_id);
create index if not exists variants_size_idx          on public.product_variants (size);
create index if not exists variants_color_idx         on public.product_variants (color);
create index if not exists images_product_sort_idx    on public.product_images (product_id, sort_order);
create index if not exists orders_status_created_idx  on public.orders (status, created_at desc);
create index if not exists orders_created_idx         on public.orders (created_at desc);
create index if not exists orders_phone_created_idx   on public.orders (customer_phone, created_at desc);
create index if not exists order_items_order_idx      on public.order_items (order_id);
create index if not exists order_items_product_idx    on public.order_items (product_id);
create index if not exists order_items_variant_idx    on public.order_items (variant_id);


-- =====================================================================
-- 2. FUNCIONES AUXILIARES Y DISPARADORES
-- =====================================================================

-- ¿El usuario actual es administrador? (security definer: puede leer admins sin RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- Mantiene updated_at al día.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists categories_updated_at on public.categories;
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists variants_updated_at on public.product_variants;
create trigger variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- Al cancelar un pedido se devuelve el stock. Un pedido cancelado no se reabre.
create or replace function public.handle_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status = 'cancelado' then
      raise exception 'Un pedido cancelado no se puede reactivar. Registra un pedido nuevo.';
    end if;
    if new.status = 'cancelado' then
      update public.product_variants v
         set stock = v.stock + i.quantity
        from public.order_items i
       where i.order_id = new.id
         and i.variant_id = v.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_change on public.orders;
create trigger orders_status_change before update of status on public.orders
  for each row execute function public.handle_order_status_change();


-- =====================================================================
-- 3. FUNCIONES PÚBLICAS
-- =====================================================================

-- Búsqueda del catálogo con filtros, orden y paginación.
-- security invoker (por defecto): respeta RLS, solo ve productos activos.
create or replace function public.search_products(
  p_search    text    default null,
  p_category  text    default null,
  p_sizes     text[]  default null,
  p_colors    text[]  default null,
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_on_sale   boolean default false,
  p_only_new  boolean default false,
  p_sort      text    default 'recientes',
  p_limit     integer default 12,
  p_offset    integer default 0
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with params as (
    select
      case
        when nullif(btrim(p_search), '') is null then null
        else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      end                                              as pattern,
      least(greatest(coalesce(p_limit, 12), 1), 48)    as lim,
      greatest(coalesce(p_offset, 0), 0)               as skip_rows,
      coalesce(cardinality(p_sizes), 0) > 0            as by_size,
      coalesce(cardinality(p_colors), 0) > 0           as by_color
  ),
  filtered as (
    select p.id, p.name, p.slug, p.price, p.compare_at_price, p.is_new, p.created_at,
           c.name as category_name, c.slug as category_slug
      from public.products p
      left join public.categories c on c.id = p.category_id
     cross join params x
     where p.is_active
       and (x.pattern is null or p.name ilike x.pattern or coalesce(p.description, '') ilike x.pattern)
       and (nullif(p_category, '') is null or c.slug = p_category)
       and (p_min_price is null or p.price >= p_min_price)
       and (p_max_price is null or p.price <= p_max_price)
       and (not coalesce(p_on_sale, false) or p.compare_at_price > p.price)
       and (not coalesce(p_only_new, false) or p.is_new)
       and (
         not (x.by_size or x.by_color)
         or exists (
           select 1
             from public.product_variants v
            where v.product_id = p.id
              and v.is_active
              and (not x.by_size or v.size = any (p_sizes))
              and (not x.by_color or v.color = any (p_colors))
         )
       )
  ),
  ranked as (
    select f.*,
           row_number() over (
             order by
               case when p_sort = 'precio-asc'  then f.price end asc  nulls last,
               case when p_sort = 'precio-desc' then f.price end desc nulls last,
               case when p_sort = 'nombre'      then lower(f.name) end asc nulls last,
               f.created_at desc,
               f.id desc
           ) as rn
      from filtered f
  ),
  page as (
    select r.*
      from ranked r
     cross join params x
     where r.rn > x.skip_rows
       and r.rn <= x.skip_rows + x.lim
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id',               pg.id,
                 'name',             pg.name,
                 'slug',             pg.slug,
                 'price',            pg.price,
                 'compare_at_price', pg.compare_at_price,
                 'is_new',           pg.is_new,
                 'category_name',    pg.category_name,
                 'category_slug',    pg.category_slug,
                 'stock', (
                   select coalesce(sum(v.stock), 0)
                     from public.product_variants v
                    where v.product_id = pg.id and v.is_active
                 ),
                 'images', coalesce((
                   select jsonb_agg(
                            jsonb_build_object('url', i.url, 'alt', i.alt, 'width', i.width, 'height', i.height)
                            order by i.sort_order, i.id)
                     from (
                       select i2.*
                         from public.product_images i2
                        where i2.product_id = pg.id
                        order by i2.sort_order, i2.id
                        limit 2
                     ) i
                 ), '[]'::jsonb)
               )
               order by pg.rn)
        from page pg
    ), '[]'::jsonb)
  );
$$;

-- Opciones disponibles para los filtros del catálogo.
create or replace function public.get_catalog_filters()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with v as (
    select v.size, v.color, v.color_hex
      from public.product_variants v
      join public.products p on p.id = v.product_id
     where v.is_active and p.is_active
  )
  select jsonb_build_object(
    'sizes', coalesce((
      select jsonb_agg(s.size order by s.ord, s.size)
        from (
          select distinct v.size,
                 coalesce(array_position(array['XXS','XS','S','M','L','XL','XXL','XXXL'], upper(v.size)), 100) as ord
            from v
        ) s
    ), '[]'::jsonb),
    'colors', coalesce((
      select jsonb_agg(jsonb_build_object('name', c.color, 'hex', c.hex) order by c.color)
        from (select v.color, max(v.color_hex) as hex from v group by v.color) c
    ), '[]'::jsonb),
    'min_price', (select min(p.price) from public.products p where p.is_active),
    'max_price', (select max(p.price) from public.products p where p.is_active)
  );
$$;

-- Crea un pedido de forma segura.
-- * Valida datos del cliente, cantidades y stock (bloqueando las filas).
-- * Calcula precios y total DESDE LA BASE DE DATOS: ignora cualquier precio del navegador.
-- * Descuenta el stock. Si algo falla, no se guarda nada (transacción).
-- p_items: [{"variant_id": 1, "quantity": 2}, ...]
create or replace function public.create_order(
  p_customer_name  text,
  p_customer_phone text,
  p_address        text,
  p_notes          text,
  p_items          jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name     text := btrim(coalesce(p_customer_name, ''));
  v_phone    text := btrim(coalesce(p_customer_phone, ''));
  v_address  text := btrim(coalesce(p_address, ''));
  v_notes    text := nullif(btrim(coalesce(p_notes, '')), '');
  v_digits   text;
  v_order    public.orders%rowtype;
  v_line     record;
  v_subtotal numeric(12, 2) := 0;
  v_items    jsonb := '[]'::jsonb;
begin
  -- Datos del cliente
  if char_length(v_name) not between 2 and 100 then
    raise exception 'Escribe un nombre válido (entre 2 y 100 caracteres).';
  end if;

  v_digits := regexp_replace(v_phone, '\D', '', 'g');
  if v_phone !~ '^\+?[0-9\s()-]+$' or char_length(v_digits) not between 7 and 15 or char_length(v_phone) > 25 then
    raise exception 'Escribe un teléfono válido, solo números (puedes incluir el código de país).';
  end if;

  if char_length(v_address) not between 10 and 300 then
    raise exception 'Escribe la dirección completa (entre 10 y 300 caracteres).';
  end if;

  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Las notas no pueden superar los 500 caracteres.';
  end if;

  -- Artículos
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Tu carrito está vacío.';
  end if;

  if jsonb_array_length(p_items) > 30 then
    raise exception 'El pedido tiene demasiados productos distintos (máximo 30).';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) e
     where coalesce(e ->> 'variant_id', '') !~ '^[0-9]{1,18}$'
        or coalesce(e ->> 'quantity', '') !~ '^[0-9]{1,3}$'
  ) then
    raise exception 'El carrito contiene datos no válidos. Actualiza la página e inténtalo de nuevo.';
  end if;

  -- Protección básica contra abuso
  if (select count(*) from public.orders o
       where o.customer_phone = v_phone and o.created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Ya recibimos varios pedidos con este teléfono. Espera unos minutos o escríbenos por WhatsApp.';
  end if;

  if (select count(*) from public.orders o where o.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Estamos recibiendo muchos pedidos. Inténtalo de nuevo en un minuto.';
  end if;

  -- Bloquea las variantes para evitar vender el mismo stock dos veces.
  perform 1
     from public.product_variants v
    where v.id in (select (e ->> 'variant_id')::bigint from jsonb_array_elements(p_items) e)
    order by v.id
      for update;

  insert into public.orders (customer_name, customer_phone, address, notes)
  values (v_name, v_phone, v_address, v_notes)
  returning * into v_order;

  for v_line in
    select r.variant_id,
           r.quantity,
           v.size,
           v.color,
           v.stock,
           v.is_active  as variant_active,
           p.id         as product_id,
           p.name       as product_name,
           p.price,
           p.is_active  as product_active
      from (
        select (e ->> 'variant_id')::bigint  as variant_id,
               sum((e ->> 'quantity')::int)  as quantity
          from jsonb_array_elements(p_items) e
         group by 1
      ) r
      left join public.product_variants v on v.id = r.variant_id
      left join public.products p on p.id = v.product_id
     order by r.variant_id
  loop
    if v_line.size is null or not v_line.variant_active or not coalesce(v_line.product_active, false) then
      raise exception 'Uno de los productos de tu carrito ya no está disponible. Revisa tu carrito.';
    end if;

    if v_line.quantity < 1 or v_line.quantity > 10 then
      raise exception 'La cantidad por producto debe estar entre 1 y 10 (%).', v_line.product_name;
    end if;

    if v_line.stock < v_line.quantity then
      raise exception 'Stock insuficiente para % (talla %, %): quedan % unidad(es).',
        v_line.product_name, v_line.size, v_line.color, v_line.stock;
    end if;

    update public.product_variants
       set stock = stock - v_line.quantity
     where id = v_line.variant_id;

    insert into public.order_items
      (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity, line_total)
    values
      (v_order.id, v_line.product_id, v_line.variant_id, v_line.product_name, v_line.size, v_line.color,
       v_line.price, v_line.quantity, v_line.price * v_line.quantity);

    v_subtotal := v_subtotal + v_line.price * v_line.quantity;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product_name', v_line.product_name,
      'size',         v_line.size,
      'color',        v_line.color,
      'quantity',     v_line.quantity,
      'unit_price',   v_line.price,
      'line_total',   v_line.price * v_line.quantity
    ));
  end loop;

  -- El envío se coordina por WhatsApp: el total del pedido es el subtotal de productos.
  update public.orders
     set subtotal = v_subtotal,
         total    = v_subtotal
   where id = v_order.id;

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'subtotal',     v_subtotal,
    'total',        v_subtotal,
    'items',        v_items
  );
end;
$$;


-- =====================================================================
-- 4. PERMISOS Y ROW LEVEL SECURITY
-- =====================================================================

alter table public.admins           enable row level security;
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images   enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;

-- Privilegios de tabla (RLS filtra además las filas).
grant usage on schema public to anon, authenticated;

revoke all on public.admins, public.orders, public.order_items from anon;
revoke insert, update, delete on public.categories, public.products,
  public.product_variants, public.product_images from anon;
grant select on public.categories, public.products,
  public.product_variants, public.product_images to anon, authenticated;

grant insert, update, delete on public.categories, public.products,
  public.product_variants, public.product_images to authenticated;

-- Pedidos: los administradores leen y SOLO pueden cambiar el estado.
revoke insert, update, delete on public.orders, public.order_items from authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update (status) on public.orders to authenticated;

-- La tabla admins se gestiona solo desde el panel de Supabase (SQL Editor).
revoke insert, update, delete on public.admins from authenticated;
grant select on public.admins to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Funciones
revoke all on function public.create_order(text, text, text, text, jsonb) from public;
grant execute on function public.create_order(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.search_products(text, text, text[], text[], numeric, numeric, boolean, boolean, text, integer, integer) to anon, authenticated;
grant execute on function public.get_catalog_filters() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public.handle_order_status_change() from public, anon, authenticated;

-- ---------- Políticas: admins ----------
drop policy if exists "Cada usuario ve su propio registro de admin" on public.admins;
create policy "Cada usuario ve su propio registro de admin" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Políticas: categories ----------
drop policy if exists "Lectura de categorías activas" on public.categories;
create policy "Lectura de categorías activas" on public.categories
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));

drop policy if exists "Admins crean categorías" on public.categories;
create policy "Admins crean categorías" on public.categories
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "Admins editan categorías" on public.categories;
create policy "Admins editan categorías" on public.categories
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admins eliminan categorías" on public.categories;
create policy "Admins eliminan categorías" on public.categories
  for delete to authenticated using ((select public.is_admin()));

-- ---------- Políticas: products ----------
drop policy if exists "Lectura de productos activos" on public.products;
create policy "Lectura de productos activos" on public.products
  for select to anon, authenticated
  using (is_active or (select public.is_admin()));

drop policy if exists "Admins crean productos" on public.products;
create policy "Admins crean productos" on public.products
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "Admins editan productos" on public.products;
create policy "Admins editan productos" on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admins eliminan productos" on public.products;
create policy "Admins eliminan productos" on public.products
  for delete to authenticated using ((select public.is_admin()));

-- ---------- Políticas: product_variants ----------
drop policy if exists "Lectura de variantes de productos activos" on public.product_variants;
create policy "Lectura de variantes de productos activos" on public.product_variants
  for select to anon, authenticated
  using (
    (is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active))
    or (select public.is_admin())
  );

drop policy if exists "Admins crean variantes" on public.product_variants;
create policy "Admins crean variantes" on public.product_variants
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "Admins editan variantes" on public.product_variants;
create policy "Admins editan variantes" on public.product_variants
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admins eliminan variantes" on public.product_variants;
create policy "Admins eliminan variantes" on public.product_variants
  for delete to authenticated using ((select public.is_admin()));

-- ---------- Políticas: product_images ----------
drop policy if exists "Lectura de imágenes de productos activos" on public.product_images;
create policy "Lectura de imágenes de productos activos" on public.product_images
  for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = product_id and p.is_active)
    or (select public.is_admin())
  );

drop policy if exists "Admins crean imágenes" on public.product_images;
create policy "Admins crean imágenes" on public.product_images
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "Admins editan imágenes" on public.product_images;
create policy "Admins editan imágenes" on public.product_images
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admins eliminan imágenes" on public.product_images;
create policy "Admins eliminan imágenes" on public.product_images
  for delete to authenticated using ((select public.is_admin()));

-- ---------- Políticas: orders y order_items ----------
-- No hay política de INSERT: los pedidos solo se crean con create_order().
drop policy if exists "Admins leen pedidos" on public.orders;
create policy "Admins leen pedidos" on public.orders
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Admins actualizan pedidos" on public.orders;
create policy "Admins actualizan pedidos" on public.orders
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admins leen artículos de pedidos" on public.order_items;
create policy "Admins leen artículos de pedidos" on public.order_items
  for select to authenticated using ((select public.is_admin()));


-- =====================================================================
-- 5. STORAGE: bucket público de solo lectura; solo admins escriben
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Las imágenes se leen por su URL pública (bucket público).
-- Listar, subir, reemplazar y borrar archivos: solo administradores.
drop policy if exists "Admins listan imágenes de productos" on storage.objects;
create policy "Admins listan imágenes de productos" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));

drop policy if exists "Admins suben imágenes de productos" on storage.objects;
create policy "Admins suben imágenes de productos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_admin()));

drop policy if exists "Admins actualizan imágenes de productos" on storage.objects;
create policy "Admins actualizan imágenes de productos" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()))
  with check (bucket_id = 'product-images' and (select public.is_admin()));

drop policy if exists "Admins eliminan imágenes de productos" on storage.objects;
create policy "Admins eliminan imágenes de productos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));


-- =====================================================================
-- 6. DATOS DE EJEMPLO
-- ---------------------------------------------------------------------
-- CONTENIDO DE EJEMPLO: nombres, precios, stock e imágenes son ficticios.
-- Las imágenes son ilustraciones locales marcadas "Foto de ejemplo".
-- Edítalos o elimínalos desde el panel de administración.
-- =====================================================================

insert into public.categories (name, slug, description, image_url, sort_order, is_featured)
values
  ('Vestidos',   'vestidos',   'Vestidos para el día a día y ocasiones especiales. (Texto de ejemplo)', '/assets/img/ejemplo/vestido-arena.svg',    1, true),
  ('Blusas',     'blusas',     'Blusas y tops versátiles. (Texto de ejemplo)',                         '/assets/img/ejemplo/blusa-terracota.svg',   2, true),
  ('Pantalones', 'pantalones', 'Pantalones de corte cómodo y elegante. (Texto de ejemplo)',            '/assets/img/ejemplo/pantalon-negro.svg',    3, true),
  ('Chaquetas',  'chaquetas',  'Capas para completar cualquier look. (Texto de ejemplo)',              '/assets/img/ejemplo/chaqueta-arena.svg',    4, true)
on conflict (slug) do nothing;

insert into public.products (category_id, name, slug, description, price, compare_at_price, is_new)
select c.id, v.name, v.slug, v.description, v.price, v.compare_at_price, v.is_new
  from (values
    ('vestidos',   'Vestido midi de lino',          'vestido-midi-de-lino',          'Producto de ejemplo. Vestido midi de corte recto con tirantes ajustables. Tejido ligero y fresco.', 59.90, null::numeric, true),
    ('vestidos',   'Vestido camisero satinado',     'vestido-camisero-satinado',     'Producto de ejemplo. Vestido camisero con cinturón a tono y botones al frente.',                    64.90, 79.90,          false),
    ('vestidos',   'Vestido largo plisado',         'vestido-largo-plisado',         'Producto de ejemplo. Vestido largo con falda plisada y escote en V. (Muestra el estado "Agotado").', 72.00, null,           false),
    ('blusas',     'Blusa de seda con lazo',        'blusa-de-seda-con-lazo',        'Producto de ejemplo. Blusa fluida con lazo al cuello y puños con botón.',                           39.90, null,           true),
    ('blusas',     'Blusa de lino manga globo',     'blusa-de-lino-manga-globo',     'Producto de ejemplo. Blusa de lino con mangas abullonadas y cuello redondo.',                       34.90, 44.90,          false),
    ('blusas',     'Top de punto acanalado',        'top-de-punto-acanalado',        'Producto de ejemplo. Top básico de punto elástico, ideal para combinar.',                          24.90, null,           false),
    ('pantalones', 'Pantalón sastre pierna ancha',  'pantalon-sastre-pierna-ancha',  'Producto de ejemplo. Pantalón de tiro alto con pinzas y pierna amplia.',                            54.90, null,           true),
    ('pantalones', 'Jean recto tiro alto',          'jean-recto-tiro-alto',          'Producto de ejemplo. Jean de mezclilla rígida, corte recto y cinco bolsillos.',                     49.90, null,           false),
    ('pantalones', 'Pantalón de lino con cordón',   'pantalon-de-lino-con-cordon',   'Producto de ejemplo. Pantalón relajado con cintura elástica y cordón.',                             42.00, 52.00,          false),
    ('chaquetas',  'Blazer oversize',               'blazer-oversize',               'Producto de ejemplo. Blazer de hombros marcados y largo a la cadera.',                              89.90, null,           true),
    ('chaquetas',  'Chaqueta de punto larga',       'chaqueta-de-punto-larga',       'Producto de ejemplo. Chaqueta de punto suave con bolsillos laterales.',                             59.00, null,           false),
    ('chaquetas',  'Trench clásico',                'trench-clasico',                'Producto de ejemplo. Gabardina cruzada con cinturón y charreteras.',                                119.00, 139.00,        false)
  ) as v (category_slug, name, slug, description, price, compare_at_price, is_new)
  join public.categories c on c.slug = v.category_slug
on conflict (slug) do nothing;

insert into public.product_variants (product_id, size, color, color_hex, sku, stock)
select p.id, v.size, v.color, v.color_hex, v.sku, v.stock
  from (values
    ('vestido-midi-de-lino',         'XS', 'Arena',       '#D8C8B4', 'EJ-VML-AR-XS', 3),
    ('vestido-midi-de-lino',         'S',  'Arena',       '#D8C8B4', 'EJ-VML-AR-S',  6),
    ('vestido-midi-de-lino',         'M',  'Arena',       '#D8C8B4', 'EJ-VML-AR-M',  5),
    ('vestido-midi-de-lino',         'L',  'Arena',       '#D8C8B4', 'EJ-VML-AR-L',  0),
    ('vestido-midi-de-lino',         'S',  'Negro',       '#1A1A1A', 'EJ-VML-NE-S',  4),
    ('vestido-midi-de-lino',         'M',  'Negro',       '#1A1A1A', 'EJ-VML-NE-M',  2),
    ('vestido-camisero-satinado',    'S',  'Terracota',   '#B5654A', 'EJ-VCS-TE-S',  4),
    ('vestido-camisero-satinado',    'M',  'Terracota',   '#B5654A', 'EJ-VCS-TE-M',  5),
    ('vestido-camisero-satinado',    'L',  'Terracota',   '#B5654A', 'EJ-VCS-TE-L',  2),
    ('vestido-largo-plisado',        'S',  'Negro',       '#1A1A1A', 'EJ-VLP-NE-S',  0),
    ('vestido-largo-plisado',        'M',  'Negro',       '#1A1A1A', 'EJ-VLP-NE-M',  0),
    ('vestido-largo-plisado',        'L',  'Negro',       '#1A1A1A', 'EJ-VLP-NE-L',  0),
    ('blusa-de-seda-con-lazo',       'XS', 'Marfil',      '#F3EDE3', 'EJ-BSL-MA-XS', 2),
    ('blusa-de-seda-con-lazo',       'S',  'Marfil',      '#F3EDE3', 'EJ-BSL-MA-S',  5),
    ('blusa-de-seda-con-lazo',       'M',  'Marfil',      '#F3EDE3', 'EJ-BSL-MA-M',  5),
    ('blusa-de-seda-con-lazo',       'L',  'Marfil',      '#F3EDE3', 'EJ-BSL-MA-L',  3),
    ('blusa-de-seda-con-lazo',       'M',  'Negro',       '#1A1A1A', 'EJ-BSL-NE-M',  4),
    ('blusa-de-lino-manga-globo',    'S',  'Arena',       '#D8C8B4', 'EJ-BLG-AR-S',  6),
    ('blusa-de-lino-manga-globo',    'M',  'Arena',       '#D8C8B4', 'EJ-BLG-AR-M',  1),
    ('blusa-de-lino-manga-globo',    'L',  'Arena',       '#D8C8B4', 'EJ-BLG-AR-L',  4),
    ('top-de-punto-acanalado',       'S',  'Negro',       '#1A1A1A', 'EJ-TPA-NE-S',  8),
    ('top-de-punto-acanalado',       'M',  'Negro',       '#1A1A1A', 'EJ-TPA-NE-M',  8),
    ('top-de-punto-acanalado',       'L',  'Negro',       '#1A1A1A', 'EJ-TPA-NE-L',  5),
    ('top-de-punto-acanalado',       'S',  'Terracota',   '#B5654A', 'EJ-TPA-TE-S',  3),
    ('top-de-punto-acanalado',       'M',  'Terracota',   '#B5654A', 'EJ-TPA-TE-M',  0),
    ('pantalon-sastre-pierna-ancha', 'XS', 'Negro',       '#1A1A1A', 'EJ-PSA-NE-XS', 2),
    ('pantalon-sastre-pierna-ancha', 'S',  'Negro',       '#1A1A1A', 'EJ-PSA-NE-S',  5),
    ('pantalon-sastre-pierna-ancha', 'M',  'Negro',       '#1A1A1A', 'EJ-PSA-NE-M',  6),
    ('pantalon-sastre-pierna-ancha', 'L',  'Negro',       '#1A1A1A', 'EJ-PSA-NE-L',  3),
    ('pantalon-sastre-pierna-ancha', 'M',  'Arena',       '#D8C8B4', 'EJ-PSA-AR-M',  4),
    ('jean-recto-tiro-alto',         '26', 'Azul índigo', '#2E3A59', 'EJ-JRT-AZ-26', 3),
    ('jean-recto-tiro-alto',         '28', 'Azul índigo', '#2E3A59', 'EJ-JRT-AZ-28', 6),
    ('jean-recto-tiro-alto',         '30', 'Azul índigo', '#2E3A59', 'EJ-JRT-AZ-30', 5),
    ('jean-recto-tiro-alto',         '32', 'Azul índigo', '#2E3A59', 'EJ-JRT-AZ-32', 0),
    ('pantalon-de-lino-con-cordon',  'S',  'Arena',       '#D8C8B4', 'EJ-PLC-AR-S',  5),
    ('pantalon-de-lino-con-cordon',  'M',  'Arena',       '#D8C8B4', 'EJ-PLC-AR-M',  5),
    ('pantalon-de-lino-con-cordon',  'L',  'Arena',       '#D8C8B4', 'EJ-PLC-AR-L',  2),
    ('blazer-oversize',              'S',  'Negro',       '#1A1A1A', 'EJ-BLO-NE-S',  3),
    ('blazer-oversize',              'M',  'Negro',       '#1A1A1A', 'EJ-BLO-NE-M',  4),
    ('blazer-oversize',              'L',  'Negro',       '#1A1A1A', 'EJ-BLO-NE-L',  2),
    ('blazer-oversize',              'M',  'Arena',       '#D8C8B4', 'EJ-BLO-AR-M',  3),
    ('chaqueta-de-punto-larga',      'M',  'Terracota',   '#B5654A', 'EJ-CPL-TE-M',  4),
    ('chaqueta-de-punto-larga',      'L',  'Terracota',   '#B5654A', 'EJ-CPL-TE-L',  3),
    ('trench-clasico',               'S',  'Arena',       '#D8C8B4', 'EJ-TRC-AR-S',  2),
    ('trench-clasico',               'M',  'Arena',       '#D8C8B4', 'EJ-TRC-AR-M',  3),
    ('trench-clasico',               'L',  'Arena',       '#D8C8B4', 'EJ-TRC-AR-L',  1)
  ) as v (product_slug, size, color, color_hex, sku, stock)
  join public.products p on p.slug = v.product_slug
on conflict (product_id, size, color) do nothing;

insert into public.product_images (product_id, url, alt, width, height, sort_order)
select p.id, v.url, v.alt, 600, 800, v.sort_order
  from (values
    ('vestido-midi-de-lino',         '/assets/img/ejemplo/vestido-arena.svg',      'Foto de ejemplo: vestido midi de lino color arena',     0),
    ('vestido-midi-de-lino',         '/assets/img/ejemplo/vestido-negro.svg',      'Foto de ejemplo: vestido midi de lino color negro',     1),
    ('vestido-camisero-satinado',    '/assets/img/ejemplo/vestido-terracota.svg',  'Foto de ejemplo: vestido camisero terracota',           0),
    ('vestido-camisero-satinado',    '/assets/img/ejemplo/vestido-arena.svg',      'Foto de ejemplo: detalle del vestido camisero',         1),
    ('vestido-largo-plisado',        '/assets/img/ejemplo/vestido-negro.svg',      'Foto de ejemplo: vestido largo plisado negro',          0),
    ('blusa-de-seda-con-lazo',       '/assets/img/ejemplo/blusa-arena.svg',        'Foto de ejemplo: blusa de seda color marfil',           0),
    ('blusa-de-seda-con-lazo',       '/assets/img/ejemplo/blusa-negro.svg',        'Foto de ejemplo: blusa de seda color negro',            1),
    ('blusa-de-lino-manga-globo',    '/assets/img/ejemplo/blusa-terracota.svg',    'Foto de ejemplo: blusa de lino manga globo',            0),
    ('blusa-de-lino-manga-globo',    '/assets/img/ejemplo/blusa-arena.svg',        'Foto de ejemplo: detalle de la blusa de lino',          1),
    ('top-de-punto-acanalado',       '/assets/img/ejemplo/blusa-negro.svg',        'Foto de ejemplo: top de punto negro',                   0),
    ('top-de-punto-acanalado',       '/assets/img/ejemplo/blusa-terracota.svg',    'Foto de ejemplo: top de punto terracota',               1),
    ('pantalon-sastre-pierna-ancha', '/assets/img/ejemplo/pantalon-negro.svg',     'Foto de ejemplo: pantalón sastre negro',                0),
    ('pantalon-sastre-pierna-ancha', '/assets/img/ejemplo/pantalon-arena.svg',     'Foto de ejemplo: pantalón sastre arena',                1),
    ('jean-recto-tiro-alto',         '/assets/img/ejemplo/pantalon-terracota.svg', 'Foto de ejemplo: jean recto',                           0),
    ('jean-recto-tiro-alto',         '/assets/img/ejemplo/pantalon-negro.svg',     'Foto de ejemplo: detalle del jean recto',               1),
    ('pantalon-de-lino-con-cordon',  '/assets/img/ejemplo/pantalon-arena.svg',     'Foto de ejemplo: pantalón de lino arena',               0),
    ('pantalon-de-lino-con-cordon',  '/assets/img/ejemplo/pantalon-terracota.svg', 'Foto de ejemplo: detalle del pantalón de lino',         1),
    ('blazer-oversize',              '/assets/img/ejemplo/chaqueta-negro.svg',     'Foto de ejemplo: blazer oversize negro',                0),
    ('blazer-oversize',              '/assets/img/ejemplo/chaqueta-arena.svg',     'Foto de ejemplo: blazer oversize arena',                1),
    ('chaqueta-de-punto-larga',      '/assets/img/ejemplo/chaqueta-terracota.svg', 'Foto de ejemplo: chaqueta de punto terracota',          0),
    ('chaqueta-de-punto-larga',      '/assets/img/ejemplo/chaqueta-arena.svg',     'Foto de ejemplo: detalle de la chaqueta de punto',      1),
    ('trench-clasico',               '/assets/img/ejemplo/chaqueta-arena.svg',     'Foto de ejemplo: trench clásico arena',                 0),
    ('trench-clasico',               '/assets/img/ejemplo/chaqueta-negro.svg',     'Foto de ejemplo: detalle del trench',                   1)
  ) as v (product_slug, url, alt, sort_order)
  join public.products p on p.slug = v.product_slug
 where not exists (select 1 from public.product_images i where i.product_id = p.id);

-- =====================================================================
-- PRIMER ADMINISTRADOR (ver README, paso 2)
-- 1) Crea el usuario en Authentication → Users → Add user.
-- 2) Ejecuta, cambiando el correo:
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'correo-del-admin@ejemplo.com'
--   on conflict do nothing;
-- =====================================================================
