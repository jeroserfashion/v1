/** Vista de pedidos: listado, filtros, detalle y cambio de estado. */
import { h, render, debounce } from '../utils/dom.js';
import { formatPrice, formatDate } from '../utils/format.js';
import { supabase, run, runWithCount } from '../lib/supabase.js';
import { toast } from '../components/toast.js';
import { errorState, emptyState, loadingText } from '../components/states.js';
import { ORDER_STATUSES, statusBadge, confirmAction, viewHeader } from './ui.js';

const PAGE = 20;

export function renderOrdersView(container) {
  let offset = 0;
  let filters = { status: '', search: '' };

  const statusFilter = h(
    'select',
    { class: 'select', id: 'order-status-filter' },
    h('option', { value: '' }, 'Todos los estados'),
    ORDER_STATUSES.map((s) => h('option', { value: s.value }, s.label)),
  );
  const searchInput = h('input', {
    class: 'input',
    id: 'order-search',
    type: 'search',
    placeholder: 'N.º de pedido, nombre o teléfono',
    maxlength: 60,
  });
  const list = h('div', { class: 'admin-list', 'aria-live': 'polite' });
  const moreButton = h('button', { type: 'button', class: 'btn btn--outline', hidden: true }, 'Cargar más');

  render(
    container,
    viewHeader('Pedidos'),
    h(
      'div',
      { class: 'admin-toolbar' },
      h('div', { class: 'field' }, h('label', { for: 'order-status-filter' }, 'Estado'), statusFilter),
      h('div', { class: 'field admin-toolbar__grow' }, h('label', { for: 'order-search' }, 'Buscar'), searchInput),
    ),
    list,
    h('div', { class: 'admin-more' }, moreButton),
  );

  async function load({ append = false } = {}) {
    if (!append) {
      offset = 0;
      render(list, loadingText('Cargando pedidos…'), h('div', { class: 'skeleton admin-skeleton' }));
    }
    moreButton.disabled = true;

    let query = supabase
      .from('orders')
      .select('id, order_number, customer_name, customer_phone, address, notes, status, subtotal, total, created_at, order_items ( id, product_name, size, color, unit_price, quantity, line_total )', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE - 1);

    if (filters.status) query = query.eq('status', filters.status);
    if (filters.search) {
      // Quitamos caracteres con significado especial en el filtro "or" de PostgREST.
      const term = filters.search.replace(/[,()*%\\]/g, ' ').trim();
      if (term) query = query.or(`order_number.ilike.*${term}*,customer_name.ilike.*${term}*,customer_phone.ilike.*${term}*`);
    }

    try {
      const { data, count } = await runWithCount(query, 'No pudimos cargar los pedidos.');
      const orders = data ?? [];
      if (!append) list.replaceChildren();
      if (!append && !orders.length) {
        render(list, emptyState({ title: 'No hay pedidos', text: filters.status || filters.search ? 'Prueba con otro filtro.' : 'Los pedidos de la tienda aparecerán aquí.', iconName: 'box' }));
      }
      list.append(...orders.map(orderCard));
      offset += orders.length;
      moreButton.hidden = offset >= (count ?? 0);
    } catch (error) {
      render(list, errorState(error.message, () => load()));
    } finally {
      moreButton.disabled = false;
    }
  }

  statusFilter.addEventListener('change', () => {
    filters.status = statusFilter.value;
    load();
  });
  searchInput.addEventListener(
    'input',
    debounce(() => {
      filters.search = searchInput.value.trim();
      load();
    }, 400),
  );
  moreButton.addEventListener('click', () => load({ append: true }));

  load();
}

function orderCard(order) {
  const phoneDigits = order.customer_phone.replace(/\D/g, '');
  const select = h(
    'select',
    { class: 'select select--compact', id: `status-${order.id}`, disabled: order.status === 'cancelado' },
    ORDER_STATUSES.map((s) => h('option', { value: s.value, selected: s.value === order.status }, s.label)),
  );
  const badgeSlot = h('span', {}, statusBadge(order.status));

  select.addEventListener('change', async () => {
    const next = select.value;
    if (next === 'cancelado') {
      const ok = await confirmAction(`¿Cancelar el pedido ${order.order_number}? Se devolverá el stock y ya no podrá reactivarse.`, {
        confirmLabel: 'Cancelar pedido',
        danger: true,
      });
      if (!ok) {
        select.value = order.status;
        return;
      }
    }
    select.disabled = true;
    try {
      await run(supabase.from('orders').update({ status: next }).eq('id', order.id), 'No pudimos cambiar el estado.');
      order.status = next;
      render(badgeSlot, statusBadge(next));
      toast(`Pedido ${order.order_number}: ${next}.`, { type: 'success' });
    } catch (error) {
      select.value = order.status;
      toast(error.message, { type: 'error' });
    } finally {
      select.disabled = order.status === 'cancelado';
    }
  });

  return h(
    'article',
    { class: 'order-card' },
    h(
      'div',
      { class: 'order-card__head' },
      h('div', {}, h('h2', { class: 'order-card__number' }, order.order_number), h('p', { class: 'muted' }, formatDate(order.created_at))),
      badgeSlot,
    ),
    h(
      'div',
      { class: 'order-card__grid' },
      h(
        'div',
        {},
        h('p', {}, h('strong', {}, order.customer_name)),
        h(
          'p',
          {},
          order.customer_phone,
          ' · ',
          h('a', { href: `https://wa.me/${phoneDigits}`, target: '_blank', rel: 'noopener noreferrer' }, 'Escribir por WhatsApp'),
        ),
      ),
      h('div', { class: 'order-card__total' }, h('p', { class: 'muted' }, 'Total'), h('p', {}, h('strong', {}, formatPrice(order.total)))),
      h('div', { class: 'field' }, h('label', { for: `status-${order.id}` }, 'Estado'), select),
    ),
    h(
      'details',
      { class: 'accordion' },
      h('summary', {}, `Ver detalle (${order.order_items.length} producto${order.order_items.length === 1 ? '' : 's'})`),
      h(
        'div',
        { class: 'accordion__content' },
        h(
          'div',
          { class: 'table-wrap' },
          h(
            'table',
            { class: 'data-table' },
            h('thead', {}, h('tr', {}, ['Producto', 'Talla', 'Color', 'Cant.', 'Precio', 'Subtotal'].map((t) => h('th', { scope: 'col' }, t)))),
            h(
              'tbody',
              {},
              order.order_items.map((item) =>
                h(
                  'tr',
                  {},
                  h('td', {}, item.product_name),
                  h('td', {}, item.size),
                  h('td', {}, item.color),
                  h('td', {}, String(item.quantity)),
                  h('td', {}, formatPrice(item.unit_price)),
                  h('td', {}, formatPrice(item.line_total)),
                ),
              ),
            ),
          ),
        ),
        h('p', {}, h('strong', {}, 'Dirección: '), order.address),
        order.notes ? h('p', {}, h('strong', {}, 'Notas: '), order.notes) : null,
      ),
    ),
  );
}
