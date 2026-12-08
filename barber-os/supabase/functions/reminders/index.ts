// Edge Function "reminders": envía el email "tu turno empieza en 15 minutos".
// La llama pg_cron cada minuto (ver migración 0007). Cada turno se avisa una sola vez:
// claim_due_reminders() reserva el aviso en `notifications` antes de enviarlo.
//
// Secrets necesarios (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  clave de https://resend.com
//   EMAIL_FROM      remitente verificado, ej. "Barber OS <turnos@tudominio.com>"
//   SITE_URL        (opcional) URL pública de la app para el link "Gestionar mi turno"
// Sin RESEND_API_KEY / EMAIL_FROM no se reserva ni se envía nada: responde "skipped".
import { createClient } from "jsr:@supabase/supabase-js@2";

type Due = {
  notification_id: string; booking_id: string; email: string; customer_name: string; service_name: string;
  barber_name: string; starts_at: string; timezone: string; shop_name: string; shop_address: string | null; code: string;
};

const esc = (s: string | null | undefined) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function render(d: Due, siteUrl: string | undefined) {
  const time = new Intl.DateTimeFormat("es-AR", { timeZone: d.timezone, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date(d.starts_at));
  const link = siteUrl
    ? `<a href="${esc(siteUrl.replace(/\/$/, ""))}/reserva?codigo=${esc(d.code)}" style="display:inline-block;margin-top:16px;background:#0b0b0c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px">Ver mi turno</a>`
    : "";
  return {
    subject: `Tu turno en ${d.shop_name} empieza en 15 minutos (${time} h)`,
    html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0b0b0c">
      <h1 style="font-size:22px;margin:0 0 8px">¡${esc(d.customer_name)}, tu turno es en 15 minutos!</h1>
      <p style="color:#555">Te esperamos a las <b>${time} h</b> en <b>${esc(d.shop_name)}</b>.</p>
      <table style="width:100%;margin:24px 0;border-collapse:collapse;font-size:14px">
        <tr><td style="padding:6px 0;color:#888">Servicio</td><td style="text-align:right">${esc(d.service_name)}</td></tr>
        <tr><td style="padding:6px 0;color:#888">Barbero</td><td style="text-align:right">${esc(d.barber_name)}</td></tr>
        ${d.shop_address ? `<tr><td style="padding:6px 0;color:#888">Dónde</td><td style="text-align:right">${esc(d.shop_address)}</td></tr>` : ""}
        <tr><td style="padding:6px 0;color:#888">Código</td><td style="text-align:right;font-family:monospace">${esc(d.code)}</td></tr>
      </table>${link}
      <p style="margin-top:32px;font-size:12px;color:#999">Enviado por BARBER OS</p></div>`,
  };
}

Deno.serve(async () => {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  if (!apiKey || !from) {
    return Response.json({ status: "skipped", reason: "Faltan los secrets RESEND_API_KEY / EMAIL_FROM" });
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data, error } = await db.rpc("claim_due_reminders", { p_minutes: 15 });
  if (error) return Response.json({ status: "error", error: error.message }, { status: 500 });

  const results = { sent: 0, failed: 0 };
  for (const d of (data ?? []) as Due[]) {
    const msg = render(d, Deno.env.get("SITE_URL"));
    let status: "sent" | "failed" = "failed";
    let detail: string | null = null;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [d.email], subject: msg.subject, html: msg.html }),
      });
      if (res.ok) status = "sent";
      else detail = `Resend ${res.status}: ${(await res.text()).slice(0, 200)}`;
    } catch (e) {
      detail = e instanceof Error ? e.message : "error de red";
    }
    results[status]++;
    await db.from("notifications").update({ status, detail })
      .eq("id", d.notification_id);
  }
  return Response.json({ status: "ok", ...results });
});
