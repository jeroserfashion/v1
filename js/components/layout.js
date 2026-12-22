/**
 * Encabezado, menú móvil y pie de página compartidos.
 * Se definen una sola vez aquí y se insertan en cada página
 * (en <header data-site-header> y <footer data-site-footer>).
 */
import { h, qs } from '../utils/dom.js';
import { STORE } from '../config.js';
import { icon } from './icons.js';
import { createDrawer } from './drawer.js';

export const NAV_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/catalogo', label: 'Catálogo' },
  { href: '/catalogo?nuevo=1', label: 'Novedades' },
  { href: '/catalogo?oferta=1', label: 'Ofertas' },
  { href: '/nosotros', label: 'Nosotros' },
  { href: '/contacto', label: 'Contacto' },
];

const HELP_LINKS = [
  { href: '/envios', label: 'Envíos y devoluciones' },
  { href: '/contacto', label: 'Contacto' },
  { href: '/privacidad', label: 'Política de privacidad' },
  { href: '/nosotros', label: 'Nosotros' },
];

const SOCIAL_LABELS = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };

/** Ruta actual normalizada (sin .html ni barra final) + filtros relevantes. */
function currentKey() {
  const path = window.location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/(.)\/$/, '$1') || '/';
  const params = new URLSearchParams(window.location.search);
  if (path === '/catalogo' && params.get('oferta') === '1') return '/catalogo?oferta=1';
  if (path === '/catalogo' && params.get('nuevo') === '1') return '/catalogo?nuevo=1';
  return path;
}

function navList(links) {
  const active = currentKey();
  return h(
    'ul',
    { role: 'list' },
    links.map(({ href, label }) =>
      h('li', {}, h('a', { href, 'aria-current': href === active ? 'page' : null }, label)),
    ),
  );
}

export const logo = () =>
  h(
    'a',
    { class: 'logo', href: '/', 'aria-label': `${STORE.name}, ir al inicio` },
    h('span', { class: 'logo__main' }, 'Jeroser'),
    h('span', { class: 'logo__sub' }, 'Fashion'),
  );

export function socialLinks() {
  return Object.entries(STORE.socials)
    .filter(([, url]) => url)
    .map(([key, url]) => ({ label: SOCIAL_LABELS[key] ?? key, url }));
}

function renderHeader(container) {
  const menuButton = h(
    'button',
    {
      type: 'button',
      class: 'icon-btn site-header__menu',
      'aria-label': 'Abrir menú',
      'aria-expanded': 'false',
      'aria-controls': 'mobile-nav',
    },
    icon('menu'),
  );

  const cartButton = h(
    'button',
    {
      type: 'button',
      class: 'icon-btn cart-toggle',
      'aria-label': 'Abrir carrito',
      'aria-expanded': 'false',
      'aria-controls': 'cart-drawer',
      dataset: { cartToggle: '' },
    },
    icon('bag'),
    h('span', { class: 'cart-count', 'aria-hidden': 'true', hidden: true, dataset: { cartCount: '' } }, '0'),
  );

  container.replaceChildren(
    h(
      'div',
      { class: 'container site-header__inner' },
      menuButton,
      logo(),
      h('nav', { class: 'site-nav', 'aria-label': 'Principal' }, navList(NAV_LINKS)),
      h(
        'div',
        { class: 'site-header__actions' },
        h('a', { class: 'icon-btn', href: '/catalogo#buscar', 'aria-label': 'Buscar productos' }, icon('search')),
        cartButton,
      ),
    ),
  );

  const onScroll = () => container.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  return menuButton;
}

function renderMobileNav(menuButton) {
  const panel = h(
    'div',
    {
      id: 'mobile-nav',
      class: 'drawer drawer--left mobile-nav',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Menú',
    },
    h(
      'div',
      { class: 'drawer__head' },
      logo(),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Cerrar menú', dataset: { drawerClose: '' } }, icon('close')),
    ),
    h(
      'nav',
      { class: 'drawer__body', 'aria-label': 'Menú móvil' },
      navList(NAV_LINKS),
      h('div', { class: 'mobile-nav__secondary' }, navList(HELP_LINKS.filter((l) => l.href !== '/contacto' && l.href !== '/nosotros'))),
    ),
  );
  document.body.append(panel);
  const drawer = createDrawer(panel, { staticMedia: '(min-width: 1024px)' });
  menuButton.addEventListener('click', () => drawer.open(menuButton));
}

function renderFooter(container) {
  const socials = socialLinks();
  container.replaceChildren(
    h(
      'div',
      { class: 'container' },
      h(
        'div',
        { class: 'footer-grid' },
        h(
          'div',
          { class: 'footer-brand' },
          logo(),
          h('p', {}, 'Moda con estilo propio. Haz tu pedido en línea y confírmalo por WhatsApp.'),
        ),
        h(
          'nav',
          { class: 'footer-col', 'aria-labelledby': 'footer-shop' },
          h('h2', { id: 'footer-shop' }, 'Tienda'),
          navList(NAV_LINKS.slice(1, 4)),
        ),
        h(
          'nav',
          { class: 'footer-col', 'aria-labelledby': 'footer-help' },
          h('h2', { id: 'footer-help' }, 'Ayuda'),
          navList(HELP_LINKS),
        ),
        socials.length
          ? h(
              'div',
              { class: 'footer-col' },
              h('h2', {}, 'Síguenos'),
              h(
                'ul',
                { role: 'list' },
                socials.map(({ label, url }) =>
                  h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label)),
                ),
              ),
            )
          : null,
      ),
      h(
        'div',
        { class: 'footer-bottom' },
        h('p', {}, `© ${new Date().getFullYear()} ${STORE.name}. Todos los derechos reservados.`),
      ),
    ),
  );
}

export function initLayout() {
  const header = qs('[data-site-header]');
  const footer = qs('[data-site-footer]');
  if (header) {
    const menuButton = renderHeader(header);
    renderMobileNav(menuButton);
  }
  if (footer) renderFooter(footer);
}
