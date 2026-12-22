/** Piezas de interfaz compartidas por las vistas del panel. */
import { h, qs } from '../utils/dom.js';

let fieldCounter = 0;

/**
 * Campo de formulario con etiqueta asociada.
 * type: 'text' | 'number' | 'textarea' | 'select' | 'checkbox' | ...
 */
export function field({ label, name, type = 'text', value = '', required = false, hint, options = [], attrs = {} }) {
  const id = `f-${name}-${++fieldCounter}`;
  const hintId = hint ? `${id}-hint` : null;

  if (type === 'checkbox') {
    const input = h('input', { type: 'checkbox', id, name, checked: Boolean(value), ...attrs });
    return { element: h('label', { class: 'checkbox', for: id }, input, label), input };
  }

  let input;
  if (type === 'textarea') {
    input = h('textarea', { class: 'textarea', id, name, required, 'aria-describedby': hintId, ...attrs });
    input.value = value ?? '';
  } else if (type === 'select') {
    input = h(
      'select',
      { class: 'select', id, name, required, 'aria-describedby': hintId, ...attrs },
      options.map((opt) => h('option', { value: opt.value, selected: String(opt.value) === String(value ?? '') }, opt.label)),
    );
  } else {
    input = h('input', { class: 'input', id, name, type, required, 'aria-describedby': hintId, ...attrs });
    input.value = value ?? '';
  }

  const element = h(
    'div',
    { class: 'field' },
    h('label', { for: id }, label, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    input,
    hint ? h('p', { class: 'hint', id: hintId }, hint) : null,
  );
  return { element, input };
}

/** Diálogo de confirmación accesible. Devuelve una promesa con true/false. */
export function confirmAction(message, { confirmLabel = 'Confirmar', danger = false } = {}) {
  const dialog = qs('#confirm-dialog');
  qs('#confirm-message', dialog).textContent = message;
  const confirmBtn = qs('#confirm-ok', dialog);
  confirmBtn.textContent = confirmLabel;
  confirmBtn.className = `btn ${danger ? 'btn--danger' : ''}`;

  return new Promise((resolve) => {
    const onClose = () => {
      dialog.removeEventListener('close', onClose);
      resolve(dialog.returnValue === 'ok');
    };
    dialog.returnValue = '';
    dialog.addEventListener('close', onClose);
    dialog.showModal();
    qs('#confirm-cancel', dialog).focus();
  });
}

/** Ejecuta una acción mostrando estado de carga en el botón. */
export async function withBusy(button, busyLabel, action) {
  const original = [...button.childNodes];
  button.disabled = true;
  button.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), busyLabel);
  try {
    return await action();
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.replaceChildren(...original);
    }
  }
}

export const ORDER_STATUSES = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'enviado', label: 'Enviado' },
  { value: 'entregado', label: 'Entregado' },
  { value: 'cancelado', label: 'Cancelado' },
];

export function statusBadge(status) {
  const label = ORDER_STATUSES.find((s) => s.value === status)?.label ?? status;
  return h('span', { class: `status status--${status}` }, label);
}

export function viewHeader(title, ...actions) {
  return h('div', { class: 'admin-view__head' }, h('h1', { tabindex: '-1', dataset: { viewTitle: '' } }, title), h('div', { class: 'admin-view__actions' }, actions));
}
