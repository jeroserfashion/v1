/**
 * Utilidades para crear elementos del DOM de forma segura.
 * Nunca usamos innerHTML con datos: todo el texto entra como nodos de texto.
 */

const SAFE_URL = /^(https?:\/\/|\/(?!\/)|\.\/|#|mailto:|tel:)/i;

/** Devuelve la URL solo si usa un protocolo seguro; si no, devuelve el respaldo. */
export function safeUrl(url, fallback = '') {
  const value = String(url ?? '').trim();
  return SAFE_URL.test(value) ? value : fallback;
}

/**
 * Crea un elemento: h('a', { href: '/', class: 'btn' }, 'Texto', otroNodo)
 * - class      → className
 * - dataset    → objeto con data-*
 * - style      → objeto CSSOM (compatible con CSP)
 * - onEvento   → addEventListener
 * - true/false → atributo booleano
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  setAttributes(el, attrs);
  appendChildren(el, children);
  return el;
}

/** Igual que h() pero para elementos SVG. */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null) el.setAttribute(key, String(value));
  }
  appendChildren(el, children);
  return el;
}

function setAttributes(el, attrs) {
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'href' || key === 'src') {
      el.setAttribute(key, safeUrl(value, key === 'href' ? '#' : ''));
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
}

function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

/** Reemplaza el contenido de un contenedor. */
export function render(container, ...children) {
  container.replaceChildren();
  appendChildren(container, children);
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Lee parámetros de la URL actual. */
export function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

/** Retrasa la ejecución hasta que el usuario deja de escribir. */
export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/** Actualiza el <title>, la meta descripción, la URL canónica y Open Graph. */
export function setPageMeta({ title, description, url, image }) {
  if (title) {
    document.title = title;
    setMeta('property', 'og:title', title);
  }
  if (description) {
    setMeta('name', 'description', description);
    setMeta('property', 'og:description', description);
  }
  if (url) {
    setMeta('property', 'og:url', url);
    let link = qs('link[rel="canonical"]');
    if (!link) {
      link = h('link', { rel: 'canonical' });
      document.head.append(link);
    }
    link.setAttribute('href', url);
  }
  if (image) setMeta('property', 'og:image', image);
}

function setMeta(attr, key, content) {
  let meta = qs(`meta[${attr}="${key}"]`);
  if (!meta) {
    meta = h('meta', { [attr]: key });
    document.head.append(meta);
  }
  meta.setAttribute('content', content);
}

/** Inserta (o reemplaza) datos estructurados JSON-LD de forma segura. */
export function setJsonLd(id, data) {
  qs(`script[data-jsonld="${id}"]`)?.remove();
  const script = h('script', { type: 'application/ld+json', dataset: { jsonld: id } });
  script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  document.head.append(script);
}
