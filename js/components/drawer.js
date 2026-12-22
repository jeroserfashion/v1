/**
 * Panel lateral accesible (menú, carrito, filtros).
 * - Atrapa el foco mientras está abierto y lo devuelve al cerrar.
 * - Se cierra con Escape, con el overlay o con botones [data-drawer-close].
 * - staticMedia: media query en la que el panel deja de ser modal
 *   (por ejemplo, los filtros en escritorio).
 */
import { qs } from '../utils/dom.js';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let overlay;
let openDrawer = null;

function getOverlay() {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.addEventListener('click', () => openDrawer?.close());
    document.body.append(overlay);
  }
  return overlay;
}

export function createDrawer(panel, { staticMedia } = {}) {
  const media = staticMedia ? window.matchMedia(staticMedia) : null;
  let trigger = null;

  const isStatic = () => Boolean(media?.matches);
  const isOpen = () => panel.classList.contains('is-open');

  function syncInert() {
    panel.inert = !isStatic() && !isOpen();
  }

  function setTriggersExpanded(value) {
    document
      .querySelectorAll(`[aria-controls="${panel.id}"]`)
      .forEach((btn) => btn.setAttribute('aria-expanded', String(value)));
  }

  function open(fromElement = document.activeElement) {
    if (isStatic() || isOpen()) return;
    openDrawer?.close({ restoreFocus: false });
    trigger = fromElement;
    panel.classList.add('is-open');
    panel.inert = false;
    getOverlay().classList.add('is-visible');
    document.body.classList.add('no-scroll');
    setTriggersExpanded(true);
    openDrawer = api;
    const first = qs('[autofocus]', panel) ?? panel.querySelector(FOCUSABLE);
    requestAnimationFrame(() => first?.focus());
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    panel.classList.remove('is-open');
    getOverlay().classList.remove('is-visible');
    document.body.classList.remove('no-scroll');
    setTriggersExpanded(false);
    if (openDrawer === api) openDrawer = null;
    syncInert();
    if (restoreFocus && trigger?.isConnected) trigger.focus();
  }

  function onKeydown(event) {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  panel.addEventListener('keydown', onKeydown);
  panel.addEventListener('click', (event) => {
    if (event.target.closest('[data-drawer-close]')) close();
  });
  media?.addEventListener('change', () => {
    if (isStatic() && isOpen()) close({ restoreFocus: false });
    syncInert();
  });
  syncInert();

  const api = { open, close, isOpen, toggle: (from) => (isOpen() ? close() : open(from)) };
  return api;
}
