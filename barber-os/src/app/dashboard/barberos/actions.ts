"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireShopAdmin } from "@/lib/session";
import { friendlyError } from "@/lib/utils";
import type { FormState } from "@/components/ui/form-message";

const schema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Ingresá un nombre").max(60),
  bio: z.string().trim().max(300).optional(),
  photo_url: z.string().trim().optional(),
  specialties: z.string().optional(),
  commission_percent: z.coerce.number().min(0).max(100),
});

const time = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveBarber(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, specialties, commission_percent, ...rest } = parsed.data;
  const row = {
    ...rest, bio: rest.bio || null, photo_url: rest.photo_url || null,
    specialties: (specialties ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8),
  };

  // Horario propio (opcional)
  const custom = formData.get("custom_hours") === "on";
  const hours: { weekday: number; start_time: string; end_time: string }[] = [];
  if (custom) {
    for (let d = 0; d < 7; d++) {
      if (formData.get(`day_${d}`) !== "on") continue;
      const st = String(formData.get(`start_${d}`)), et = String(formData.get(`end_${d}`));
      if (!time.test(st) || !time.test(et) || et <= st) return { error: "Revisá los horarios: la salida debe ser posterior a la entrada." };
      hours.push({ weekday: d, start_time: st, end_time: et });
    }
    if (hours.length === 0) return { error: "Marcá al menos un día de trabajo o desactivá el horario propio." };
  }

  let barberId = id;
  if (id) {
    const { error } = await supabase.from("barbers").update(row).eq("id", id).eq("barbershop_id", shop.id);
    if (error) return { error: friendlyError(error.message) };
  } else {
    const { data, error } = await supabase.from("barbers").insert({ ...row, barbershop_id: shop.id }).select("id").single();
    if (error) return { error: friendlyError(error.message) };
    barberId = data.id;
  }

  const { error: cErr } = await supabase.from("barber_commissions")
    .upsert({ barber_id: barberId!, barbershop_id: shop.id, commission_percent });
  if (cErr) return { error: friendlyError(cErr.message) };

  await supabase.from("barber_hours").delete().eq("barber_id", barberId!).eq("barbershop_id", shop.id);
  if (hours.length) {
    const { error } = await supabase.from("barber_hours").insert(hours.map((h) => ({ ...h, barber_id: barberId!, barbershop_id: shop.id })));
    if (error) return { error: friendlyError(error.message) };
  }

  const serviceIds = formData.getAll("services").map(String);
  await supabase.from("barber_services").delete().eq("barber_id", barberId!).eq("barbershop_id", shop.id);
  if (serviceIds.length) {
    const { error } = await supabase.from("barber_services").insert(serviceIds.map((service_id) => ({ service_id, barber_id: barberId!, barbershop_id: shop.id })));
    if (error) return { error: friendlyError(error.message) };
  }
  revalidatePath("/dashboard/barberos");
  return { ok: true, message: "Barbero guardado." };
}

export async function toggleBarber(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  await supabase.from("barbers").update({ active: formData.get("active") === "true" })
    .eq("id", String(formData.get("id"))).eq("barbershop_id", shop.id);
  revalidatePath("/dashboard/barberos");
}
