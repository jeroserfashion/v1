/** Tarjeta de producto: imagen 3:4, segunda imagen al pasar el cursor y etiquetas. */
import { h } from '../utils/dom.js';
import { formatPrice, discountPercent } from '../utils/format.js';

export const PLACEHOLDER_IMAGE = '/assets/img/placeholder.svg';

export const productUrl = (slug) => `/producto?slug=${encodeURIComponent(slug)}`;

export function priceBlock(price, compareAtPrice, { large = false } = {}) {
  const onSale = discountPercent(price, compareAtPrice) > 0;
  return h(
    'p',
    { class: `price${large ? ' price--lg' : ''}` },
    onSale ? h('span', { class: 'visually-hidden' }, 'Precio de oferta: ') : null,
    h('span', { class: `price__current${onSale ? ' price__current--sale' : ''}` }, formatPrice(price)),
    onSale ? h('span', { class: 'visually-hidden' }, 'Precio anterior: ') : null,
    onSale ? h('s', { class: 'price__compare' }, formatPrice(compareAtPrice)) : null,
  );
}

export function productBadges(product, { soldOut } = {}) {
  const discount = discountPercent(product.price, product.compare_at_price);
  const badges = [];
  if (soldOut) badges.push(h('span', { class: 'badge badge--soldout' }, 'Agotado'));
  if (discount > 0) badges.push(h('span', { class: 'badge badge--sale' }, `Oferta −${discount}%`));
  if (product.is_new) badges.push(h('span', { class: 'badge badge--new' }, 'Nuevo'));
  return badges;
}

/**
 * product: { name, slug, price, compare_at_price, is_new, category_name, stock, images: [{url, alt, width, height}] }
 * eager: true solo para las tarjetas visibles al cargar la página.
 */
export function productCard(product, { eager = false, headingLevel = 'h3' } = {}) {
  const [main, alt] = product.images ?? [];
  const soldOut = Number(product.stock) <= 0;
  const loading = eager ? 'eager' : 'lazy';

  return h(
    'article',
    { class: `product-card${soldOut ? ' is-soldout' : ''}` },
    h(
      'a',
      { class: 'product-card__link', href: productUrl(product.slug) },
      h(
        'div',
        { class: 'product-card__media' },
        h('img', {
          class: 'product-card__img',
          src: main?.url || PLACEHOLDER_IMAGE,
          alt: main?.alt || product.name,
          width: main?.width || 600,
          height: main?.height || 800,
          loading,
          decoding: 'async',
        }),
        alt
          ? h('img', {
              class: 'product-card__img-alt',
              src: alt.url,
              alt: '',
              'aria-hidden': 'true',
              width: alt.width || 600,
              height: alt.height || 800,
              loading: 'lazy',
              decoding: 'async',
            })
          : null,
        h('div', { class: 'product-card__badges' }, productBadges(product, { soldOut })),
      ),
      h(
        'div',
        { class: 'product-card__body' },
        product.category_name ? h('p', { class: 'product-card__category' }, product.category_name) : null,
        h(headingLevel, { class: 'product-card__name' }, product.name),
        priceBlock(product.price, product.compare_at_price),
      ),
    ),
  );
}
