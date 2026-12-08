"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireShopAdmin } from "@/lib/session";
import { friendlyError } from "@/lib/utils";
import type { FormState } from "@/components/ui/form-message";

const schema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Ingresá un nombre").max(80),
  description: z.string().trim().max(400).optional(),
  category: z.string().trim().max(40).optional(),
  price: z.coerce.number().min(0, "Precio inválido"),
  duration_min: z.coerce.number().int().min(5, "Mínimo 5 minutos").max(480),
  image_url: z.string().trim().optional(),
});

export async function saveService(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...rest } = parsed.data;
  const row = { ...rest, description: rest.description || null, category: rest.category || null, image_url: rest.image_url || null };
  const barberIds = formData.getAll("barbers").map(String);

  let serviceId = id;
  if (id) {
    const { error } = await supabase.from("services").update(row).eq("id", id).eq("barbershop_id", shop.id);
    if (error) return { error: friendlyError(error.message) };
  } else {
    const { data, error } = await supabase.from("services").insert({ ...row, barbershop_id: shop.id }).select("id").single();
    if (error) return { error: friendlyError(error.message) };
    serviceId = data.id;
  }
  // Barberos habilitados para este servicio.
  await supabase.from("barber_services").delete().eq("service_id", serviceId!).eq("barbershop_id", shop.id);
  if (barberIds.length) {
    const { error } = await supabase.from("barber_services").insert(
      barberIds.map((barber_id) => ({ barber_id, service_id: serviceId!, barbershop_id: shop.id })));
    if (error) return { error: friendlyError(error.message) };
  }
  revalidatePath("/dashboard/servicios");
  return { ok: true, message: "Servicio guardado." };
}

export async function toggleService(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  await supabase.from("services").update({ active: formData.get("active") === "true" })
    .eq("id", String(formData.get("id"))).eq("barbershop_id", shop.id);
  revalidatePath("/dashboard/servicios");
}

export async function deleteService(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  const id = String(formData.get("id"));
  const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("service_id", id);
  if ((count ?? 0) > 0) {
    // Tiene historial: se desactiva para no romper reportes.
    await supabase.from("services").update({ active: false }).eq("id", id).eq("barbershop_id", shop.id);
  } else {
    await supabase.from("services").delete().eq("id", id).eq("barbershop_id", shop.id);
  }
  revalidatePath("/dashboard/servicios");
}
