/** Detalle de producto: galería, variantes con stock, guía de tallas y relacionados. */
import { h, qs, qsa, render, getParam, setPageMeta, setJsonLd } from '../utils/dom.js';
import { compareSizes } from '../utils/format.js';
import { STORE } from '../config.js';
import { fetchProductBySlug, searchProducts } from '../api/catalog.js';
import { productCard, priceBlock, productBadges, productUrl, PLACEHOLDER_IMAGE } from '../components/product-card.js';
import { quantityStepper } from '../components/quantity-stepper.js';
import { errorState, emptyState } from '../components/states.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { openCart } from '../components/cart-drawer.js';
import { addItem, MAX_PER_ITEM } from '../store/cart.js';

const root = qs('#product-root');
const relatedSection = qs('#related');
const relatedGrid = qs('#related-grid');
const sizeGuide = qs('#size-guide');

const absoluteUrl = (path) => new URL(path, STORE.siteUrl).href;
const LOW_STOCK = 3;

/* ---------- Galería ---------- */

function gallery(product) {
  const images = product.images.length
    ? product.images
    : [{ url: PLACEHOLDER_IMAGE, alt: product.name, width: 600, height: 800 }];

  const main = h('img', {
    src: images[0].url,
    alt: images[0].alt || product.name,
    width: images[0].width || 900,
    height: images[0].height || 1200,
    fetchpriority: 'high',
    decoding: 'async',
  });

  const thumbs = images.map((image, index) =>
    h(
      'li',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'gallery__thumb',
          'aria-label': `Ver imagen ${index + 1} de ${images.length}`,
          'aria-current': index === 0 ? 'true' : 'false',
          onclick: (event) => {
            main.classList.add('is-loading');
            main.src = image.url;
            main.alt = image.alt || product.name;
            main.addEventListener('load', () => main.classList.remove('is-loading'), { once: true });
            qsa('.gallery__thumb', root).forEach((btn) => btn.setAttribute('aria-current', 'false'));
            event.currentTarget.setAttribute('aria-current', 'true');
          },
        },
        h('img', { src: image.url, alt: '', width: 68, height: 91, loading: 'lazy', decoding: 'async' }),
      ),
    ),
  );

  return h(
    'div',
    { class: 'gallery' },
    h('div', { class: 'gallery__main' }, main),
    images.length > 1 ? h('ul', { class: 'gallery__thumbs', role: 'list', 'aria-label': 'Imágenes del producto' }, thumbs) : null,
  );
}

/* ---------- Selector de variantes ---------- */

function uniqueColors(variants) {
  const map = new Map();
  variants.forEach((v) => {
    if (!map.has(v.color)) map.set(v.color, v.color_hex);
  });
  return [...map].map(([name, hex]) => ({ name, hex }));
}

function purchaseForm(product) {
  const variants = product.variants;
  const totalStock = variants.reduce((sum, v) => sum + v.stock, 0);
  const colors = uniqueColors(variants);
  const sizes = [...new Set(variants.map((v) => v.size))].sort(compareSizes);
  const findVariant = (color, size) => variants.find((v) => v.color === color && v.size === size);
  const colorHasStock = (color) => variants.some((v) => v.color === color && v.stock > 0);

  const selection = {
    color: colors.find((c) => colorHasStock(c.name))?.name ?? colors[0]?.name ?? null,
    size: null,
  };

  const colorLabel = h('span', { class: 'selected-value' });
  const colorOptions = h('div', { class: 'swatches' });
  const sizeOptions = h('div', { class: 'chips' });
  const stockStatus = h('p', { class: 'stock-status', 'aria-live': 'polite' });
  const optionError = h('p', { class: 'field-error', id: 'option-error', role: 'alert' });
  const stepper = quantityStepper({ value: 1, max: MAX_PER_ITEM, label: 'Cantidad' });
  const addButton = h('button', { type: 'submit', class: 'btn btn--block' }, icon('bag', 18), 'Agregar al carrito');

  function renderColors() {
    colorLabel.textContent = selection.color ?? '';
    render(
      colorOptions,
      colors.map((color) =>
        h(
          'label',
          { class: `swatch-option${colorHasStock(color.name) ? '' : ' is-unavailable'}` },
          h('input', {
            type: 'radio',
            name: 'color',
            value: color.name,
            class: 'visually-hidden',
            checked: color.name === selection.color,
          }),
          h('span', { class: 'swatch', style: { backgroundColor: color.hex || '#cccccc' }, 'aria-hidden': 'true' }),
          h('span', { class: 'swatch-option__name' }, color.name),
          colorHasStock(color.name) ? null : h('span', { class: 'visually-hidden' }, ' (agotado)'),
        ),
      ),
    );
  }

  function renderSizes() {
    render(
      sizeOptions,
      sizes.map((size) => {
        const variant = findVariant(selection.color, size);
        const available = Boolean(variant && variant.stock > 0);
        return h(
          'label',
          { class: 'chip' },
          h('input', {
            type: 'radio',
            name: 'talla',
            value: size,
            class: 'visually-hidden',
            disabled: !available,
            checked: available && size === selection.size,
            'aria-describedby': 'option-error',
          }),
          h('span', {}, size, available ? null : h('span', { class: 'visually-hidden' }, ' (agotada)')),
        );
      }),
    );
  }

  function updateStatus() {
    stockStatus.className = 'stock-status';
    if (totalStock <= 0) {
      stockStatus.textContent = 'Este producto está agotado por ahora.';
      stockStatus.classList.add('stock-status--out');
      return;
    }
    const variant = findVariant(selection.color, selection.size);
    if (!selection.size || !variant) {
      stockStatus.textContent = sizes.length > 1 ? 'Selecciona una talla.' : '';
      stepper.setMax(MAX_PER_ITEM);
      return;
    }
    if (variant.stock <= 0) {
      stockStatus.textContent = 'Agotado en esta combinación.';
      stockStatus.classList.add('stock-status--out');
    } else if (variant.stock <= LOW_STOCK) {
      stockStatus.textContent = `¡Solo quedan ${variant.stock}!`;
      stockStatus.classList.add('stock-status--low');
    } else {
      stockStatus.textContent = 'Disponible';
      stockStatus.classList.add('stock-status--ok');
    }
    stepper.setMax(Math.min(MAX_PER_ITEM, Math.max(1, variant.stock)));
  }

  function autoSelectSingleSize() {
    const available = sizes.filter((size) => findVariant(selection.color, size)?.stock > 0);
    if (available.length === 1 && sizes.length === 1) selection.size = available[0];
  }

  const form = h(
    'form',
    { class: 'product-form', novalidate: true },
    colors.length
      ? h('fieldset', { class: 'option-group' }, h('legend', {}, h('span', {}, 'Color: ', colorLabel)), colorOptions)
      : null,
    sizes.length
      ? h(
          'fieldset',
          { class: 'option-group' },
          h(
            'legend',
            {},
            h('span', {}, 'Talla'),
            h('button', { type: 'button', class: 'btn-link', onclick: () => sizeGuide.showModal() }, 'Guía de tallas'),
          ),
          sizeOptions,
        )
      : null,
    stockStatus,
    h('div', { class: 'product-form__actions' }, stepper.element, addButton),
    optionError,
  );

  form.addEventListener('change', (event) => {
    if (event.target.name === 'color') {
      selection.color = event.target.value;
      if (!(findVariant(selection.color, selection.size)?.stock > 0)) selection.size = null;
      autoSelectSingleSize();
      renderColors();
      renderSizes();
      qs(`input[name="color"][value="${CSS.escape(selection.color)}"]`, form)?.focus();
    }
    if (event.target.name === 'talla') {
      selection.size = event.target.value;
      optionError.textContent = '';
    }
    updateStatus();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const variant = findVariant(selection.color, selection.size);
    if (!variant || variant.stock <= 0) {
      optionError.textContent = 'Selecciona una talla disponible antes de agregar al carrito.';
      qs('input[name="talla"]:not(:disabled)', form)?.focus();
      return;
    }
    const added = addItem(
      {
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        size: variant.size,
        color: variant.color,
        price: Number(product.price),
        image: product.images[0]?.url ?? '',
        stock: variant.stock,
      },
      stepper.value,
    );
    if (added === 0) {
      toast('Ya tienes en el carrito toda la cantidad disponible de esta talla.', { type: 'error' });
      return;
    }
    if (added < stepper.value) toast(`Solo pudimos agregar ${added} unidad(es) por disponibilidad.`);
    stepper.reset();
    openCart(addButton);
  });

  if (totalStock <= 0 || !variants.length) {
    addButton.disabled = true;
    addButton.replaceChildren('Agotado');
  }

  autoSelectSingleSize();
  renderColors();
  renderSizes();
  updateStatus();
  return { form, soldOut: totalStock <= 0 };
}

/* ---------- Página ---------- */

function infoAccordions() {
  return [
    h(
      'details',
      { class: 'accordion' },
      h('summary', {}, 'Cómo hacer tu pedido'),
      h(
        'div',
        { class: 'accordion__content' },
        h('p', {}, 'Agrega tus prendas al carrito, completa tus datos y envíanos el resumen por WhatsApp. Ahí confirmamos disponibilidad, envío y forma de pago.'),
      ),
    ),
    h(
      'details',
      { class: 'accordion' },
      h('summary', {}, 'Envíos y devoluciones'),
      h(
        'div',
        { class: 'accordion__content' },
        h('p', {}, 'Consulta tiempos, costos y condiciones de cambio en nuestra página de ', h('a', { href: '/envios' }, 'envíos y devoluciones'), '.'),
      ),
    ),
  ];
}

function whatsappQuestionLink(product) {
  if (!STORE.whatsapp) return null;
  const text = `Hola, quisiera saber cuándo vuelve a estar disponible: ${product.name} (${absoluteUrl(productUrl(product.slug))})`;
  return h(
    'a',
    { class: 'btn btn--outline btn--block', href: `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer' },
    icon('chat', 18),
    'Consultar disponibilidad',
  );
}

function setProductSeo(product, soldOut) {
  const url = absoluteUrl(productUrl(product.slug));
  const description = (product.description || `${product.name} en ${STORE.name}.`).replace(/\s+/g, ' ').slice(0, 155);
  const images = product.images.map((image) => absoluteUrl(image.url));
  setPageMeta({ title: `${product.name} | ${STORE.name}`, description, url, image: images[0] });
  setJsonLd('product', {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description,
    image: images,
    sku: String(product.id),
    category: product.category?.name,
    brand: { '@type': 'Brand', name: STORE.name },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: STORE.currency,
      price: Number(product.price).toFixed(2),
      availability: soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  });
}

function breadcrumb(product) {
  return h(
    'nav',
    { class: 'breadcrumb', 'aria-label': 'Ruta de navegación' },
    h(
      'ol',
      { role: 'list' },
      h('li', {}, h('a', { href: '/' }, 'Inicio')),
      h('li', {}, h('a', { href: '/catalogo' }, 'Catálogo')),
      product.category
        ? h('li', {}, h('a', { href: `/catalogo?categoria=${encodeURIComponent(product.category.slug)}` }, product.category.name))
        : null,
      h('li', { 'aria-current': 'page' }, product.name),
    ),
  );
}

async function loadRelated(product) {
  if (!product.category) return;
  try {
    const { items } = await searchProducts({ category: product.category.slug, limit: 5 });
    const related = items.filter((item) => item.id !== product.id).slice(0, 4);
    if (!related.length) return;
    render(relatedGrid, related.map((item) => productCard(item)));
    relatedSection.hidden = false;
  } catch (error) {
    console.error(error); // Los relacionados son secundarios: no bloquean la página.
  }
}

function renderProduct(product) {
  const { form, soldOut } = purchaseForm(product);
  render(
    root,
    breadcrumb(product),
    h(
      'div',
      { class: 'product-layout' },
      gallery(product),
      h(
        'div',
        { class: 'product-info' },
        product.category ? h('p', { class: 'eyebrow' }, product.category.name) : null,
        h('h1', { class: 'product-info__title' }, product.name),
        priceBlock(product.price, product.compare_at_price, { large: true }),
        h('div', { class: 'product-info__badges' }, productBadges(product, { soldOut })),
        form,
        soldOut ? whatsappQuestionLink(product) : null,
        product.description
          ? h('div', { class: 'product-info__desc' }, h('h2', {}, 'Descripción'), h('p', {}, product.description))
          : null,
        infoAccordions(),
      ),
    ),
  );
  setProductSeo(product, soldOut);
  loadRelated(product);
}

function renderNotFound() {
  setPageMeta({ title: `Producto no encontrado | ${STORE.name}` });
  qs('meta[name="robots"]')?.setAttribute('content', 'noindex');
  render(
    root,
    emptyState({
      title: 'Producto no disponible',
      text: 'Es posible que el enlace sea incorrecto o que el producto ya no esté a la venta.',
      iconName: 'box',
      action: { label: 'Ver catálogo', href: '/catalogo' },
    }),
  );
}

async function init() {
  const slug = getParam('slug');
  root.setAttribute('aria-busy', 'true');
  try {
    if (!slug) return renderNotFound();
    const product = await fetchProductBySlug(slug.slice(0, 120));
    if (!product) return renderNotFound();
    renderProduct(product);
  } catch (error) {
    render(root, errorState(error.message, init));
  } finally {
    root.setAttribute('aria-busy', 'false');
  }
}

// Guía de tallas: cerrar con el botón o haciendo clic fuera del cuadro.
sizeGuide.addEventListener('click', (event) => {
  if (event.target === sizeGuide || event.target.closest('[data-dialog-close]')) sizeGuide.close();
});

init();
