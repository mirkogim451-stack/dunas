"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireShopAdmin } from "@/lib/session";
import { friendlyError } from "@/lib/utils";
import type { FormState } from "@/components/ui/form-message";

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const profile = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "Enlace inválido"),
  tagline: opt(120), description: opt(1200), address: opt(160), city: opt(80), maps_query: opt(200),
  phone: opt(30), whatsapp: opt(30), instagram: opt(60), email: opt(120),
  logo_url: opt(500), cover_url: opt(500),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
  theme: z.enum(["light", "dark"]),
  heading_font: z.enum(["sans", "serif"]),
  google_rating: z.string().trim().optional().transform((v) => (v ? Number(v.replace(",", ".")) : null))
    .refine((v) => v === null || (v >= 1 && v <= 5), "La calificación de Google va de 1 a 5"),
  google_reviews_count: z.string().trim().optional().transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Cantidad de reseñas inválida"),
  google_maps_url: z.string().trim().max(600).optional().transform((v) => v || null)
    .refine((v) => v === null || v.startsWith("https://"), "El link de Google Maps debe empezar con https://"),
});

const RESERVED = ["login", "registro", "signup", "dashboard", "admin", "api", "reserva", "cuenta", "auth", "precios", "planes", "soporte", "legal", "terminos", "privacidad", "www", "app", "static", "_next", "onboarding"];

export async function saveProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const parsed = profile.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (RESERVED.includes(parsed.data.slug)) return { error: "Ese enlace está reservado." };
  const { error } = await supabase.from("barbershops").update(parsed.data).eq("id", shop.id);
  if (error) return { error: error.message.includes("barbershops_slug_key") ? "Ese enlace ya está en uso." : friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Datos guardados." };
}

const policies = z.object({
  slot_interval_min: z.coerce.number().refine((v) => [5, 10, 15, 20, 30, 60].includes(v)),
  min_notice_min: z.coerce.number().int().min(0).max(10080),
  booking_window_days: z.coerce.number().int().min(1).max(365),
  cancellation_hours: z.coerce.number().int().min(0).max(168),
  cancellation_policy: opt(600),
  deposit_percent: z.coerce.number().int().min(0).max(100),
  timezone: z.string().min(3).max(60),
});

export async function savePolicies(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const parsed = policies.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisá los valores ingresados." };
  try { new Intl.DateTimeFormat("es", { timeZone: parsed.data.timezone }); } catch { return { error: "Zona horaria inválida." }; }
  const methods = formData.getAll("payment_methods").map(String).filter((m) => ["efectivo", "transferencia", "debito", "credito", "mercadopago"].includes(m));
  const deposit_required = formData.get("deposit_required") === "on" && parsed.data.deposit_percent > 0;
  const { error } = await supabase.from("barbershops").update({ ...parsed.data, deposit_required, payment_methods: methods }).eq("id", shop.id);
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Políticas guardadas." };
}

const time = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveHours(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, shop } = await requireShopAdmin();
  const rows: { barbershop_id: string; weekday: number; open_time: string; close_time: string }[] = [];
  for (let d = 0; d < 7; d++) {
    if (formData.get(`open_${d}`) !== "on") continue;
    for (const k of ["a", "b"]) {
      const s = String(formData.get(`start_${d}_${k}`) ?? ""), e = String(formData.get(`end_${d}_${k}`) ?? "");
      if (!s && !e) continue;
      if (!time.test(s) || !time.test(e) || e <= s) return { error: "Revisá los horarios: el cierre debe ser posterior a la apertura." };
      rows.push({ barbershop_id: shop.id, weekday: d, open_time: s, close_time: e });
    }
  }
  await supabase.from("business_hours").delete().eq("barbershop_id", shop.id);
  if (rows.length) {
    const { error } = await supabase.from("business_hours").insert(rows);
    if (error) return { error: friendlyError(error.message) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Horarios guardados." };
}

export async function addGalleryImage(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  const url = String(formData.get("url") ?? "");
  if (!url.startsWith("https://")) return;
  await supabase.from("gallery_images").insert({ barbershop_id: shop.id, url, caption: String(formData.get("caption") ?? "").slice(0, 120) || null });
  revalidatePath("/", "layout");
}

export async function removeGalleryImage(formData: FormData) {
  const { supabase, shop } = await requireShopAdmin();
  await supabase.from("gallery_images").delete().eq("id", String(formData.get("id"))).eq("barbershop_id", shop.id);
  revalidatePath("/", "layout");
}
