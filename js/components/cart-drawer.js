/** Carrito lateral: lista, cantidades, eliminar y subtotal. */
import { h, qs, qsa, render } from '../utils/dom.js';
import { formatPrice } from '../utils/format.js';
import { icon } from './icons.js';
import { createDrawer } from './drawer.js';
import { quantityStepper } from './quantity-stepper.js';
import { emptyState } from './states.js';
import { PLACEHOLDER_IMAGE, productUrl } from './product-card.js';
import { getItems, getCount, getSubtotal, setQuantity, removeItem, maxQuantity, onCartChange } from '../store/cart.js';

let drawer;
let body;
let foot;

const variantText = (item) => [item.size && `Talla ${item.size}`, item.color].filter(Boolean).join(' · ');

export function cartItemRow(item) {
  const stepper = quantityStepper({
    value: item.quantity,
    max: Math.max(1, maxQuantity(item)),
    label: `Cantidad de ${item.name}`,
    small: true,
    onChange: (quantity) => setQuantity(item.variantId, quantity),
  });

  return h(
    'li',
    { class: 'cart-item' },
    h(
      'a',
      { class: 'cart-item__media', href: productUrl(item.slug), tabindex: '-1', 'aria-hidden': 'true' },
      h('img', { src: item.image || PLACEHOLDER_IMAGE, alt: '', width: 76, height: 101, loading: 'lazy' }),
    ),
    h(
      'div',
      {},
      h('a', { class: 'cart-item__name', href: productUrl(item.slug) }, item.name),
      h('p', { class: 'cart-item__meta' }, variantText(item)),
      h('p', { class: 'cart-item__price' }, formatPrice(item.price * item.quantity)),
      h(
        'div',
        { class: 'cart-item__row' },
        stepper.element,
        h(
          'button',
          {
            type: 'button',
            class: 'icon-btn cart-item__remove',
            'aria-label': `Eliminar ${item.name} (${variantText(item)}) del carrito`,
            onclick: () => removeItem(item.variantId),
          },
          icon('trash'),
        ),
      ),
      item.quantity >= maxQuantity(item)
        ? h('p', { class: 'cart-item__warning' }, `Máximo disponible: ${maxQuantity(item)}`)
        : null,
    ),
  );
}

function renderCart() {
  const items = getItems();
  const count = getCount();

  qsa('[data-cart-count]').forEach((badge) => {
    const changed = badge.textContent !== String(count);
    badge.textContent = String(count);
    badge.hidden = count === 0;
    if (changed && count > 0) {
      badge.classList.remove('bump');
      void badge.offsetWidth;
      badge.classList.add('bump');
    }
  });
  qsa('[data-cart-toggle]').forEach((btn) =>
    btn.setAttribute('aria-label', count ? `Abrir carrito, ${count} artículo${count === 1 ? '' : 's'}` : 'Abrir carrito, vacío'),
  );

  if (!body) return;

  if (!items.length) {
    render(
      body,
      emptyState({
        title: 'Tu carrito está vacío',
        text: 'Descubre la colección y agrega tus prendas favoritas.',
        iconName: 'bag',
        action: { label: 'Explorar catálogo', href: '/catalogo' },
      }),
    );
    foot.hidden = true;
    return;
  }

  // Conserva el foco del usuario al volver a pintar la lista.
  const focusedLabel = document.activeElement?.closest('.cart-item') ? document.activeElement.getAttribute('aria-label') : null;

  render(body, h('ul', { class: 'cart-list', role: 'list' }, items.map(cartItemRow)));
  foot.hidden = false;
  qs('[data-cart-subtotal]', foot).textContent = formatPrice(getSubtotal());

  if (focusedLabel) {
    const target = qsa('button', body).find((btn) => btn.getAttribute('aria-label') === focusedLabel && !btn.disabled);
    (target ?? qs('button', body))?.focus();
  }
}

export function initCartDrawer() {
  body = h('div', { class: 'drawer__body' });
  foot = h(
    'div',
    { class: 'drawer__foot' },
    h('p', { class: 'cart-subtotal' }, h('span', {}, 'Subtotal'), h('span', { dataset: { cartSubtotal: '' } }, '')),
    h('p', { class: 'cart-note' }, 'El costo de envío se coordina por WhatsApp al confirmar tu pedido.'),
    h(
      'div',
      { class: 'cart-foot-actions' },
      h('a', { class: 'btn btn--block', href: '/pedido' }, 'Finalizar pedido'),
      h('button', { type: 'button', class: 'btn-link', dataset: { drawerClose: '' } }, 'Seguir comprando'),
    ),
  );

  const panel = h(
    'div',
    { id: 'cart-drawer', class: 'drawer drawer--right', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cart-title' },
    h(
      'div',
      { class: 'drawer__head' },
      h('h2', { id: 'cart-title', class: 'drawer__title' }, 'Tu carrito'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Cerrar carrito', dataset: { drawerClose: '' } }, icon('close')),
    ),
    body,
    foot,
  );

  document.body.append(panel);
  drawer = createDrawer(panel);

  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-cart-toggle]');
    if (toggle) drawer.open(toggle);
  });

  onCartChange(renderCart);
  renderCart();
}

export function openCart(trigger) {
  drawer?.open(trigger);
}
