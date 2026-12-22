/** Catálogo: búsqueda, filtros, orden, "Cargar más" y estado en la URL. */
import { h, qs, qsa, render, debounce, setPageMeta } from '../utils/dom.js';
import { formatPrice } from '../utils/format.js';
import { STORE } from '../config.js';
import { fetchCategories, fetchCatalogFilters, searchProducts, PAGE_SIZE } from '../api/catalog.js';
import { productCard } from '../components/product-card.js';
import { skeletonCards, errorState, emptyState } from '../components/states.js';
import { createDrawer } from '../components/drawer.js';
import { icon } from '../components/icons.js';

const SORTS = ['recientes', 'precio-asc', 'precio-desc', 'nombre'];

const els = {
  title: qs('#catalog-title'),
  intro: qs('#catalog-intro'),
  searchForm: qs('#buscar'),
  search: qs('#search-input'),
  sort: qs('#sort-select'),
  count: qs('#results-count'),
  grid: qs('#product-grid'),
  more: qs('#load-more'),
  moreStatus: qs('#load-more-status'),
  active: qs('#active-filters'),
  form: qs('#filters-form'),
  categories: qs('#filter-categories'),
  sizes: qs('#filter-sizes'),
  colors: qs('#filter-colors'),
  minPrice: qs('#min-price'),
  maxPrice: qs('#max-price'),
  onSale: qs('#filter-sale'),
  onlyNew: qs('#filter-new'),
  clear: qs('#clear-filters'),
  showResults: qs('#show-results'),
  filtersPanel: qs('#filters'),
  filtersToggle: qs('#filters-toggle'),
};

let categories = [];
let state = readStateFromUrl();
let offset = 0;
let total = 0;
let requestId = 0;

/* ---------- Estado ↔ URL ---------- */

function splitParam(value) {
  return (value ?? '').split(',').map((v) => v.trim()).filter(Boolean).slice(0, 20);
}

function toNumber(value) {
  if (value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function readStateFromUrl() {
  const p = new URLSearchParams(window.location.search);
  return {
    q: (p.get('q') ?? '').slice(0, 80),
    category: p.get('categoria') ?? '',
    sizes: splitParam(p.get('talla')),
    colors: splitParam(p.get('color')),
    minPrice: toNumber(p.get('min')),
    maxPrice: toNumber(p.get('max')),
    onSale: p.get('oferta') === '1',
    onlyNew: p.get('nuevo') === '1',
    sort: SORTS.includes(p.get('orden')) ? p.get('orden') : 'recientes',
  };
}

function writeStateToUrl() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.category) p.set('categoria', state.category);
  if (state.sizes.length) p.set('talla', state.sizes.join(','));
  if (state.colors.length) p.set('color', state.colors.join(','));
  if (state.minPrice != null) p.set('min', state.minPrice);
  if (state.maxPrice != null) p.set('max', state.maxPrice);
  if (state.onSale) p.set('oferta', '1');
  if (state.onlyNew) p.set('nuevo', '1');
  if (state.sort !== 'recientes') p.set('orden', state.sort);
  const query = p.toString();
  history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
}

/* ---------- Encabezado y SEO ---------- */

function updateHeading() {
  const category = categories.find((c) => c.slug === state.category);
  let title = 'Catálogo';
  let intro = 'Explora todas nuestras prendas.';
  if (category) {
    title = category.name;
    intro = category.description || `Descubre nuestra selección de ${category.name.toLowerCase()}.`;
  } else if (state.onSale) {
    title = 'Ofertas';
    intro = 'Prendas seleccionadas con precio especial.';
  } else if (state.onlyNew) {
    title = 'Novedades';
    intro = 'Lo último que llegó a la tienda.';
  }
  els.title.textContent = title;
  els.intro.textContent = intro;
  setPageMeta({ title: `${title} | ${STORE.name}`, description: intro });
}

/* ---------- Opciones de filtro ---------- */

function renderCategoryOptions() {
  const options = [{ slug: '', name: 'Todas' }, ...categories];
  render(
    els.categories,
    options.map((category) =>
      h(
        'label',
        { class: 'radio-option' },
        h('input', { type: 'radio', name: 'categoria', value: category.slug, checked: state.category === category.slug }),
        category.name,
      ),
    ),
  );
}

function renderSizeOptions(sizes) {
  if (!sizes.length) {
    els.sizes.closest('fieldset').hidden = true;
    return;
  }
  render(
    els.sizes,
    sizes.map((size) =>
      h(
        'label',
        { class: 'chip' },
        h('input', { type: 'checkbox', class: 'visually-hidden', name: 'talla', value: size, checked: state.sizes.includes(size) }),
        h('span', {}, size),
      ),
    ),
  );
}

function renderColorOptions(colors) {
  if (!colors.length) {
    els.colors.closest('fieldset').hidden = true;
    return;
  }
  render(
    els.colors,
    colors.map((color) =>
      h(
        'label',
        { class: 'swatch-option' },
        h('input', { type: 'checkbox', class: 'visually-hidden', name: 'color', value: color.name, checked: state.colors.includes(color.name) }),
        h('span', { class: 'swatch', style: { backgroundColor: color.hex || '#cccccc' }, 'aria-hidden': 'true' }),
        h('span', { class: 'swatch-option__name' }, color.name),
      ),
    ),
  );
}

function syncFormFromState() {
  els.search.value = state.q;
  els.sort.value = state.sort;
  els.minPrice.value = state.minPrice ?? '';
  els.maxPrice.value = state.maxPrice ?? '';
  els.onSale.checked = state.onSale;
  els.onlyNew.checked = state.onlyNew;
  qsa('input[name="categoria"]', els.form).forEach((input) => (input.checked = input.value === state.category));
  qsa('input[name="talla"]', els.form).forEach((input) => (input.checked = state.sizes.includes(input.value)));
  qsa('input[name="color"]', els.form).forEach((input) => (input.checked = state.colors.includes(input.value)));
}

function readFormIntoState() {
  const data = new FormData(els.form);
  let min = toNumber(els.minPrice.value);
  let max = toNumber(els.maxPrice.value);
  if (min != null && max != null && min > max) [min, max] = [max, min];
  state = {
    ...state,
    category: data.get('categoria') ?? '',
    sizes: data.getAll('talla'),
    colors: data.getAll('color'),
    minPrice: min,
    maxPrice: max,
    onSale: els.onSale.checked,
    onlyNew: els.onlyNew.checked,
  };
}

/* ---------- Filtros activos (pastillas) ---------- */

function renderActiveFilters() {
  const pills = [];
  const add = (label, remove) =>
    pills.push(
      h(
        'button',
        {
          type: 'button',
          class: 'filter-pill',
          'aria-label': `Quitar filtro: ${label}`,
          onclick: () => {
            remove();
            applyState();
          },
        },
        label,
        icon('close'),
      ),
    );

  if (state.q) add(`“${state.q}”`, () => (state.q = ''));
  const category = categories.find((c) => c.slug === state.category);
  if (category) add(category.name, () => (state.category = ''));
  state.sizes.forEach((size) => add(`Talla ${size}`, () => (state.sizes = state.sizes.filter((s) => s !== size))));
  state.colors.forEach((color) => add(color, () => (state.colors = state.colors.filter((c) => c !== color))));
  if (state.minPrice != null) add(`Desde ${formatPrice(state.minPrice)}`, () => (state.minPrice = null));
  if (state.maxPrice != null) add(`Hasta ${formatPrice(state.maxPrice)}`, () => (state.maxPrice = null));
  if (state.onSale) add('En oferta', () => (state.onSale = false));
  if (state.onlyNew) add('Novedades', () => (state.onlyNew = false));

  render(els.active, pills);
}

const hasFilters = () =>
  Boolean(state.q || state.category || state.sizes.length || state.colors.length || state.minPrice != null || state.maxPrice != null || state.onSale || state.onlyNew);

function clearFilters() {
  state = { q: '', category: '', sizes: [], colors: [], minPrice: null, maxPrice: null, onSale: false, onlyNew: false, sort: state.sort };
  applyState();
}

/* ---------- Resultados ---------- */

function updateCount() {
  const label = `${total} producto${total === 1 ? '' : 's'}`;
  els.count.textContent = label;
  els.showResults.textContent = total ? `Ver ${label}` : 'Ver resultados';
  const remaining = total - offset;
  els.more.hidden = remaining <= 0;
  els.moreStatus.textContent = total ? `Mostrando ${Math.min(offset, total)} de ${total}` : '';
}

async function loadProducts({ append = false } = {}) {
  const current = ++requestId;
  if (!append) {
    offset = 0;
    els.grid.setAttribute('aria-busy', 'true');
    render(els.grid, skeletonCards(8));
    els.more.hidden = true;
    els.moreStatus.textContent = '';
    els.count.textContent = 'Cargando productos…';
  } else {
    els.more.disabled = true;
    els.more.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Cargando…');
  }

  try {
    const result = await searchProducts({ ...state, offset, limit: PAGE_SIZE });
    if (current !== requestId) return;
    total = result.total;
    const cards = result.items.map((product, index) => productCard(product, { eager: !append && index < 4, headingLevel: 'h2' }));

    if (!append) {
      if (!cards.length) {
        render(
          els.grid,
          emptyState({
            title: 'No encontramos productos',
            text: hasFilters() ? 'Prueba con otros filtros o con una búsqueda diferente.' : 'Aún no hay productos publicados.',
            action: hasFilters() ? { label: 'Limpiar filtros', onClick: clearFilters } : null,
          }),
        );
      } else render(els.grid, cards);
    } else {
      els.grid.append(...cards);
      cards[0]?.querySelector('a')?.focus();
    }
    offset += result.items.length;
    updateCount();
  } catch (error) {
    if (current !== requestId) return;
    if (append) {
      els.moreStatus.textContent = error.message;
    } else {
      els.count.textContent = '';
      render(els.grid, errorState(error.message, () => loadProducts()));
    }
  } finally {
    if (current === requestId) {
      els.grid.setAttribute('aria-busy', 'false');
      els.more.disabled = false;
      els.more.textContent = 'Cargar más';
    }
  }
}

function applyState() {
  syncFormFromState();
  writeStateToUrl();
  updateHeading();
  renderActiveFilters();
  loadProducts();
}

/* ---------- Eventos ---------- */

function bindEvents() {
  const drawer = createDrawer(els.filtersPanel, { staticMedia: '(min-width: 1024px)' });
  els.filtersToggle.addEventListener('click', () => drawer.open(els.filtersToggle));
  els.showResults.addEventListener('click', () => drawer.close());

  const onFiltersChange = () => {
    readFormIntoState();
    writeStateToUrl();
    updateHeading();
    renderActiveFilters();
    loadProducts();
  };
  els.form.addEventListener('change', (event) => {
    if (event.target === els.minPrice || event.target === els.maxPrice) return;
    onFiltersChange();
  });
  const onPrice = debounce(onFiltersChange, 600);
  els.minPrice.addEventListener('input', onPrice);
  els.maxPrice.addEventListener('input', onPrice);
  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    onFiltersChange();
    drawer.close();
  });

  els.clear.addEventListener('click', clearFilters);

  els.sort.addEventListener('change', () => {
    state.sort = SORTS.includes(els.sort.value) ? els.sort.value : 'recientes';
    writeStateToUrl();
    loadProducts();
  });

  const onSearch = debounce(() => {
    const value = els.search.value.trim().slice(0, 80);
    if (value === state.q) return;
    state.q = value;
    writeStateToUrl();
    renderActiveFilters();
    loadProducts();
  }, 400);
  els.search.addEventListener('input', onSearch);
  els.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    onSearch();
  });

  els.more.addEventListener('click', () => loadProducts({ append: true }));

  if (window.location.hash === '#buscar') els.search.focus();
}

async function loadFilterOptions() {
  try {
    const [categoryList, options] = await Promise.all([fetchCategories(), fetchCatalogFilters()]);
    categories = categoryList;
    renderCategoryOptions();
    renderSizeOptions(options?.sizes ?? []);
    renderColorOptions(options?.colors ?? []);
    if (options?.max_price) els.maxPrice.placeholder = String(Math.ceil(options.max_price));
    updateHeading();
    renderActiveFilters();
  } catch (error) {
    render(els.categories, h('p', { class: 'field-error', role: 'alert' }, error.message));
  }
}

bindEvents();
syncFormFromState();
updateHeading();
renderActiveFilters();
loadFilterOptions();
loadProducts();
