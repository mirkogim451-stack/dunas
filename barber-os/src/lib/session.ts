import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Barbershop, Role } from "@/lib/types";

export const ACTIVE_SHOP_COOKIE = "bos_shop";

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getProfile = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return data as { id: string; full_name: string | null; is_super_admin: boolean } | null;
});

/** Barbería activa del usuario + su rol. Redirige al onboarding si todavía no tiene ninguna. */
export const isDemoMode = () => process.env.DEMO_MODE === "1";

export const requireShop = cache(async () => {
  const sessionUser = await getUser();
  const supabase = await createClient();
  if (!sessionUser && isDemoMode()) {
    // Vista previa sin sesión: barbería demo (la base solo deja editar barberías marcadas is_demo).
    const { data: shop } = await supabase.from("barbershops").select("*")
      .eq("slug", process.env.DEMO_SHOP_SLUG || "demo").eq("is_demo", true).maybeSingle();
    if (!shop) redirect("/login");
    return { user: { id: "demo", email: "Vista previa" }, supabase, shop: shop as Barbershop, role: "owner" as Role, shops: [shop as Barbershop], demo: true };
  }
  if (!sessionUser) redirect("/login");
  const user = { id: sessionUser.id, email: sessionUser.email ?? "" };
  const { data: memberships } = await supabase
    .from("memberships")
    .select("role, barbershops(*)")
    .eq("user_id", user.id)
    .order("created_at");
  const list = (memberships ?? [])
    .filter((m) => m.barbershops)
    .map((m) => ({ role: m.role as Role, shop: m.barbershops as unknown as Barbershop }));
  if (list.length === 0) redirect("/onboarding");
  const preferred = (await cookies()).get(ACTIVE_SHOP_COOKIE)?.value;
  const current = list.find((m) => m.shop.id === preferred) ?? list[0];
  return { user, supabase, shop: current.shop, role: current.role, shops: list.map((m) => m.shop), demo: false };
});

/** Para Server Actions: exige rol owner/admin sobre la barbería activa. */
export async function requireShopAdmin() {
  const ctx = await requireShop();
  if (ctx.role === "barber") throw new Error("FORBIDDEN");
  return ctx;
}
