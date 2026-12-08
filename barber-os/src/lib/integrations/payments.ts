import "server-only";

/**
 * Pagos de señas con Mercado Pago (Checkout Pro).
 * Variables: MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET.
 * Sin estas variables las señas quedan deshabilitadas: no se simula ningún cobro.
 *
 * Pendiente para activarlo (etapa 2):
 *  1. createDepositPreference() al crear una reserva con deposit_amount > 0 → redirigir a init_point.
 *  2. Route handler /api/webhooks/mercadopago que valide la firma y marque deposit_status='paid', status='confirmed'.
 */
export function paymentsConfigured() {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

export async function createDepositPreference(input: { bookingCode: string; title: string; amount: number; currency: string; backUrl: string }) {
  if (!paymentsConfigured()) throw new Error("PAYMENTS_NOT_CONFIGURED");
  const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      external_reference: input.bookingCode,
      items: [{ title: input.title, quantity: 1, unit_price: input.amount, currency_id: input.currency }],
      back_urls: { success: input.backUrl, failure: input.backUrl, pending: input.backUrl },
      auto_return: "approved",
    }),
  });
  if (!res.ok) throw new Error(`MERCADOPAGO_${res.status}`);
  const data = (await res.json()) as { id: string; init_point: string };
  return data;
}
