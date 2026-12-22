/** Editor de producto: datos generales, variantes (talla/color/stock) e imágenes. */
import { h, render } from '../utils/dom.js';
import { slugify } from '../utils/format.js';
import { supabase, run } from '../lib/supabase.js';
import { toast } from '../components/toast.js';
import { icon } from '../components/icons.js';
import { errorState, loadingText } from '../components/states.js';
import { field, confirmAction, withBusy, viewHeader } from './ui.js';
import { renderImagesSection } from './product-images.js';

export async function renderProductEditor(container, productId) {
  const isNew = productId === 'nuevo';
  render(container, loadingText('Cargando producto…'), h('div', { class: 'skeleton admin-skeleton' }));

  let product = null;
  let categories = [];
  try {
    [categories, product] = await Promise.all([
      run(supabase.from('categories').select('id, name').order('sort_order').order('name'), 'No pudimos cargar las categorías.'),
      isNew
        ? null
        : run(
            supabase
              .from('products')
              .select('*, variants:product_variants ( * ), images:product_images ( * )')
              .eq('id', Number(productId))
              .maybeSingle(),
            'No pudimos cargar el producto.',
          ),
    ]);
  } catch (error) {
    render(container, errorState(error.message, () => renderProductEditor(container, productId)));
    return;
  }

  if (!isNew && !product) {
    render(container, errorState('El producto no existe o fue eliminado.'), h('a', { class: 'btn-link', href: '#productos' }, 'Volver a productos'));
    return;
  }

  render(
    container,
    h('a', { class: 'btn-link', href: '#productos' }, '← Volver a productos'),
    viewHeader(isNew ? 'Nuevo producto' : `Editar: ${product.name}`),
    productForm(product, categories),
    isNew
      ? h('p', { class: 'notice' }, 'Guarda el producto para poder agregar variantes (tallas y colores) e imágenes.')
      : [variantsSection(product), renderImagesSection(product)],
  );
}

/* ---------- Datos generales ---------- */

function productForm(product, categories) {
  const isNew = !product;
  const name = field({ label: 'Nombre', name: 'name', value: product?.name, required: true, attrs: { maxlength: 120, minlength: 2 } });
  const slug = field({
    label: 'Slug (URL)',
    name: 'slug',
    value: product?.slug,
    required: true,
    hint: 'Solo minúsculas, números y guiones. Ej.: vestido-midi-lino',
    attrs: { maxlength: 80, pattern: '[a-z0-9]+(-[a-z0-9]+)*' },
  });
  const category = field({
    label: 'Categoría',
    name: 'category_id',
    type: 'select',
    value: product?.category_id ?? '',
    options: [{ value: '', label: 'Sin categoría' }, ...categories.map((c) => ({ value: c.id, label: c.name }))],
  });
  const price = field({ label: 'Precio', name: 'price', type: 'number', value: product?.price, required: true, attrs: { min: 0, step: '0.01', inputmode: 'decimal' } });
  const compare = field({
    label: 'Precio anterior (opcional)',
    name: 'compare_at_price',
    type: 'number',
    value: product?.compare_at_price ?? '',
    hint: 'Si es mayor que el precio, el producto se muestra como "Oferta".',
    attrs: { min: 0, step: '0.01', inputmode: 'decimal' },
  });
  const description = field({ label: 'Descripción', name: 'description', type: 'textarea', value: product?.description, attrs: { maxlength: 3000, rows: 6 } });
  const active = field({ label: 'Visible en la tienda', name: 'is_active', type: 'checkbox', value: product?.is_active ?? true });
  const isNewFlag = field({ label: 'Marcar como "Nuevo"', name: 'is_new', type: 'checkbox', value: product?.is_new ?? false });
  const errorBox = h('div', { class: 'alert alert--error', role: 'alert', tabindex: '-1', hidden: true });
  const submit = h('button', { type: 'submit', class: 'btn' }, isNew ? 'Crear producto' : 'Guardar cambios');

  let slugTouched = Boolean(product);
  slug.input.addEventListener('input', () => (slugTouched = true));
  name.input.addEventListener('input', () => {
    if (!slugTouched) slug.input.value = slugify(name.input.value);
  });

  const form = h(
    'form',
    { class: 'admin-card admin-form', novalidate: true },
    h('h2', {}, 'Datos generales'),
    errorBox,
    h('div', { class: 'admin-form__grid' }, name.element, slug.element, category.element, price.element, compare.element),
    description.element,
    h('div', { class: 'admin-form__checks' }, active.element, isNewFlag.element),
    submit,
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const values = {
      name: name.input.value.trim(),
      slug: slugify(slug.input.value),
      category_id: category.input.value ? Number(category.input.value) : null,
      price: Number(price.input.value),
      compare_at_price: compare.input.value === '' ? null : Number(compare.input.value),
      description: description.input.value.trim() || null,
      is_active: active.input.checked,
      is_new: isNewFlag.input.checked,
    };
    slug.input.value = values.slug;

    const errors = [];
    if (values.name.length < 2) errors.push('Escribe un nombre de al menos 2 caracteres.');
    if (!values.slug) errors.push('El slug es obligatorio.');
    if (price.input.value === '' || !Number.isFinite(values.price) || values.price < 0) errors.push('Escribe un precio válido.');
    if (values.compare_at_price != null && !(values.compare_at_price > values.price)) {
      errors.push('El precio anterior debe ser mayor que el precio actual (o déjalo vacío).');
    }
    if (errors.length) {
      render(errorBox, h('ul', {}, errors.map((e) => h('li', {}, e))));
      errorBox.hidden = false;
      errorBox.focus();
      return;
    }

    await withBusy(submit, 'Guardando…', async () => {
      try {
        if (isNew) {
          const created = await run(supabase.from('products').insert(values).select('id').single(), 'No pudimos crear el producto.');
          toast('Producto creado. Ahora agrega variantes e imágenes.', { type: 'success' });
          window.location.hash = `#productos/${created.id}`;
        } else {
          await run(supabase.from('products').update(values).eq('id', product.id), 'No pudimos guardar los cambios.');
          Object.assign(product, values);
          toast('Cambios guardados.', { type: 'success' });
        }
      } catch (error) {
        render(errorBox, h('p', {}, error.message));
        errorBox.hidden = false;
      }
    });
  });

  return form;
}

/* ---------- Variantes ---------- */

function variantsSection(product) {
  const tbody = h('tbody');
  const addButton = h('button', { type: 'button', class: 'btn btn--outline btn--small' }, icon('plus', 16), 'Agregar variante');

  const appendRow = (variant) => tbody.append(variantRow(product, variant, () => updateTotal()));
  const totalEl = h('p', { class: 'muted' });
  function updateTotal() {
    const total = [...tbody.querySelectorAll('input[name="stock"]')].reduce((sum, input) => sum + (Number(input.value) || 0), 0);
    totalEl.textContent = `Stock total: ${total} unidad(es).`;
  }

  [...(product.variants ?? [])]
    .sort((a, b) => a.color.localeCompare(b.color, 'es') || a.id - b.id)
    .forEach(appendRow);

  addButton.addEventListener('click', () => {
    const last = product.variants?.at(-1);
    appendRow({ id: null, size: '', color: last?.color ?? '', color_hex: last?.color_hex ?? '#1a1a1a', sku: '', stock: 0, is_active: true });
    tbody.lastElementChild.querySelector('input')?.focus();
  });

  updateTotal();

  return h(
    'section',
    { class: 'admin-card', 'aria-labelledby': 'variants-title' },
    h('div', { class: 'admin-card__head' }, h('h2', { id: 'variants-title' }, 'Variantes y stock'), addButton),
    h('p', { class: 'hint' }, 'Cada combinación de talla y color tiene su propio stock. Guarda cada fila después de editarla.'),
    h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        { class: 'data-table admin-table variants-table' },
        h(
          'thead',
          {},
          h('tr', {}, ['Talla', 'Color', 'Tono', 'SKU', 'Stock', 'Activa', 'Acciones'].map((t) => h('th', { scope: 'col' }, t))),
        ),
        tbody,
      ),
    ),
    totalEl,
  );
}

function variantRow(product, variant, onStockChange) {
  const label = (text) => `${text} de la variante ${variant.size || 'nueva'} ${variant.color || ''}`.trim();
  const size = h('input', { class: 'input', name: 'size', value: variant.size, maxlength: 20, required: true, 'aria-label': label('Talla') });
  const color = h('input', { class: 'input', name: 'color', value: variant.color, maxlength: 40, required: true, 'aria-label': label('Color') });
  const hex = h('input', { class: 'input input--color', type: 'color', name: 'color_hex', value: variant.color_hex || '#1a1a1a', 'aria-label': label('Tono') });
  const sku = h('input', { class: 'input', name: 'sku', value: variant.sku ?? '', maxlength: 60, 'aria-label': label('SKU') });
  const stock = h('input', { class: 'input input--narrow', type: 'number', name: 'stock', value: variant.stock, min: 0, step: 1, inputmode: 'numeric', 'aria-label': label('Stock') });
  const active = h('input', { type: 'checkbox', name: 'is_active', checked: variant.is_active, 'aria-label': label('Activa') });
  const save = h('button', { type: 'button', class: 'btn btn--small' }, 'Guardar');
  const remove = h('button', { type: 'button', class: 'icon-btn icon-btn--danger', 'aria-label': label('Eliminar'), title: 'Eliminar' }, icon('trash', 18));

  stock.addEventListener('input', onStockChange);

  const row = h(
    'tr',
    {},
    h('td', {}, size),
    h('td', {}, color),
    h('td', {}, hex),
    h('td', {}, sku),
    h('td', {}, stock),
    h('td', { class: 'text-center' }, active),
    h('td', {}, h('div', { class: 'admin-actions' }, save, remove)),
  );

  save.addEventListener('click', async () => {
    const values = {
      product_id: product.id,
      size: size.value.trim().toUpperCase(),
      color: color.value.trim(),
      color_hex: hex.value,
      sku: sku.value.trim() || null,
      stock: Number(stock.value),
      is_active: active.checked,
    };
    if (!values.size || !values.color) return toast('Completa la talla y el color.', { type: 'error' });
    if (!Number.isInteger(values.stock) || values.stock < 0) return toast('El stock debe ser un número entero mayor o igual a 0.', { type: 'error' });

    await withBusy(save, 'Guardando…', async () => {
      try {
        if (variant.id) {
          await run(supabase.from('product_variants').update(values).eq('id', variant.id), 'No pudimos guardar la variante.');
        } else {
          const created = await run(supabase.from('product_variants').insert(values).select('id').single(), 'No pudimos crear la variante.');
          variant.id = created.id;
          product.variants = [...(product.variants ?? []), { ...values, id: created.id }];
        }
        Object.assign(variant, values);
        size.value = values.size;
        toast(`Variante ${values.size} / ${values.color} guardada.`, { type: 'success' });
      } catch (error) {
        toast(error.message, { type: 'error' });
      }
    });
  });

  remove.addEventListener('click', async () => {
    if (!variant.id) {
      row.remove();
      onStockChange();
      return;
    }
    const ok = await confirmAction(`¿Eliminar la variante ${variant.size} / ${variant.color}? Si solo quieres dejar de venderla, desmarca "Activa".`, {
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await run(supabase.from('product_variants').delete().eq('id', variant.id), 'No pudimos eliminar la variante.');
      product.variants = product.variants.filter((v) => v.id !== variant.id);
      row.remove();
      onStockChange();
      toast('Variante eliminada.', { type: 'success' });
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  });

  return row;
}

