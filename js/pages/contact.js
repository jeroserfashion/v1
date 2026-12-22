/** Contacto: muestra solo los datos reales definidos en config.js (no se inventan). */
import { h, qs, render } from '../utils/dom.js';
import { STORE } from '../config.js';
import { socialLinks } from '../components/layout.js';

const container = qs('#contact-details');
const items = [];

if (STORE.whatsapp) {
  items.push(
    h(
      'li',
      {},
      h('span', { class: 'eyebrow' }, 'WhatsApp'),
      h('br'),
      h('a', { href: `https://wa.me/${STORE.whatsapp}`, target: '_blank', rel: 'noopener noreferrer' }, `+${STORE.whatsapp}`),
    ),
  );
}
if (STORE.email) {
  items.push(h('li', {}, h('span', { class: 'eyebrow' }, 'Correo'), h('br'), h('a', { href: `mailto:${STORE.email}` }, STORE.email)));
}
for (const { label, url } of socialLinks()) {
  items.push(h('li', {}, h('span', { class: 'eyebrow' }, label), h('br'), h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url.replace(/^https?:\/\/(www\.)?/, ''))));
}

if (items.length) {
  render(container, h('ul', { class: 'contact-list', role: 'list' }, items));
} else {
  render(
    container,
    h(
      'div',
      { class: 'notice' },
      h('p', {}, 'Los datos de contacto todavía no están configurados.'),
      h('p', { class: 'muted' }, 'Administrador: agrega el WhatsApp, el correo y las redes sociales en js/config.js.'),
    ),
  );
}
