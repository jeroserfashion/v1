/**
 * Subida de imágenes a Supabase Storage.
 * Cada imagen se redimensiona y se convierte a WebP en el navegador antes de subirla,
 * y se guardan su ancho y alto para evitar saltos de diseño en la tienda.
 */
import { supabase, run, AppError } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../config.js';

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Redimensiona (lado mayor ≤ maxSize) y convierte a WebP (o JPEG si el navegador no codifica WebP). */
export async function optimizeImage(file, { maxSize = 1600, quality = 0.84 } = {}) {
  if (!ACCEPTED.includes(file.type)) {
    throw new AppError(`"${file.name}" no es un formato válido. Usa JPG, PNG, WebP o AVIF.`);
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new AppError(`"${file.name}" pesa más de 15 MB.`);
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AppError(`No pudimos leer la imagen "${file.name}".`);
  }

  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  let extension = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    extension = 'jpg';
  }
  if (!blob) throw new AppError(`No pudimos procesar la imagen "${file.name}".`);
  return { blob, width, height, extension };
}

/** Sube un archivo optimizado a la carpeta indicada. Devuelve { url, path, width, height }. */
export async function uploadImage(file, folder) {
  const { blob, width, height, extension } = await optimizeImage(file);
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  await run(
    supabase.storage.from(STORAGE_BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
      upsert: false,
    }),
    `No pudimos subir "${file.name}".`,
  );
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path, width, height };
}

/** Elimina archivos del bucket (ignora rutas vacías). */
export async function removeStoredFiles(paths) {
  const clean = paths.filter(Boolean);
  if (!clean.length) return;
  await run(supabase.storage.from(STORAGE_BUCKET).remove(clean), 'No pudimos eliminar las imágenes del almacenamiento.');
}

/** Ruta interna de un archivo a partir de su URL pública (para imágenes de categorías). */
export function storagePathFromUrl(url) {
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const index = String(url ?? '').indexOf(marker);
  return index === -1 ? null : decodeURIComponent(url.slice(index + marker.length));
}
