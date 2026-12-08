import "server-only";
import type { SendResult } from "./email";

/**
 * WhatsApp Business Cloud API (oficial de Meta).
 * Variables: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_TEMPLATE_REMINDER
 * (nombre de una plantilla aprobada con parámetros: {{1}} nombre, {{2}} barbería, {{3}} fecha y hora).
 * Meta exige plantillas aprobadas para mensajes iniciados por el negocio.
 */
export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_REMINDER);
}

export async function sendWhatsAppTemplate(toPhone: string, params: string[]): Promise<SendResult> {
  if (!whatsappConfigured()) return { status: "skipped", detail: "WhatsApp Cloud API no configurada" };
  const to = toPhone.replace(/\D/g, "");
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to, type: "template",
        template: {
          name: process.env.WHATSAPP_TEMPLATE_REMINDER, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "es_AR" },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
        },
      }),
    });
    if (!res.ok) return { status: "failed", detail: `WhatsApp ${res.status}: ${(await res.text()).slice(0, 200)}` };
    return { status: "sent" };
  } catch (e) {
    return { status: "failed", detail: e instanceof Error ? e.message : "error de red" };
  }
}
