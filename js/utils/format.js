import { STORE } from '../config.js';

const priceFormatter = new Intl.NumberFormat(STORE.locale, {
  style: 'currency',
  currency: STORE.currency,
});

const dateFormatter = new Intl.DateTimeFormat(STORE.locale, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatPrice = (value) => priceFormatter.format(Number(value) || 0);

export const formatDate = (value) => dateFormatter.format(new Date(value));

/** Porcentaje de descuento entre el precio anterior y el actual. */
export function discountPercent(price, compareAtPrice) {
  const before = Number(compareAtPrice);
  const now = Number(price);
  if (!before || before <= now) return 0;
  return Math.round((1 - now / before) * 100);
}

/** Convierte un texto a slug: "Vestido Midi Lino" → "vestido-midi-lino". */
export function slugify(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Orden lógico de tallas de ropa; las demás van después, alfabéticamente. */
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'ÚNICA', 'UNICA'];

export function compareSizes(a, b) {
  const ia = SIZE_ORDER.indexOf(String(a).toUpperCase());
  const ib = SIZE_ORDER.indexOf(String(b).toUpperCase());
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b), 'es');
}
