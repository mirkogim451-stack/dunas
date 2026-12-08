import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Barber, Barbershop, Service } from "@/lib/types";

/** Datos públicos de una barbería activa (RLS solo expone barberías activas). */
export const getPublicShop = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: shop } = await supabase.from("barbershops").select("*").eq("slug", slug.toLowerCase()).eq("status", "active").maybeSingle();
  if (!shop) return null;
  const [services, barbers, links, hours, gallery, reviews, barberHours] = await Promise.all([
    supabase.from("services").select("*").eq("barbershop_id", shop.id).eq("active", true).order("sort").order("created_at"),
    supabase.from("barbers").select("id, barbershop_id, name, bio, photo_url, specialties, active, sort").eq("barbershop_id", shop.id).eq("active", true).order("sort").order("created_at"),
    supabase.from("barber_services").select("barber_id, service_id").eq("barbershop_id", shop.id),
    supabase.from("business_hours").select("weekday, open_time, close_time").eq("barbershop_id", shop.id),
    supabase.from("gallery_images").select("id, url, caption").eq("barbershop_id", shop.id).order("sort").order("created_at"),
    supabase.from("reviews").select("id, author_name, rating, comment, created_at").eq("barbershop_id", shop.id).eq("visible", true).order("created_at", { ascending: false }).limit(6),
    supabase.from("barber_hours").select("barber_id, weekday").eq("barbershop_id", shop.id),
  ]);
  return {
    shop: shop as Barbershop,
    services: (services.data ?? []) as Service[],
    barbers: (barbers.data ?? []) as Barber[],
    links: links.data ?? [],
    hours: hours.data ?? [],
    gallery: gallery.data ?? [],
    reviews: reviews.data ?? [],
    barberHours: barberHours.data ?? [],
  };
});
