/** Vista de categorías: crear, editar, ocultar, eliminar y subir imagen. */
import { h, render } from '../utils/dom.js';
import { slugify } from '../utils/format.js';
import { supabase, run } from '../lib/supabase.js';
import { toast } from '../components/toast.js';
import { icon } from '../components/icons.js';
import { errorState, emptyState, loadingText } from '../components/states.js';
import { PLACEHOLDER_IMAGE } from '../components/product-card.js';
import { field, confirmAction, withBusy, viewHeader } from './ui.js';
import { uploadImage, removeStoredFiles, storagePathFromUrl } from './image-upload.js';

export function renderCategoriesView(container) {
  let categories = [];
  let editing = null; // categoría en edición o null para crear

  const formSlot = h('div');
  const list = h('div', { class: 'table-wrap', 'aria-live': 'polite' });

  render(
    container,
    viewHeader('Categorías', h('button', { type: 'button', class: 'btn', onclick: () => openForm(null) }, icon('plus', 18), 'Nueva categoría')),
    formSlot,
    list,
  );

  function openForm(category) {
    editing = category;
    render(formSlot, categoryForm(category));
    formSlot.querySelector('input')?.focus();
  }

  function closeForm() {
    editing = null;
    formSlot.replaceChildren();
  }

  function categoryForm(category) {
    const name = field({ label: 'Nombre', name: 'name', value: category?.name, required: true, attrs: { maxlength: 80 } });
    const slug = field({ label: 'Slug (URL)', name: 'slug', value: category?.slug, required: true, hint: 'Ej.: vestidos', attrs: { maxlength: 80 } });
    const description = field({ label: 'Descripción (opcional)', name: 'description', type: 'textarea', value: category?.description, attrs: { maxlength: 300, rows: 3 } });
    const order = field({ label: 'Orden', name: 'sort_order', type: 'number', value: category?.sort_order ?? 0, hint: 'Las de menor número aparecen primero.', attrs: { step: 1 } });
    const active = field({ label: 'Visible en la tienda', name: 'is_active', type: 'checkbox', value: category?.is_active ?? true });
    const featured = field({ label: 'Destacada en el inicio', name: 'is_featured', type: 'checkbox', value: category?.is_featured ?? false });
    const imageInput = h('input', { type: 'file', id: 'category-image', class: 'visually-hidden', accept: 'image/jpeg,image/png,image/webp,image/avif' });
    const preview = h('img', { class: 'admin-thumb admin-thumb--lg', src: category?.image_url || PLACEHOLDER_IMAGE, alt: '', width: 90, height: 120 });
    const submit = h('button', { type: 'submit', class: 'btn' }, category ? 'Guardar cambios' : 'Crear categoría');

    let slugTouched = Boolean(category);
    let pendingImage = null;
    slug.input.addEventListener('input', () => (slugTouched = true));
    name.input.addEventListener('input', () => {
      if (!slugTouched) slug.input.value = slugify(name.input.value);
    });
    imageInput.addEventListener('change', () => {
      pendingImage = imageInput.files[0] ?? null;
      if (pendingImage) preview.src = URL.createObjectURL(pendingImage);
    });

    const form = h(
      'form',
      { class: 'admin-card admin-form', novalidate: true },
      h('h2', {}, category ? `Editar: ${category.name}` : 'Nueva categoría'),
      h('div', { class: 'admin-form__grid' }, name.element, slug.element, order.element),
      description.element,
      h(
        'div',
        { class: 'admin-image-field' },
        preview,
        h('div', {}, imageInput, h('label', { for: 'category-image', class: 'btn btn--outline btn--small upload-label' }, icon('upload', 16), 'Elegir imagen'), h('p', { class: 'hint' }, 'Vertical 3:4. Se convierte a WebP al guardar.')),
      ),
      h('div', { class: 'admin-form__checks' }, active.element, featured.element),
      h('div', { class: 'admin-actions' }, submit, h('button', { type: 'button', class: 'btn btn--outline', onclick: closeForm }, 'Cancelar')),
    );

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = {
        name: name.input.value.trim(),
        slug: slugify(slug.input.value),
        description: description.input.value.trim() || null,
        sort_order: Number.parseInt(order.input.value, 10) || 0,
        is_active: active.input.checked,
        is_featured: featured.input.checked,
      };
      if (!values.name || !values.slug) return toast('Completa el nombre y el slug.', { type: 'error' });

      await withBusy(submit, 'Guardando…', async () => {
        try {
          const previousPath = storagePathFromUrl(category?.image_url);
          if (pendingImage) values.image_url = (await uploadImage(pendingImage, 'categories')).url;
          if (category) {
            await run(supabase.from('categories').update(values).eq('id', category.id), 'No pudimos guardar la categoría.');
            if (pendingImage && previousPath) removeStoredFiles([previousPath]).catch(console.error);
          } else {
            await run(supabase.from('categories').insert(values), 'No pudimos crear la categoría.');
          }
          toast('Categoría guardada.', { type: 'success' });
          closeForm();
          load();
        } catch (error) {
          toast(error.message, { type: 'error' });
        }
      });
    });

    return form;
  }

  async function remove(category) {
    const ok = await confirmAction(`¿Eliminar la categoría "${category.name}"? Sus productos no se borran: quedarán sin categoría.`, {
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await run(supabase.from('categories').delete().eq('id', category.id), 'No pudimos eliminar la categoría.');
      const path = storagePathFromUrl(category.image_url);
      if (path) removeStoredFiles([path]).catch(console.error);
      if (editing?.id === category.id) closeForm();
      toast('Categoría eliminada.', { type: 'success' });
      load();
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function toggle(category) {
    try {
      await run(supabase.from('categories').update({ is_active: !category.is_active }).eq('id', category.id), 'No pudimos cambiar la visibilidad.');
      load();
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  function renderTable() {
    if (!categories.length) {
      render(list, emptyState({ title: 'Aún no hay categorías', text: 'Crea categorías para organizar el catálogo.', iconName: 'box' }));
      return;
    }
    render(
      list,
      h(
        'table',
        { class: 'data-table admin-table' },
        h('caption', { class: 'visually-hidden' }, 'Listado de categorías'),
        h('thead', {}, h('tr', {}, ['Imagen', 'Nombre', 'Orden', 'Estado', 'Acciones'].map((t) => h('th', { scope: 'col' }, t)))),
        h(
          'tbody',
          {},
          categories.map((category) =>
            h(
              'tr',
              { class: category.is_active ? '' : 'is-muted' },
              h('td', {}, h('img', { class: 'admin-thumb', src: category.image_url || PLACEHOLDER_IMAGE, alt: '', width: 48, height: 64, loading: 'lazy' })),
              h('td', {}, h('strong', {}, category.name), h('br'), h('span', { class: 'muted admin-small' }, category.slug)),
              h('td', {}, String(category.sort_order)),
              h(
                'td',
                {},
                h('span', { class: `status ${category.is_active ? 'status--entregado' : 'status--pendiente'}` }, category.is_active ? 'Visible' : 'Oculta'),
                category.is_featured ? h('span', { class: 'status status--confirmado' }, 'Destacada') : null,
              ),
              h(
                'td',
                {},
                h(
                  'div',
                  { class: 'admin-actions' },
                  h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Editar ${category.name}`, title: 'Editar', onclick: () => openForm(category) }, icon('edit', 18)),
                  h(
                    'button',
                    { type: 'button', class: 'icon-btn', 'aria-label': category.is_active ? `Ocultar ${category.name}` : `Mostrar ${category.name}`, title: category.is_active ? 'Ocultar' : 'Mostrar', onclick: () => toggle(category) },
                    icon(category.is_active ? 'eyeOff' : 'eye', 18),
                  ),
                  h('button', { type: 'button', class: 'icon-btn icon-btn--danger', 'aria-label': `Eliminar ${category.name}`, title: 'Eliminar', onclick: () => remove(category) }, icon('trash', 18)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  async function load() {
    render(list, loadingText('Cargando categorías…'), h('div', { class: 'skeleton admin-skeleton' }));
    try {
      categories = await run(supabase.from('categories').select('*').order('sort_order').order('name'), 'No pudimos cargar las categorías.');
      renderTable();
    } catch (error) {
      render(list, errorState(error.message, load));
    }
  }

  load();
}
