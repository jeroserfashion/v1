/** Consultas públicas del catálogo (respetan RLS: solo contenido activo). */
import { supabase, run } from '../lib/supabase.js';

export const PAGE_SIZE = 12;

/** Categorías activas ordenadas. */
export function fetchCategories({ featuredOnly = false } = {}) {
  let query = supabase
    .from('categories')
    .select('id, name, slug, description, image_url, is_featured')
    .eq('is_active', true)
    .order('sort_order')
    .order('name');
  if (featuredOnly) query = query.eq('is_featured', true);
  return run(query, 'No pudimos cargar las categorías.');
}

/**
 * Búsqueda con filtros, orden y paginación (función search_products en SQL).
 * Devuelve { total, items }.
 */
export function searchProducts(filters = {}) {
  return run(
    supabase.rpc('search_products', {
      p_search: filters.q || null,
      p_category: filters.category || null,
      p_sizes: filters.sizes?.length ? filters.sizes : null,
      p_colors: filters.colors?.length ? filters.colors : null,
      p_min_price: filters.minPrice ?? null,
      p_max_price: filters.maxPrice ?? null,
      p_on_sale: Boolean(filters.onSale),
      p_only_new: Boolean(filters.onlyNew),
      p_sort: filters.sort || 'recientes',
      p_limit: filters.limit ?? PAGE_SIZE,
      p_offset: filters.offset ?? 0,
    }),
    'No pudimos cargar los productos.',
  );
}

/** Tallas, colores y rango de precios disponibles para los filtros. */
export function fetchCatalogFilters() {
  return run(supabase.rpc('get_catalog_filters'), 'No pudimos cargar los filtros.');
}

/** Producto activo por slug, con variantes, imágenes y categoría. */
export async function fetchProductBySlug(slug) {
  const product = await run(
    supabase
      .from('products')
      .select(
        `id, name, slug, description, price, compare_at_price, is_new,
         category:categories ( id, name, slug ),
         variants:product_variants ( id, size, color, color_hex, sku, stock, is_active ),
         images:product_images ( id, url, alt, width, height, sort_order )`,
      )
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle(),
    'No pudimos cargar el producto.',
  );
  if (!product) return null;
  product.variants = (product.variants ?? []).filter((variant) => variant.is_active);
  product.images = (product.images ?? []).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  return product;
}

/**
 * Datos actuales de las variantes del carrito (precio y stock reales),
 * para avisar de cambios antes de enviar el pedido.
 */
export function fetchVariantsForCart(variantIds) {
  if (!variantIds.length) return Promise.resolve([]);
  return run(
    supabase
      .from('product_variants')
      .select('id, size, color, stock, is_active, product:products!inner ( id, name, slug, price, is_active )')
      .in('id', variantIds),
    'No pudimos verificar la disponibilidad de tu carrito.',
  );
}
