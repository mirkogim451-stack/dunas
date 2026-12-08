import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function formatMoney(value: number | string, currency = "ARS") {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value));
}

export function formatTime(iso: string | Date, timeZone: string) {
  return new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(iso));
}

export function formatDate(iso: string | Date, timeZone: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone, ...opts }).format(new Date(iso));
}

/** Fecha local (YYYY-MM-DD) de un instante en una zona horaria. */
export function localDateKey(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Desplazamiento (minutos) de una zona horaria en un instante dado. */
function tzOffsetMinutes(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - at.getTime()) / 60000;
}

/** Convierte fecha (YYYY-MM-DD) + hora (HH:MM) locales de la barbería a un instante UTC. */
export function zonedToUtc(date: string, time: string, timeZone: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const offset = tzOffsetMinutes(guess, timeZone);
  return new Date(guess.getTime() - offset * 60000);
}

export function addDays(dateKey: string, days: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const ERRORS: Record<string, string> = {
  SHOP_NOT_FOUND: "No encontramos esta barbería.",
  SERVICE_NOT_FOUND: "El servicio ya no está disponible.",
  BARBER_NOT_FOUND: "El barbero no existe.",
  SLOT_UNAVAILABLE: "Ese horario acaba de ocuparse. Elegí otro.",
  INVALID_NAME: "Ingresá un nombre válido.",
  INVALID_PHONE: "Ingresá un teléfono válido (con código de área).",
  INVALID_EMAIL: "El email no es válido.",
  INVALID_DATE: "La fecha no es válida.",
  TOO_MANY_ACTIVE_BOOKINGS: "Ya tenés 3 turnos activos en esta barbería.",
  BOOKING_NOT_FOUND: "No encontramos una reserva con ese código y teléfono.",
  CANNOT_MODIFY: "Esta reserva ya no se puede modificar según la política de cancelación.",
  SLUG_TAKEN: "Ese enlace ya está en uso.",
  SLUG_RESERVED: "Ese enlace está reservado. Probá con otro.",
  TOO_MANY_SHOPS: "Alcanzaste el máximo de barberías por cuenta.",
  NOT_AUTHENTICATED: "Tenés que iniciar sesión.",
  FORBIDDEN: "No tenés permisos para esta acción.",
};

export function friendlyError(message?: string | null) {
  if (!message) return "Ocurrió un error inesperado.";
  const key = Object.keys(ERRORS).find((k) => message.includes(k));
  if (key) return ERRORS[key];
  if (message.includes("bookings_no_overlap")) return ERRORS.SLOT_UNAVAILABLE;
  if (message.includes("duplicate key")) return "Ese dato ya existe.";
  return "Ocurrió un error. Intentá de nuevo.";
}

export function slugify(input: string) {
  return input
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}
