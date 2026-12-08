"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/utils";
import { sendEmail } from "@/lib/integrations/email";
import { bookingConfirmationEmail } from "@/lib/integrations/messages";
import { createAdminClient } from "@/lib/integrations/admin-client";

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function getSlots(slug: string, serviceId: string, barberId: string | null, day: string) {
  const parsed = z.object({ slug: z.string().max(40), serviceId: uuid, barberId: uuid.nullable(), day: date }).safeParse({ slug, serviceId, barberId, day });
  if (!parsed.success) return { error: "Datos inválidos", slots: [] as { slot: string; barber_id: string }[] };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_available_slots", { p_slug: slug, p_service_id: serviceId, p_barber_id: barberId, p_date: day });
  if (error) return { error: friendlyError(error.message), slots: [] };
  return { slots: (data ?? []) as { slot: string; barber_id: string }[] };
}

const bookingInput = z.object({
  slug: z.string().max(40), serviceId: uuid, barberId: uuid.nullable(), startsAt: z.iso.datetime({ offset: true }),
  name: z.string().trim().min(2, "Ingresá tu nombre").max(80),
  phone: z.string().trim().min(8, "Ingresá un teléfono válido").max(25),
  email: z.email("Ingresá un email válido para recibir el recordatorio"),
  notes: z.string().max(500).optional(),
});

export type BookingResult =
  | { ok: true; code: string; status: string; deposit: number; email: "sent" | "failed" | "skipped" | "none" }
  | { ok: false; error: string };

export async function book(input: z.input<typeof bookingInput>): Promise<BookingResult> {
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_slug: d.slug, p_service_id: d.serviceId, p_barber_id: d.barberId, p_starts_at: d.startsAt,
    p_name: d.name, p_phone: d.phone, p_email: d.email, p_notes: d.notes ?? null,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  const res = data as { id: string; code: string; status: string; deposit_amount: number };

  // Confirmación por email: solo si el cliente dejó email y hay proveedor configurado.
  let email: "sent" | "failed" | "skipped" | "none" = "none";
  if (d.email) {
    const { data: info } = await supabase.rpc("get_booking", { p_code: res.code, p_phone: d.phone });
    if (info) {
      const msg = bookingConfirmationEmail({ ...info, code: res.code });
      const r = await sendEmail(d.email, msg.subject, msg.html);
      email = r.status;
      const admin = createAdminClient();
      if (admin) {
        const { data: shop } = await admin.from("barbershops").select("id").eq("slug", d.slug).single();
        if (shop) await admin.from("notifications").insert({ barbershop_id: shop.id, booking_id: res.id, channel: "email", kind: "confirmation", recipient: d.email, status: r.status, detail: r.detail ?? null });
      }
    }
  }
  return { ok: true, code: res.code, status: res.status, deposit: Number(res.deposit_amount), email };
}

export async function joinWaitlist(input: { slug: string; serviceId: string | null; barberId: string | null; day: string; name: string; phone: string; email: string }) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_waitlist", {
    p_slug: input.slug, p_service_id: input.serviceId, p_barber_id: input.barberId, p_date: input.day,
    p_name: input.name, p_phone: input.phone, p_email: input.email,
  });
  return error ? { ok: false as const, error: friendlyError(error.message) } : { ok: true as const };
}
