"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireShop, requireShopAdmin } from "@/lib/session";
import { friendlyError, zonedToUtc } from "@/lib/utils";
import { notifyWaitlistForCancellation } from "@/lib/integrations/waitlist";
import type { FormState } from "@/components/ui/form-message";

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;

const manual = z.object({
  service_id: z.string().uuid("Elegí un servicio"),
  barber_id: z.string().uuid("Elegí un barbero"),
  date: z.string().regex(dateRe, "Fecha inválida"),
  time: z.string().regex(timeRe, "Hora inválida"),
  name: z.string().trim().min(2, "Ingresá el nombre del cliente"),
  phone: z.string().trim().min(6, "Ingresá un teléfono"),
  email: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function createManualBooking(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShop();
  const parsed = manual.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const { data: code, error } = await supabase.rpc("admin_create_booking", {
    p_shop: shop.id, p_service_id: d.service_id, p_barber_id: d.barber_id,
    p_starts_at: zonedToUtc(d.date, d.time, shop.timezone).toISOString(),
    p_name: d.name, p_phone: d.phone, p_email: d.email ?? "", p_notes: d.notes ?? "",
  });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: `Turno creado · código ${code}` };
}

const statuses = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;

export async function updateBookingStatus(formData: FormData) {
  const { supabase, shop } = await requireShop();
  const status = z.enum(statuses).parse(formData.get("status"));
  const id = z.string().uuid().parse(formData.get("id"));
  const { data: before } = await supabase.from("bookings").select("status").eq("id", id).eq("barbershop_id", shop.id).single();
  const { error } = await supabase.from("bookings").update({ status }).eq("id", id).eq("barbershop_id", shop.id);
  if (error) throw new Error(friendlyError(error.message));
  if (status === "cancelled" && before && before.status !== "cancelled") await notifyWaitlistForCancellation(id);
  revalidatePath("/dashboard", "layout");
}

export async function rescheduleBookingAdmin(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShop();
  const id = String(formData.get("id"));
  const date = String(formData.get("date")), time = String(formData.get("time"));
  const barberId = String(formData.get("barber_id"));
  if (!dateRe.test(date) || !timeRe.test(time)) return { error: "Fecha u hora inválida" };
  const { data: b } = await supabase.from("bookings").select("starts_at, ends_at").eq("id", id).eq("barbershop_id", shop.id).single();
  if (!b) return { error: "Reserva no encontrada" };
  const dur = new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime();
  const start = zonedToUtc(date, time, shop.timezone);
  const { error } = await supabase.from("bookings").update({
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + dur).toISOString(), barber_id: barberId,
  }).eq("id", id).eq("barbershop_id", shop.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Turno reprogramado." };
}

export async function createBlock(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const date = String(formData.get("date")), endDate = String(formData.get("end_date") || formData.get("date"));
  const from = String(formData.get("from")), to = String(formData.get("to"));
  const barber = String(formData.get("barber_id") || "");
  if (!dateRe.test(date) || !dateRe.test(endDate) || !timeRe.test(from) || !timeRe.test(to)) return { error: "Completá fecha y horario." };
  const starts = zonedToUtc(date, from, shop.timezone), ends = zonedToUtc(endDate, to, shop.timezone);
  if (ends <= starts) return { error: "El fin debe ser posterior al inicio." };
  const { error } = await supabase.from("time_off").insert({
    barbershop_id: shop.id, barber_id: barber || null, starts_at: starts.toISOString(), ends_at: ends.toISOString(),
    reason: String(formData.get("reason") || "").slice(0, 120) || null,
  });
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Horario bloqueado." };
}

export async function deleteBlock(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  await supabase.from("time_off").delete().eq("id", String(formData.get("id"))).eq("barbershop_id", shop.id);
  revalidatePath("/dashboard", "layout");
}
