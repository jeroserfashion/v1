/**
 * Cliente único de Supabase, cargado desde CDN (sin compilación).
 * Usa solo la clave pública definida en config.js.
 */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isSupabaseConfigured } from '../config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export class AppError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'AppError';
    this.cause = cause;
  }
}

const NETWORK_MESSAGE = 'No pudimos conectar con la tienda. Revisa tu conexión e inténtalo de nuevo.';

/** Mensajes claros para los errores más comunes de PostgreSQL / PostgREST. */
const DB_ERRORS = {
  23505: 'Ya existe un registro con ese valor (por ejemplo, un slug, SKU o combinación talla/color repetidos).',
  23514: 'Algún dato no es válido. Revisa precios, stock, formatos y longitudes.',
  23503: 'No se puede completar porque el registro está relacionado con otros datos.',
  23502: 'Falta completar un campo obligatorio.',
  42501: 'No tienes permisos para realizar esta acción.',
  PGRST301: 'Tu sesión expiró. Vuelve a iniciar sesión.',
};

/**
 * Ejecuta una consulta de Supabase y devuelve "data" o lanza un AppError
 * con un mensaje claro. Los errores que lanza la base de datos con
 * RAISE EXCEPTION (código P0001) ya vienen redactados para el usuario.
 */
export async function run(query, fallbackMessage) {
  return (await runWithCount(query, fallbackMessage)).data;
}

/** Igual que run(), pero devuelve { data, count } (consultas con { count: 'exact' }). */
export async function runWithCount(query, fallbackMessage = 'Ocurrió un error inesperado.') {
  if (!isSupabaseConfigured()) {
    throw new AppError('La tienda aún no está conectada a Supabase. Edita js/config.js (ver README).');
  }
  let result;
  try {
    result = await query;
  } catch (cause) {
    console.error(cause);
    throw new AppError(NETWORK_MESSAGE, cause);
  }
  const { data, error, count } = result;
  if (error) {
    console.error(error);
    if (error.code === 'P0001') throw new AppError(error.message, error);
    if (DB_ERRORS[error.code]) throw new AppError(DB_ERRORS[error.code], error);
    if (error.message?.includes('Failed to fetch')) throw new AppError(NETWORK_MESSAGE, error);
    throw new AppError(fallbackMessage, error);
  }
  return { data, count };
}
