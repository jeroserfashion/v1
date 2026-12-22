/** Imágenes de un producto: subir (WebP), texto alternativo, ordenar y eliminar. */
import { h, render } from '../utils/dom.js';
import { supabase, run } from '../lib/supabase.js';
import { toast } from '../components/toast.js';
import { icon } from '../components/icons.js';
import { confirmAction } from './ui.js';
import { uploadImage, removeStoredFiles } from './image-upload.js';

export function renderImagesSection(product) {
  let images = [...(product.images ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const grid = h('ul', { class: 'image-grid', role: 'list' });
  const status = h('p', { class: 'hint', 'aria-live': 'polite' });
  const fileInput = h('input', {
    type: 'file',
    id: 'image-upload',
    class: 'visually-hidden',
    accept: 'image/jpeg,image/png,image/webp,image/avif',
    multiple: true,
  });
  const uploadLabel = h('label', { for: 'image-upload', class: 'btn btn--outline btn--small upload-label' }, icon('upload', 16), 'Subir imágenes');

  function renderGrid() {
    if (!images.length) {
      render(grid, h('li', { class: 'muted' }, 'Este producto aún no tiene imágenes. La primera imagen es la principal y la segunda se muestra al pasar el cursor.'));
      return;
    }
    render(grid, images.map((image, index) => imageItem(image, index)));
  }

  function imageItem(image, index) {
    const altInput = h('input', {
      class: 'input',
      value: image.alt,
      maxlength: 200,
      'aria-label': `Texto alternativo de la imagen ${index + 1}`,
      placeholder: 'Describe la imagen',
    });
    altInput.addEventListener('change', async () => {
      try {
        await run(supabase.from('product_images').update({ alt: altInput.value.trim() }).eq('id', image.id), 'No pudimos guardar el texto alternativo.');
        image.alt = altInput.value.trim();
        toast('Texto alternativo guardado.', { type: 'success' });
      } catch (error) {
        toast(error.message, { type: 'error' });
      }
    });

    return h(
      'li',
      { class: 'image-item' },
      h('img', { src: image.url, alt: image.alt || '', width: 150, height: 200, loading: 'lazy' }),
      index === 0 ? h('span', { class: 'status status--confirmado' }, 'Principal') : null,
      altInput,
      h(
        'div',
        { class: 'admin-actions' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Mover imagen ${index + 1} antes`, disabled: index === 0, onclick: () => move(index, -1) }, icon('arrowUp', 18)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Mover imagen ${index + 1} después`, disabled: index === images.length - 1, onclick: () => move(index, 1) }, icon('arrowDown', 18)),
        h('button', { type: 'button', class: 'icon-btn icon-btn--danger', 'aria-label': `Eliminar imagen ${index + 1}`, onclick: () => removeImage(image) }, icon('trash', 18)),
      ),
    );
  }

  async function persistOrder() {
    await Promise.all(
      images.map((image, index) =>
        image.sort_order === index
          ? null
          : run(supabase.from('product_images').update({ sort_order: index }).eq('id', image.id), 'No pudimos guardar el orden.').then(() => {
              image.sort_order = index;
            }),
      ),
    );
  }

  async function move(index, direction) {
    const target = index + direction;
    [images[index], images[target]] = [images[target], images[index]];
    renderGrid();
    try {
      await persistOrder();
      status.textContent = 'Orden actualizado.';
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  async function removeImage(image) {
    const ok = await confirmAction('¿Eliminar esta imagen?', { confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    try {
      await run(supabase.from('product_images').delete().eq('id', image.id), 'No pudimos eliminar la imagen.');
      images = images.filter((img) => img.id !== image.id);
      renderGrid();
      await removeStoredFiles([image.storage_path]).catch((error) => toast(error.message, { type: 'error' }));
      await persistOrder();
      toast('Imagen eliminada.', { type: 'success' });
    } catch (error) {
      toast(error.message, { type: 'error' });
    }
  }

  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (!files.length) return;
    uploadLabel.setAttribute('aria-disabled', 'true');
    let done = 0;
    for (const file of files) {
      status.textContent = `Subiendo ${done + 1} de ${files.length}: ${file.name}…`;
      try {
        const uploaded = await uploadImage(file, `products/${product.id}`);
        const row = await run(
          supabase
            .from('product_images')
            .insert({
              product_id: product.id,
              url: uploaded.url,
              storage_path: uploaded.path,
              width: uploaded.width,
              height: uploaded.height,
              alt: product.name,
              sort_order: images.length,
            })
            .select('*')
            .single(),
          'La imagen se subió pero no pudimos registrarla.',
        );
        images.push(row);
        done += 1;
        renderGrid();
      } catch (error) {
        toast(error.message, { type: 'error' });
      }
    }
    uploadLabel.removeAttribute('aria-disabled');
    status.textContent = `${done} de ${files.length} imagen(es) subida(s). Se convirtieron a WebP y se redimensionaron automáticamente.`;
  });

  renderGrid();

  return h(
    'section',
    { class: 'admin-card', 'aria-labelledby': 'images-title' },
    h('div', { class: 'admin-card__head' }, h('h2', { id: 'images-title' }, 'Imágenes'), h('div', {}, fileInput, uploadLabel)),
    h('p', { class: 'hint' }, 'Recomendado: fotos verticales en proporción 3:4 (por ejemplo 1200×1600). Formatos JPG, PNG, WebP o AVIF.'),
    status,
    grid,
  );
}
