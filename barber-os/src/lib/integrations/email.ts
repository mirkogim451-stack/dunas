import "server-only";

/**
 * Envío de emails transaccionales vía Resend (https://resend.com).
 * Variables necesarias: RESEND_API_KEY y EMAIL_FROM (ej: "Barber OS <turnos@tudominio.com>").
 * Si faltan, NO se envía nada y se devuelve status "skipped" (nunca se simula un envío).
 */
export type SendResult = { status: "sent" | "failed" | "skipped"; detail?: string };

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(to: string, subject: string, html: string): Promise<SendResult> {
  if (!emailConfigured()) return { status: "skipped", detail: "RESEND_API_KEY / EMAIL_FROM no configuradas" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html }),
    });
    if (!res.ok) return { status: "failed", detail: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` };
    return { status: "sent" };
  } catch (e) {
    return { status: "failed", detail: e instanceof Error ? e.message : "error de red" };
  }
}
