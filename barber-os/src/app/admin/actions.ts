"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/session";

async function requireSuperAdmin() {
  const profile = await getProfile();
  if (!profile?.is_super_admin) throw new Error("FORBIDDEN");
  return createClient();
}

export async function setShopStatus(formData: FormData) {
  const supabase = await requireSuperAdmin();
  const status = z.enum(["active", "suspended"]).parse(formData.get("status"));
  await supabase.from("barbershops").update({ status }).eq("id", z.string().uuid().parse(formData.get("id")));
  revalidatePath("/admin");
}

export async function setShopPlan(formData: FormData) {
  const supabase = await requireSuperAdmin();
  const plan = z.enum(["starter", "pro", "business"]).parse(formData.get("plan"));
  await supabase.from("barbershops").update({ plan_id: plan }).eq("id", z.string().uuid().parse(formData.get("id")));
  revalidatePath("/admin");
}

export async function setPlanPrice(formData: FormData) {
  const supabase = await requireSuperAdmin();
  const price = z.coerce.number().min(0).parse(formData.get("price"));
  await supabase.from("plans").update({ price_monthly: price }).eq("id", z.enum(["starter", "pro", "business"]).parse(formData.get("id")));
  revalidatePath("/admin");
}
