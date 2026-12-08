import "server-only";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "./email";
import { waitlistEmail } from "./messages";
import { localDateKey } from "@/lib/utils";

/**
 * Cuando se cancela un turno, avisa por email a quienes esperan ese día.
 * Solo marca "contacted" si el email se envió de verdad.
 */
export async function notifyWaitlistForCancellation(bookingId: string) {
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings")
    .select("starts_at, barbershop_id, barbershops(name, slug, timezone)").eq("id", bookingId).single();
  if (!b) return;
  const shop = b.barbershops as unknown as { name: string; slug: string; timezone: string };
  const date = localDateKey(new Date(b.starts_at), shop.timezone);
  const { data: waiting } = await supabase.from("waitlist").select("id, name, email")
    .eq("barbershop_id", b.barbershop_id).eq("desired_date", date).eq("status", "waiting").order("created_at").limit(10);
  for (const w of waiting ?? []) {
    if (!w.email) continue;
    const msg = waitlistEmail({ name: w.name, shop_name: shop.name, slug: shop.slug, date });
    const r = await sendEmail(w.email, msg.subject, msg.html);
    await supabase.from("notifications").insert({ barbershop_id: b.barbershop_id, channel: "email", kind: "waitlist", recipient: w.email, status: r.status, detail: r.detail ?? null });
    if (r.status === "sent") await supabase.from("waitlist").update({ status: "contacted" }).eq("id", w.id);
  }
}
