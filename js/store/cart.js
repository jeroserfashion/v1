/**
 * Carrito persistente en localStorage.
 * Los precios guardados aquí son solo informativos: el total real
 * lo calcula la base de datos al crear el pedido.
 */

const STORAGE_KEY = 'jf-cart-v1';
export const MAX_PER_ITEM = 10;
const EVENT = 'cart:change';

let items = load();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(isValidItem) : [];
  } catch {
    return [];
  }
}

function isValidItem(item) {
  return (
    item &&
    Number.isInteger(item.variantId) &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0 &&
    typeof item.name === 'string'
  );
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('No se pudo guardar el carrito', error);
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { items: getItems() } }));
}

/** Cantidad máxima permitida para un artículo (stock y límite por pedido). */
export function maxQuantity(item) {
  const stock = Number.isInteger(item.stock) ? item.stock : MAX_PER_ITEM;
  return Math.max(0, Math.min(MAX_PER_ITEM, stock));
}

export const getItems = () => items.map((item) => ({ ...item }));
export const getCount = () => items.reduce((sum, item) => sum + item.quantity, 0);
export const getSubtotal = () => items.reduce((sum, item) => sum + item.price * item.quantity, 0);

/** Agrega un artículo. Devuelve cuántas unidades se agregaron realmente. */
export function addItem(product, quantity = 1) {
  const existing = items.find((item) => item.variantId === product.variantId);
  const limit = maxQuantity(product);
  const current = existing?.quantity ?? 0;
  const next = Math.min(limit, current + quantity);
  const added = next - current;
  if (added <= 0) return 0;

  if (existing) Object.assign(existing, product, { quantity: next });
  else items.push({ ...product, quantity: next });
  save();
  return added;
}

export function setQuantity(variantId, quantity) {
  const item = items.find((entry) => entry.variantId === variantId);
  if (!item) return;
  const value = Math.max(0, Math.min(maxQuantity(item), Math.trunc(quantity)));
  if (value === 0) removeItem(variantId);
  else {
    item.quantity = value;
    save();
  }
}

export function removeItem(variantId) {
  items = items.filter((item) => item.variantId !== variantId);
  save();
}

export function clearCart() {
  items = [];
  save();
}

/** Sustituye todo el contenido (tras sincronizar con la base de datos). */
export function replaceItems(nextItems) {
  items = nextItems.filter(isValidItem);
  save();
}

/** Ejecuta fn cada vez que cambia el carrito (también desde otras pestañas). */
export function onCartChange(fn) {
  window.addEventListener(EVENT, fn);
}

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  items = load();
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { items: getItems() } }));
});
