import "server-only";
import { createAdminClient } from "./admin-client";
import { sendEmail } from "./email";
import { waitlistEmail } from "./messages";
import { localDateKey } from "@/lib/utils";

/**
 * Aviso a la lista de espera cuando un CLIENTE cancela (sin sesión).
 * Necesita SUPABASE_SERVICE_ROLE_KEY para leer la lista (datos privados del negocio) y un proveedor de email.
 */
export async function notifyWaitlistPublic(code: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: b } = await admin.from("bookings").select("starts_at, barbershop_id, barbershops(name, slug, timezone)").eq("code", code.toUpperCase()).single();
  if (!b) return;
  const shop = b.barbershops as unknown as { name: string; slug: string; timezone: string };
  const date = localDateKey(new Date(b.starts_at), shop.timezone);
  const { data: waiting } = await admin.from("waitlist").select("id, name, email").eq("barbershop_id", b.barbershop_id)
    .eq("desired_date", date).eq("status", "waiting").order("created_at").limit(10);
  for (const w of waiting ?? []) {
    if (!w.email) continue;
    const msg = waitlistEmail({ name: w.name, shop_name: shop.name, slug: shop.slug, date });
    const r = await sendEmail(w.email, msg.subject, msg.html);
    await admin.from("notifications").insert({ barbershop_id: b.barbershop_id, channel: "email", kind: "waitlist", recipient: w.email, status: r.status, detail: r.detail ?? null });
    if (r.status === "sent") await admin.from("waitlist").update({ status: "contacted" }).eq("id", w.id);
  }
}
