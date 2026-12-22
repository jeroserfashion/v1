/** Vista de productos: listado, búsqueda, ocultar/mostrar y eliminar. */
import { h, render } from '../utils/dom.js';
import { formatPrice } from '../utils/format.js';
import { supabase, run } from '../lib/supabase.js';
import { toast } from '../components/toast.js';
import { icon } from '../components/icons.js';
import { errorState, emptyState, loadingText } from '../components/states.js';
import { PLACEHOLDER_IMAGE, productUrl } from '../components/product-card.js';
import { confirmAction, viewHeader, withBusy } from './ui.js';
import { removeStoredFiles } from './image-upload.js';
import { downloadSitemap } from './sitemap.js';

export function renderProductsView(container) {
  let products = [];
  let categories = [];

  const searchInput = h('input', { class: 'input', id: 'product-search', type: 'search', placeholder: 'Nombre o slug', maxlength: 60 });
  const categoryFilter = h('select', { class: 'select', id: 'product-category-filter' });
  const visibilityFilter = h(
    'select',
    { class: 'select', id: 'product-visibility-filter' },
    h('option', { value: '' }, 'Todos'),
    h('option', { value: 'active' }, 'Visibles'),
    h('option', { value: 'hidden' }, 'Ocultos'),
  );
  const list = h('div', { class: 'table-wrap', 'aria-live': 'polite' });

  render(
    container,
    viewHeader(
      'Productos',
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline',
          title: 'Descarga sitemap.xml con los productos visibles para subirlo al sitio',
          onclick: (event) =>
            withBusy(event.currentTarget, 'Generando…', async () => {
              try {
                const total = await downloadSitemap();
                toast(`sitemap.xml generado con ${total} URL. Reemplaza el archivo del proyecto y vuelve a publicar.`, { type: 'success', duration: 8000 });
              } catch (error) {
                toast(error.message, { type: 'error' });
              }
            }),
        },
        'Generar sitemap',
      ),
      h('a', { class: 'btn', href: '#productos/nuevo' }, icon('plus', 18), 'Nuevo producto'),
    ),
    h(
      'div',
      { class: 'admin-toolbar' },
      h('div', { class: 'field admin-toolbar__grow' }, h('label', { for: 'product-search' }, 'Buscar'), searchInput),
      h('div', { class: 'field' }, h('label', { for: 'product-category-filter' }, 'Categoría'), categoryFilter),
      h('div', { class: 'field' }, h('label', { for: 'product-visibility-filter' }, 'Visibilidad'), visibilityFilter),
    ),
    list,
  );

  function filtered() {
    const term = searchInput.value.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!term || p.name.toLowerCase().includes(term) || p.slug.includes(term)) &&
        (!categoryFilter.value || String(p.category_id) === categoryFilter.value) &&
        (!visibilityFilter.value || (visibilityFilter.value === 'active') === p.is_active),
    );
  }

  function renderTable() {
    const rows = filtered();
    if (!rows.length) {
      render(
        list,
        emptyState({
          title: products.length ? 'Sin resultados' : 'Aún no hay productos',
          text: products.length ? 'Prueba con otra búsqueda o filtro.' : 'Crea tu primer producto para empezar a vender.',
          iconName: 'box',
          action: products.length ? null : { label: 'Nuevo producto', href: '#productos/nuevo' },
        }),
      );
      return;
    }
    render(
      list,
      h(
        'table',
        { class: 'data-table admin-table' },
        h('caption', { class: 'visually-hidden' }, 'Listado de productos'),
        h(
          'thead',
          {},
          h('tr', {}, ['Imagen', 'Producto', 'Categoría', 'Precio', 'Stock', 'Estado', 'Acciones'].map((t) => h('th', { scope: 'col' }, t))),
        ),
        h('tbody', {}, rows.map(productRow)),
      ),
    );
  }

  function productRow(product) {
    const image = [...(product.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
    const stock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
    return h(
      'tr',
      { class: product.is_active ? '' : 'is-muted' },
      h('td', {}, h('img', { class: 'admin-thumb', src: image?.url || PLACEHOLDER_IMAGE, alt: '', width: 48, height: 64, loading: 'lazy' })),
      h(
        'td',
        {},
        h('a', { href: `#productos/${product.id}`, class: 'admin-strong-link' }, product.name),
        h('br'),
        h('span', { class: 'muted admin-small' }, product.slug),
      ),
      h('td', {}, product.category?.name ?? h('span', { class: 'muted' }, 'Sin categoría')),
      h(
        'td',
        {},
        formatPrice(product.price),
        product.compare_at_price ? h('span', { class: 'muted admin-small' }, h('br'), 'Antes ', formatPrice(product.compare_at_price)) : null,
      ),
      h('td', {}, stock > 0 ? String(stock) : h('span', { class: 'status status--cancelado' }, 'Agotado')),
      h(
        'td',
        {},
        h('span', { class: `status ${product.is_active ? 'status--entregado' : 'status--pendiente'}` }, product.is_active ? 'Visible' : 'Oculto'),
        product.is_new ? h('span', { class: 'status status--confirmado' }, 'Nuevo') : null,
      ),
      h(
        'td',
        {},
        h(
          'div',
          { class: 'admin-actions' },
          h('a', { class: 'icon-btn', href: `#productos/${product.id}`, 'aria-label': `Editar ${product.name}`, title: 'Editar' }, icon('edit', 18)),
          h(
            'button',
            {
              type: 'button',
              class: 'icon-btn',
              'aria-label': product.is_active ? `Ocultar ${product.name} de la tienda` : `Mostrar ${product.name} en la tienda`,
              title: product.is_active ? 'Ocultar' : 'Mostrar',
              onclick: () => toggleActive(product),
            },
            icon(product.is_active ? 'eyeOff' : 'eye', 18),
          ),
          product.is_active
            ? h('a', { class: 'icon-btn', href: productUrl(product.slug), target: '_blank', rel: 'noopener', 'aria-label': `Ver ${product.name} en la tienda (nueva pestaña)`, title: 'Ver en la tienda' }, icon('search', 18))
            : null,
          h(
            'button',
            { type: 'button', class: 'icon-btn icon-btn--danger', 'aria-label': `Eliminar ${product.name}`, title: 'Eliminar', onclick: () => deleteProduct(product) },
            icon('trash', 18),
          ),
        ),
      ),
    );
  }

  async function toggleActive(product) {
    try {
      await run(supabase.from('products').update({ is_active: !product.is_active }).eq('id', product.id), 'No pudimos cambiar la visibilidad.');
      product.is_active = !product.is_active;
      toast(product.is_active ? `"${product.name}" ahora es visible.` : `"${product.name}" quedó oculto.`, { type: 'success' });
      renderTable();
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function deleteProduct(product) {
    const ok = await confirmAction(
      `¿Eliminar "${product.name}" definitivamente? Se borrarán sus variantes e imágenes. Los pedidos anteriores se conservan. Si solo quieres dejar de venderlo, usa "Ocultar".`,
      { confirmLabel: 'Eliminar', danger: true },
    );
    if (!ok) return;
    try {
      const images = await run(supabase.from('product_images').select('storage_path').eq('product_id', product.id), 'No pudimos leer las imágenes.');
      await run(supabase.from('products').delete().eq('id', product.id), 'No pudimos eliminar el producto.');
      try {
        await removeStoredFiles(images.map((img) => img.storage_path));
      } catch (error) {
        toast(`Producto eliminado, pero algunas imágenes no se borraron del almacenamiento: ${error.message}`, { type: 'error' });
      }
      products = products.filter((p) => p.id !== product.id);
      toast(`"${product.name}" eliminado.`, { type: 'success' });
      renderTable();
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function load() {
    render(list, loadingText('Cargando productos…'), h('div', { class: 'skeleton admin-skeleton' }));
    try {
      [products, categories] = await Promise.all([
        run(
          supabase
            .from('products')
            .select('id, name, slug, price, compare_at_price, is_active, is_new, category_id, category:categories ( name ), variants:product_variants ( stock ), images:product_images ( url, sort_order )')
            .order('created_at', { ascending: false })
            .range(0, 999),
          'No pudimos cargar los productos.',
        ),
        run(supabase.from('categories').select('id, name').order('sort_order').order('name'), 'No pudimos cargar las categorías.'),
      ]);
      render(
        categoryFilter,
        h('option', { value: '' }, 'Todas'),
        categories.map((c) => h('option', { value: String(c.id) }, c.name)),
      );
      renderTable();
    } catch (error) {
      render(list, errorState(error.message, load));
    }
  }

  searchInput.addEventListener('input', renderTable);
  categoryFilter.addEventListener('change', renderTable);
  visibilityFilter.addEventListener('change', renderTable);
  load();
}
