/**
 * Pedido: verifica el carrito contra la base de datos, valida el formulario,
 * registra el pedido con la función create_order y abre WhatsApp con el resumen.
 */
import { h, qs, render } from '../utils/dom.js';
import { formatPrice } from '../utils/format.js';
import { STORE } from '../config.js';
import { fetchVariantsForCart } from '../api/catalog.js';
import { createOrder } from '../api/orders.js';
import { getItems, getSubtotal, replaceItems, clearCart, onCartChange, maxQuantity } from '../store/cart.js';
import { emptyState, errorState } from '../components/states.js';
import { PLACEHOLDER_IMAGE } from '../components/product-card.js';
import { openCart } from '../components/cart-drawer.js';
import { icon } from '../components/icons.js';

const root = qs('#checkout-root');
const form = qs('#checkout-form');
const summaryList = qs('#summary-list');
const summarySubtotal = qs('#summary-subtotal');
const summaryTotal = qs('#summary-total');
const cartNotice = qs('#cart-notice');
const errorSummary = qs('#error-summary');
const submitButton = qs('#submit-order');
const editCartButton = qs('#edit-cart');

/* Reglas de validación (las mismas se aplican en la base de datos). */
const RULES = {
  name: {
    label: 'Nombre completo',
    validate: (v) => (v.length < 2 ? 'Escribe tu nombre completo.' : v.length > 100 ? 'El nombre es demasiado largo (máx. 100).' : ''),
  },
  phone: {
    label: 'Teléfono',
    validate: (v) => {
      const digits = v.replace(/\D/g, '');
      if (!/^\+?[0-9\s()-]+$/.test(v) || digits.length < 7 || digits.length > 15) {
        return 'Escribe un teléfono válido, solo números (puedes incluir el código de país).';
      }
      return '';
    },
  },
  address: {
    label: 'Dirección de entrega',
    validate: (v) => (v.length < 10 ? 'Escribe la dirección completa (calle, número, ciudad).' : v.length > 300 ? 'La dirección es demasiado larga (máx. 300).' : ''),
  },
  notes: {
    label: 'Notas',
    validate: (v) => (v.length > 500 ? 'Las notas son demasiado largas (máx. 500).' : ''),
  },
};

let syncing = false;

/* ---------- Resumen ---------- */

function renderSummary() {
  const items = getItems();
  if (!items.length && !syncing) {
    render(
      root,
      emptyState({
        title: 'Tu carrito está vacío',
        text: 'Agrega productos para poder hacer tu pedido.',
        iconName: 'bag',
        action: { label: 'Ir al catálogo', href: '/catalogo' },
      }),
    );
    return;
  }
  render(
    summaryList,
    items.map((item) =>
      h(
        'li',
        { class: 'summary-item' },
        h('img', { src: item.image || PLACEHOLDER_IMAGE, alt: '', width: 56, height: 75, loading: 'lazy' }),
        h(
          'div',
          {},
          h('p', {}, item.name),
          h('p', { class: 'summary-item__meta' }, `Talla ${item.size} · ${item.color} · Cantidad: ${item.quantity}`),
        ),
        h('p', {}, formatPrice(item.price * item.quantity)),
      ),
    ),
  );
  const subtotal = formatPrice(getSubtotal());
  summarySubtotal.textContent = subtotal;
  summaryTotal.textContent = subtotal;
}

/**
 * Compara el carrito con la base de datos: elimina lo que ya no está a la venta,
 * ajusta cantidades al stock actual y actualiza precios. Avisa de cada cambio.
 */
async function syncCartWithDatabase() {
  const items = getItems();
  if (!items.length) return true;
  syncing = true;
  submitButton.disabled = true;
  try {
    const rows = await fetchVariantsForCart(items.map((i) => i.variantId));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const changes = [];
    const next = [];

    for (const item of items) {
      const row = byId.get(item.variantId);
      if (!row || !row.is_active || !row.product?.is_active || row.stock <= 0) {
        changes.push(`${item.name} (talla ${item.size}, ${item.color}) ya no está disponible y se quitó del carrito.`);
        continue;
      }
      const updated = { ...item, name: row.product.name, price: Number(row.product.price), stock: row.stock };
      const allowed = maxQuantity(updated);
      if (item.quantity > allowed) {
        changes.push(`${item.name} (talla ${item.size}): solo hay ${allowed} disponible(s); ajustamos la cantidad.`);
        updated.quantity = allowed;
      }
      if (Number(item.price) !== updated.price) {
        changes.push(`El precio de ${updated.name} cambió a ${formatPrice(updated.price)}.`);
      }
      next.push(updated);
    }

    replaceItems(next);
    if (changes.length) {
      cartNotice.className = 'alert';
      render(
        cartNotice,
        h('p', {}, h('strong', {}, 'Actualizamos tu carrito:')),
        h('ul', {}, changes.map((text) => h('li', {}, text))),
      );
      cartNotice.hidden = false;
    }
    return true;
  } catch (error) {
    render(cartNotice, h('p', {}, error.message));
    cartNotice.className = 'alert alert--error';
    cartNotice.hidden = false;
    return false;
  } finally {
    syncing = false;
    submitButton.disabled = false;
    renderSummary();
  }
}

/* ---------- Validación del formulario ---------- */

function fieldValue(name) {
  return String(form.elements[name]?.value ?? '').trim();
}

function setFieldError(name, message) {
  const input = form.elements[name];
  const errorEl = qs(`#${name}-error`);
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  errorEl.textContent = message;
}

function validateForm() {
  const errors = [];
  for (const [name, rule] of Object.entries(RULES)) {
    const message = rule.validate(fieldValue(name));
    setFieldError(name, message);
    if (message) errors.push({ name, label: rule.label, message });
  }
  return errors;
}

function showErrorSummary(errors) {
  if (!errors.length) {
    errorSummary.hidden = true;
    return;
  }
  render(
    errorSummary,
    h('h2', { id: 'error-summary-title' }, 'Revisa los siguientes datos:'),
    h(
      'ul',
      {},
      errors.map(({ name, label, message }) =>
        h('li', {}, h('a', { href: `#${name}`, onclick: (event) => { event.preventDefault(); form.elements[name].focus(); } }, `${label}: ${message}`)),
      ),
    ),
  );
  errorSummary.hidden = false;
  errorSummary.focus();
}

/* ---------- Envío y WhatsApp ---------- */

function whatsappMessage(order, customer) {
  const lines = [
    `Hola, ${STORE.name}. Quiero confirmar mi pedido *${order.order_number}*:`,
    '',
    ...order.items.map(
      (item) => `• ${item.product_name} — Talla ${item.size}, ${item.color} × ${item.quantity} = ${formatPrice(item.line_total)}`,
    ),
    '',
    `*Total: ${formatPrice(order.total)}* (envío por confirmar)`,
    '',
    `Nombre: ${customer.name}`,
    `Teléfono: ${customer.phone}`,
    `Dirección: ${customer.address}`,
  ];
  if (customer.notes) lines.push(`Notas: ${customer.notes}`);
  return lines.join('\n');
}

function renderSuccess(order, customer) {
  const waUrl = STORE.whatsapp ? `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(whatsappMessage(order, customer))}` : null;

  render(
    root,
    h(
      'section',
      { class: 'order-success', 'aria-labelledby': 'success-title', tabindex: '-1' },
      icon('checkCircle'),
      h('h1', { id: 'success-title' }, '¡Pedido registrado!'),
      h('p', {}, 'Tu número de pedido es'),
      h('p', { class: 'order-success__number' }, order.order_number),
      h('p', {}, `Total: ${formatPrice(order.total)}. El costo de envío se confirma por WhatsApp.`),
      waUrl
        ? h('p', { class: 'muted' }, 'Para completarlo, envíanos el resumen por WhatsApp. Si no se abrió automáticamente, usa el botón.')
        : h('p', { class: 'alert' }, 'Guarda tu número de pedido. La tienda se pondrá en contacto contigo para confirmarlo.'),
      h(
        'div',
        { class: 'order-success__actions' },
        waUrl
          ? h('a', { class: 'btn btn--accent', href: waUrl, target: '_blank', rel: 'noopener noreferrer' }, icon('chat', 18), 'Enviar pedido por WhatsApp')
          : null,
        h('a', { class: 'btn-link', href: '/catalogo' }, 'Seguir comprando'),
      ),
    ),
  );
  qs('.order-success', root).focus();
  window.scrollTo({ top: 0 });

  if (waUrl) {
    const popup = window.open(waUrl, '_blank');
    if (popup) popup.opener = null;
  }
}

async function onSubmit(event) {
  event.preventDefault();

  // Campo trampa: los humanos no lo ven; si viene lleno, es un bot.
  if (fieldValue('website')) return;

  const errors = validateForm();
  showErrorSummary(errors);
  if (errors.length) return;

  const items = getItems();
  if (!items.length) return renderSummary();

  const customer = {
    name: fieldValue('name'),
    phone: fieldValue('phone'),
    address: fieldValue('address'),
    notes: fieldValue('notes'),
  };

  submitButton.disabled = true;
  submitButton.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Registrando pedido…');
  qs('#submit-error').hidden = true;

  try {
    const order = await createOrder(customer, items);
    clearCart();
    renderSuccess(order, customer);
  } catch (error) {
    const box = qs('#submit-error');
    render(box, h('p', {}, error.message));
    box.hidden = false;
    box.focus();
    // Si el problema fue de stock o precio, refrescamos el carrito para mostrarlo.
    await syncCartWithDatabase();
  } finally {
    if (submitButton.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = 'Confirmar pedido';
    }
  }
}

function init() {
  for (const name of Object.keys(RULES)) {
    form.elements[name].addEventListener('blur', () => {
      if (form.elements[name].getAttribute('aria-invalid') === 'true' || fieldValue(name)) {
        setFieldError(name, RULES[name].validate(fieldValue(name)));
      }
    });
  }
  form.addEventListener('submit', onSubmit);
  editCartButton.addEventListener('click', () => openCart(editCartButton));
  onCartChange(() => {
    if (form.isConnected) renderSummary();
  });

  if (!getItems().length) return renderSummary();
  renderSummary();
  syncCartWithDatabase().then((ok) => {
    if (!ok && !getItems().length) render(root, errorState('No pudimos verificar tu carrito.', () => window.location.reload()));
  });
}

init();
