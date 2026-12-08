"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACTIVE_SHOP_COOKIE, requireShop } from "@/lib/session";

export async function switchShop(formData: FormData) {
  const { shops } = await requireShop();
  const id = String(formData.get("shop"));
  if (!shops.some((s) => s.id === id)) return; // solo barberías donde el usuario es miembro
  (await cookies()).set(ACTIVE_SHOP_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}
