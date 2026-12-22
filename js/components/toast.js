/** Avisos breves anunciados a lectores de pantalla (aria-live). */
import { h } from '../utils/dom.js';

let region;

function getRegion() {
  if (!region) {
    region = h('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
    document.body.append(region);
  }
  return region;
}

/**
 * toast('Producto agregado', { type: 'success', action: { label, href } })
 * type: 'info' | 'success' | 'error'
 */
export function toast(message, { type = 'info', action, duration = 4500 } = {}) {
  const item = h(
    'div',
    { class: `toast toast--${type}` },
    h('span', {}, message),
    action ? h('a', { href: action.href }, action.label) : null,
  );
  getRegion().append(item);
  setTimeout(() => item.remove(), type === 'error' ? duration + 2500 : duration);
}
