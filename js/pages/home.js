/** Página de inicio: categorías destacadas, novedades y ofertas. */
import { h, qs, render } from '../utils/dom.js';
import { fetchCategories, searchProducts } from '../api/catalog.js';
import { productCard, PLACEHOLDER_IMAGE } from '../components/product-card.js';
import { skeletonCards, errorState, emptyState } from '../components/states.js';

function categoryTile(category, index) {
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'category-tile', href: `/catalogo?categoria=${encodeURIComponent(category.slug)}` },
      h(
        'div',
        { class: 'category-tile__media' },
        h('img', {
          src: category.image_url || PLACEHOLDER_IMAGE,
          alt: '',
          width: 600,
          height: 800,
          loading: index < 2 ? 'eager' : 'lazy',
          decoding: 'async',
        }),
      ),
      h('span', { class: 'category-tile__name' }, category.name),
    ),
  );
}

async function loadCategories() {
  const list = qs('#home-categories');
  list.setAttribute('aria-busy', 'true');
  try {
    let categories = await fetchCategories({ featuredOnly: true });
    if (!categories.length) categories = await fetchCategories();
    if (!categories.length) {
      qs('#categories-section').hidden = true;
      return;
    }
    render(list, categories.slice(0, 4).map(categoryTile));
  } catch (error) {
    render(list, h('li', { class: 'state-wrap' }, errorState(error.message, loadCategories)));
  } finally {
    list.setAttribute('aria-busy', 'false');
  }
}

/** Carga una rejilla de productos; hideIfEmpty oculta la sección completa. */
async function loadProductGrid(options) {
  const { gridId, sectionId, filters, fallbackFilters, emptyText, hideIfEmpty = false } = options;
  const grid = qs(gridId);
  grid.setAttribute('aria-busy', 'true');
  render(grid, skeletonCards(4));
  try {
    let { items } = await searchProducts({ ...filters, limit: 8 });
    if (!items.length && fallbackFilters) ({ items } = await searchProducts({ ...fallbackFilters, limit: 8 }));
    if (!items.length) {
      if (hideIfEmpty) qs(sectionId).hidden = true;
      else render(grid, emptyState({ title: 'Muy pronto', text: emptyText, iconName: 'box' }));
      return;
    }
    render(grid, items.map((product) => productCard(product)));
  } catch (error) {
    render(grid, errorState(error.message, () => loadProductGrid(options)));
  } finally {
    grid.setAttribute('aria-busy', 'false');
  }
}

loadCategories();
loadProductGrid({
  gridId: '#home-new',
  sectionId: '#new-section',
  filters: { onlyNew: true, sort: 'recientes' },
  fallbackFilters: { sort: 'recientes' },
  emptyText: 'Estamos preparando la nueva colección.',
});
loadProductGrid({
  gridId: '#home-sale',
  sectionId: '#sale-section',
  filters: { onSale: true, sort: 'recientes' },
  hideIfEmpty: true,
});
