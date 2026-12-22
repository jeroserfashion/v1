/** Creación de pedidos mediante la función segura create_order (RPC). */
import { supabase, run } from '../lib/supabase.js';

/**
 * customer: { name, phone, address, notes }
 * items: [{ variantId, quantity }]
 * Solo se envían IDs y cantidades: la base de datos calcula precios y total.
 * Devuelve { order_number, subtotal, total, items: [...] }.
 */
export function createOrder(customer, items) {
  return run(
    supabase.rpc('create_order', {
      p_customer_name: customer.name,
      p_customer_phone: customer.phone,
      p_address: customer.address,
      p_notes: customer.notes || null,
      p_items: items.map(({ variantId, quantity }) => ({ variant_id: variantId, quantity })),
    }),
    'No pudimos registrar tu pedido. Inténtalo de nuevo en unos minutos.',
  );
}
