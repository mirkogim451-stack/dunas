"use server";
import { revalidatePath } from "next/cache";
import { requireShopAdmin } from "@/lib/session";
import type { FormState } from "@/components/ui/form-message";

export async function saveCustomerNotes(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const id = String(formData.get("id"));
  const { error } = await supabase.from("customers").update({
    notes: String(formData.get("notes") ?? "").slice(0, 1000) || null,
    preferred_cut: String(formData.get("preferred_cut") ?? "").slice(0, 120) || null,
    email: String(formData.get("email") ?? "").trim().toLowerCase() || null,
  }).eq("id", id).eq("barbershop_id", shop.id);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath(`/dashboard/clientes/${id}`);
  return { ok: true, message: "Guardado." };
}
