"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/utils";
import { ACTIVE_SHOP_COOKIE, requireUser } from "@/lib/session";
import type { FormState } from "@/components/ui/form-message";

const schema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre de la barbería").max(80),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "El enlace solo puede tener letras, números y guiones (3 a 40 caracteres)"),
});

export async function createShop(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: slug, error } = await supabase.rpc("create_barbershop", { p_name: parsed.data.name, p_slug: parsed.data.slug });
  if (error) return { error: friendlyError(error.message) };
  const { data: shop } = await supabase.from("barbershops").select("id").eq("slug", slug).single();
  if (shop) (await cookies()).set(ACTIVE_SHOP_COOKIE, shop.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard?welcome=1");
}
