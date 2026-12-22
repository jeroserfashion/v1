/** Selector de cantidad accesible (− valor +). */
import { h } from '../utils/dom.js';
import { icon } from './icons.js';

export function quantityStepper({ value = 1, min = 1, max = 10, label = 'Cantidad', small = false, onChange }) {
  let current = value;
  const output = h('span', { class: 'qty__value', 'aria-live': 'polite' }, String(current));
  const minus = h('button', { type: 'button', class: 'qty__btn', 'aria-label': `Disminuir ${label.toLowerCase()}` }, icon('minus'));
  const plus = h('button', { type: 'button', class: 'qty__btn', 'aria-label': `Aumentar ${label.toLowerCase()}` }, icon('plus'));

  function update(next, notify = true) {
    current = Math.max(min, Math.min(max, next));
    output.textContent = String(current);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
    if (notify) onChange?.(current);
  }

  minus.addEventListener('click', () => update(current - 1));
  plus.addEventListener('click', () => update(current + 1));
  update(current, false);

  const element = h('div', { class: `qty${small ? ' qty--small' : ''}`, role: 'group', 'aria-label': label }, minus, output, plus);

  return {
    element,
    get value() {
      return current;
    },
    setMax(nextMax) {
      max = Math.max(min, nextMax);
      update(current, false);
    },
    reset() {
      update(min, false);
    },
  };
}
