import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookingStatus } from "@/lib/types";

export interface BookingRow {
  id: string; code: string; starts_at: string; ends_at: string; status: BookingStatus; price: number;
  source: string; notes: string | null; deposit_amount: number; deposit_status: string;
  barber_id: string; service_id: string; customer_id: string;
  services: { name: string; duration_min: number } | null;
  barbers: { name: string } | null;
  customers: { name: string; phone: string; email: string | null; no_show_count: number } | null;
}

export const BOOKING_SELECT =
  "id, code, starts_at, ends_at, status, price, source, notes, deposit_amount, deposit_status, barber_id, service_id, customer_id, services(name, duration_min), barbers(name), customers(name, phone, email, no_show_count)";

export async function bookingsBetween(supabase: SupabaseClient, shopId: string, from: Date, to: Date) {
  const { data, error } = await supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("barbershop_id", shopId)
    .gte("starts_at", from.toISOString())
    .lt("starts_at", to.toISOString())
    .order("starts_at");
  if (error) throw error;
  return (data ?? []) as unknown as BookingRow[];
}

export const ACTIVE: BookingStatus[] = ["pending", "confirmed"];
export const BILLABLE: BookingStatus[] = ["completed"];
