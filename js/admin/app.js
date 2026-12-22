/**
 * Panel de administración: inicio de sesión (sin registro público),
 * verificación de permisos y navegación entre vistas (#pedidos, #productos, #categorias).
 * La seguridad real está en la base de datos (RLS): esta interfaz solo la refleja.
 */
import { qs, qsa, render } from '../utils/dom.js';
import { supabase, run } from '../lib/supabase.js';
import { isSupabaseConfigured } from '../config.js';
import { toast } from '../components/toast.js';
import { errorState } from '../components/states.js';
import { renderOrdersView } from './orders.js';
import { renderProductsView } from './products.js';
import { renderProductEditor } from './product-editor.js';
import { renderCategoriesView } from './categories.js';

const screens = {
  loading: qs('#screen-loading'),
  config: qs('#screen-config'),
  login: qs('#screen-login'),
  denied: qs('#screen-denied'),
  app: qs('#screen-app'),
};
const viewContainer = qs('#admin-view');
const nav = qs('#admin-nav');
const userBox = qs('#admin-user');
const loginForm = qs('#login-form');
const loginError = qs('#login-error');

let currentUserId = null;

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  nav.hidden = name !== 'app';
  userBox.hidden = !['app', 'denied'].includes(name);
}

/* ---------- Navegación ---------- */

function route({ focus = false } = {}) {
  const [section = 'pedidos', id] = window.location.hash.replace(/^#/, '').split('/');
  qsa('a', nav).forEach((link) => link.setAttribute('aria-current', link.hash === `#${section}` ? 'page' : 'false'));

  if (section === 'productos' && id) renderProductEditor(viewContainer, id);
  else if (section === 'productos') renderProductsView(viewContainer);
  else if (section === 'categorias') renderCategoriesView(viewContainer);
  else renderOrdersView(viewContainer);

  document.title = `${section.charAt(0).toUpperCase()}${section.slice(1)} | Panel Jeroser Fashion`;
  if (focus) requestAnimationFrame(() => qs('[data-view-title]', viewContainer)?.focus());
}

/* ---------- Sesión ---------- */

async function handleSession(session) {
  if (!session) {
    currentUserId = null;
    show('login');
    return;
  }
  if (session.user.id === currentUserId) return;
  currentUserId = session.user.id;
  qs('#admin-email').textContent = session.user.email ?? '';

  show('loading');
  try {
    const isAdmin = await run(supabase.rpc('is_admin'), 'No pudimos verificar tus permisos.');
    if (!isAdmin) {
      show('denied');
      return;
    }
    show('app');
    route();
  } catch (error) {
    show('app');
    nav.hidden = true;
    render(viewContainer, errorState(error.message, () => {
      currentUserId = null;
      handleSession(session);
    }));
  }
}

async function onLogin(event) {
  event.preventDefault();
  loginError.hidden = true;
  const email = loginForm.elements.email.value.trim();
  const password = loginForm.elements.password.value;
  if (!email || !password) {
    loginError.textContent = 'Escribe tu correo y tu contraseña.';
    loginError.hidden = false;
    return;
  }

  const button = qs('button[type="submit"]', loginForm);
  button.disabled = true;
  button.textContent = 'Entrando…';
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      console.error(error);
      loginError.textContent =
        error.status === 400 || error.code === 'invalid_credentials'
          ? 'Correo o contraseña incorrectos.'
          : 'No pudimos iniciar sesión. Inténtalo de nuevo en unos minutos.';
      loginError.hidden = false;
      loginError.focus();
    } else {
      loginForm.reset();
    }
  } catch (error) {
    console.error(error);
    loginError.textContent = 'No pudimos conectar con el servidor. Revisa tu conexión.';
    loginError.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = 'Entrar';
  }
}

async function onLogout() {
  const { error } = await supabase.auth.signOut();
  if (error) toast('No pudimos cerrar la sesión. Inténtalo de nuevo.', { type: 'error' });
}

/* ---------- Inicio ---------- */

function init() {
  if (!isSupabaseConfigured()) {
    show('config');
    return;
  }

  loginForm.addEventListener('submit', onLogin);
  qsa('[data-logout]').forEach((btn) => btn.addEventListener('click', onLogout));
  window.addEventListener('hashchange', () => {
    if (!screens.app.hidden) route({ focus: true });
  });

  // Confirmaciones: el botón "Confirmar" cierra el diálogo con returnValue = 'ok'.
  const dialog = qs('#confirm-dialog');
  qs('#confirm-ok', dialog).addEventListener('click', () => dialog.close('ok'));
  qs('#confirm-cancel', dialog).addEventListener('click', () => dialog.close('cancel'));

  // No llamar a Supabase dentro del callback directamente (recomendación de supabase-js).
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      currentUserId = null;
      viewContainer.replaceChildren();
      show('login');
      return;
    }
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') setTimeout(() => handleSession(session), 0);
  });
}

init();
