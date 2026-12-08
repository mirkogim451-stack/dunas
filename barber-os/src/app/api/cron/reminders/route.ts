import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/integrations/admin-client";
import { sendEmail } from "@/lib/integrations/email";
import { sendWhatsAppTemplate } from "@/lib/integrations/whatsapp";
import { reminderEmail } from "@/lib/integrations/messages";
import { formatDate, formatTime } from "@/lib/utils";

/**
 * Recordatorios automáticos ~24 h antes del turno.
 * Programarlo cada hora (ej. Vercel Cron: "0 * * * *") con header Authorization: Bearer $CRON_SECRET.
 * Solo para barberías con plan Pro o Business. Cada turno se recuerda una única vez.
 */
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY no configurada" }, { status: 500 });

  const from = new Date(Date.now() + 23 * 3600000), to = new Date(Date.now() + 25 * 3600000);
  const { data: bookings, error } = await admin.from("bookings")
    .select("id, code, starts_at, barbershop_id, customers(name, phone, email), services(name), barbershops(name, timezone, plan_id)")
    .in("status", ["confirmed", "pending"]).gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString());
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: done } = await admin.from("notifications").select("booking_id").eq("kind", "reminder")
    .in("booking_id", (bookings ?? []).map((b) => b.id));
  const already = new Set((done ?? []).map((d) => d.booking_id));
  const results = { email: 0, whatsapp: 0, skipped: 0 };

  for (const b of bookings ?? []) {
    if (already.has(b.id)) continue;
    const shop = b.barbershops as unknown as { name: string; timezone: string; plan_id: string };
    if (shop.plan_id === "starter") continue;
    const c = b.customers as unknown as { name: string; phone: string; email: string | null };
    const service = (b.services as unknown as { name: string }).name;
    const log = (channel: "email" | "whatsapp", recipient: string, r: { status: string; detail?: string }) =>
      admin.from("notifications").insert({ barbershop_id: b.barbershop_id, booking_id: b.id, channel, kind: "reminder", recipient, status: r.status, detail: r.detail ?? null });

    const wa = await sendWhatsAppTemplate(c.phone, [c.name, shop.name, `${formatDate(b.starts_at, shop.timezone)} ${formatTime(b.starts_at, shop.timezone)}`]);
    if (wa.status !== "skipped") { await log("whatsapp", c.phone, wa); if (wa.status === "sent") results.whatsapp++; }
    if (c.email) {
      const msg = reminderEmail({ shop_name: shop.name, customer_name: c.name, service_name: service, starts_at: b.starts_at, timezone: shop.timezone, code: b.code });
      const em = await sendEmail(c.email, msg.subject, msg.html);
      if (em.status !== "skipped") { await log("email", c.email, em); if (em.status === "sent") results.email++; }
    }
    if (wa.status === "skipped" && !c.email) results.skipped++;
  }
  return NextResponse.json({ ok: true, ...results });
}
