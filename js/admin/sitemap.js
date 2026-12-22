/**
 * Genera sitemap.xml con las páginas fijas, las categorías y los productos visibles.
 * El sitio es estático: descarga el archivo, reemplaza /sitemap.xml del proyecto y vuelve a publicar.
 */
import { supabase, run } from '../lib/supabase.js';
import { STORE } from '../config.js';

const STATIC_PAGES = ['/', '/catalogo', '/nosotros', '/contacto', '/envios', '/privacidad'];

const escapeXml = (value) =>
  String(value).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

export async function downloadSitemap() {
  const [products, categories] = await Promise.all([
    run(supabase.from('products').select('slug, updated_at').eq('is_active', true).order('created_at'), 'No pudimos leer los productos.'),
    run(supabase.from('categories').select('slug, updated_at').eq('is_active', true).order('sort_order'), 'No pudimos leer las categorías.'),
  ]);

  const url = (path, lastmod) =>
    `  <url>\n    <loc>${escapeXml(new URL(path, STORE.siteUrl).href)}</loc>${lastmod ? `\n    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}\n  </url>`;

  const entries = [
    ...STATIC_PAGES.map((path) => url(path)),
    ...categories.map((c) => url(`/catalogo?categoria=${encodeURIComponent(c.slug)}`, c.updated_at)),
    ...products.map((p) => url(`/producto?slug=${encodeURIComponent(p.slug)}`, p.updated_at)),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
  const blob = new Blob([xml], { type: 'application/xml' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'sitemap.xml';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return entries.length;
}
