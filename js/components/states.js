/** Bloques reutilizables para los estados de carga, error y vacío. */
import { h } from '../utils/dom.js';
import { icon } from './icons.js';

export function skeletonCards(count = 8) {
  return Array.from({ length: count }, () =>
    h(
      'div',
      { class: 'skeleton-card', 'aria-hidden': 'true' },
      h('div', { class: 'skeleton skeleton-card__media' }),
      h('div', { class: 'skeleton skeleton-line' }),
      h('div', { class: 'skeleton skeleton-line skeleton-line--short' }),
    ),
  );
}

export function loadingText(text = 'Cargando…') {
  return h('p', { class: 'visually-hidden', role: 'status' }, text);
}

/** Estado de error con botón opcional para reintentar. */
export function errorState(message, onRetry) {
  return h(
    'div',
    { class: 'state state--error', role: 'alert' },
    icon('alert'),
    h('h2', { class: 'state__title' }, 'Algo salió mal'),
    h('p', {}, message),
    onRetry
      ? h('button', { type: 'button', class: 'btn btn--outline', onclick: onRetry }, icon('refresh', 18), 'Reintentar')
      : null,
  );
}

/** Estado vacío / sin resultados. action = { label, href } o { label, onClick } */
export function emptyState({ title, text, action, iconName = 'search' }) {
  let actionEl = null;
  if (action?.href) actionEl = h('a', { class: 'btn btn--outline', href: action.href }, action.label);
  else if (action?.onClick) {
    actionEl = h('button', { type: 'button', class: 'btn btn--outline', onclick: action.onClick }, action.label);
  }
  return h(
    'div',
    { class: 'state' },
    icon(iconName),
    h('h2', { class: 'state__title' }, title),
    text ? h('p', {}, text) : null,
    actionEl,
  );
}
