export type Role = "owner" | "admin" | "barber";
export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export interface Barbershop {
  id: string; slug: string; name: string; tagline: string | null; description: string | null;
  address: string | null; city: string | null; maps_query: string | null; phone: string | null;
  whatsapp: string | null; instagram: string | null; email: string | null;
  logo_url: string | null; cover_url: string | null; accent_color: string; theme: "light" | "dark"; heading_font: "sans" | "serif";
  google_rating: number | null; google_reviews_count: number | null; google_maps_url: string | null;
  timezone: string; currency: string;
  slot_interval_min: number; min_notice_min: number; booking_window_days: number;
  cancellation_hours: number; cancellation_policy: string | null;
  deposit_required: boolean; deposit_percent: number; payment_methods: string[];
  plan_id: string; status: "active" | "suspended"; owner_id: string; created_at: string;
}

export interface Service {
  id: string; barbershop_id: string; name: string; description: string | null; category: string | null;
  price: number; duration_min: number; image_url: string | null; active: boolean; sort: number;
}

export interface Barber {
  id: string; barbershop_id: string; name: string; bio: string | null; photo_url: string | null;
  specialties: string[]; active: boolean; sort: number;
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: "Pendiente", confirmed: "Confirmado", completed: "Completado", cancelled: "Cancelado", no_show: "No asistió",
};
