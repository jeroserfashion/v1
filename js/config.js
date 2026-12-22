/**
 * CONFIGURACIÓN DE LA TIENDA
 * --------------------------------------------------------------
 * Este es el ÚNICO archivo JavaScript que necesitas editar para
 * poner la tienda en marcha. Lee el README.md (paso 3).
 *
 * IMPORTANTE: aquí solo va la clave PÚBLICA de Supabase
 * (publishable "sb_publishable_..." o la antigua "anon").
 * NUNCA pegues la clave "secret" ni "service_role".
 */

export const SUPABASE_URL = 'https://hqsqhtmokajnwrzgcvdm.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a5KKFprPx3Pi4cgKaGi4Ug_vYQyG2FG';

/** Nombre del bucket de Supabase Storage (debe coincidir con el SQL). */
export const STORAGE_BUCKET = 'product-images';

export const STORE = Object.freeze({
  name: 'Jeroser Fashion',

  /** URL pública final, sin barra al final. Cámbiala si usas otro dominio. */
  siteUrl: 'https://jeroserfashion.pages.dev',

  /** Moneda (código ISO 4217) y formato regional de los precios. */
  currency: 'USD',
  locale: 'es-US',

  /**
   * WhatsApp para recibir pedidos: solo dígitos, con código de país,
   * sin "+", espacios ni guiones. Ejemplo de formato: '5215512345678'.
   * PENDIENTE: déjalo vacío hasta tener el número real.
   */
  whatsapp: '3504190252',

  /** Correo de contacto (opcional). PENDIENTE. */
  email: 'jeroserfashion@gmail.com',

  /** Redes sociales: pega la URL completa o deja vacío para ocultarla. PENDIENTE. */
  socials: Object.freeze({
    instagram: 'https://www.instagram.com/jeroserfashion',
    facebook: 'https://www.facebook.com/profile.php?id=61596393762331',
    tiktok: 'https://www.instagram.com/@jeroserfashion',
  }),
});

/** Devuelve true cuando ya se reemplazaron los datos de Supabase. */
export function isSupabaseConfigured() {
  return !SUPABASE_URL.includes('TU-PROYECTO') && !SUPABASE_PUBLISHABLE_KEY.includes('TU-CLAVE');
}
