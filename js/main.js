/**
 * Script común a todas las páginas públicas:
 * encabezado, menú móvil, carrito lateral y pie de página.
 * No carga Supabase, así las páginas informativas siguen siendo ligeras.
 */
import { initLayout } from './components/layout.js';
import { initCartDrawer } from './components/cart-drawer.js';
import { toast } from './components/toast.js';

initLayout();
initCartDrawer();

// Si un script de la página (o la librería del CDN) no se puede descargar,
// avisamos al usuario en lugar de dejar la página cargando para siempre.
window.addEventListener(
  'error',
  (event) => {
    if (!(event.target instanceof HTMLScriptElement)) return;
    document.querySelectorAll('[aria-busy="true"]').forEach((el) => el.setAttribute('aria-busy', 'false'));
    toast('No se pudo cargar parte de la página. Revisa tu conexión y vuelve a cargarla.', { type: 'error', duration: 10000 });
  },
  true,
);

window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  toast('Ocurrió un error inesperado. Inténtalo de nuevo.', { type: 'error' });
});
