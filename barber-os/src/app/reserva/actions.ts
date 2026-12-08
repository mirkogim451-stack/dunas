"use server";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/utils";
import { notifyWaitlistPublic } from "@/lib/integrations/waitlist-public";

export type ManagedBooking = {
  code: string; status: string; starts_at: string; ends_at: string; price: number; service_id: string; service_name: string;
  duration_min: number; barber_id: string; barber_name: string; customer_name: string; shop_name: string; shop_slug: string;
  shop_address: string | null; timezone: string; currency: string; cancellation_hours: number; cancellation_policy: string | null; can_modify: boolean;
};

export async function lookupBooking(code: string, phone: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_booking", { p_code: code.slice(0, 12), p_phone: phone.slice(0, 25) });
  if (error) return { error: friendlyError(error.message) };
  return { booking: data as ManagedBooking };
}

export async function cancelBookingPublic(code: string, phone: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_code: code, p_phone: phone });
  if (error) return { error: friendlyError(error.message) };
  await notifyWaitlistPublic(code);
  return lookupBooking(code, phone);
}

export async function rescheduleBookingPublic(code: string, phone: string, startsAt: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reschedule_booking", { p_code: code, p_phone: phone, p_new_start: startsAt });
  if (error) return { error: friendlyError(error.message) };
  return lookupBooking(code, phone);
}
