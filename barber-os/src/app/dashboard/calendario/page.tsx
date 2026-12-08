import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireShop } from "@/lib/session";
import { bookingsBetween, type BookingRow } from "@/lib/bookings";
import { PageHeader, Card } from "@/components/ui/card";
import { ModalTrigger } from "@/components/ui/modal";

import { addDays, cn, formatDate, localDateKey, weekdayOf, WEEKDAYS_SHORT, zonedToUtc, formatTime } from "@/lib/utils";
import { BookingChip, type ChipBooking } from "./booking-chip";
import { BlockForm, NewBookingForm } from "./forms";
import { deleteBlock } from "./actions";

export const metadata = { title: "Calendario" };

type View = "dia" | "semana" | "mes";
const HOUR_PX = 64;

function toChip(b: BookingRow): ChipBooking {
  return {
    id: b.id, code: b.code, starts_at: b.starts_at, ends_at: b.ends_at, status: b.status, price: Number(b.price), source: b.source,
    notes: b.notes, barber_id: b.barber_id, service: b.services?.name ?? "", barber: b.barbers?.name ?? "",
    customer: b.customers?.name ?? "", phone: b.customers?.phone ?? "", email: b.customers?.email ?? null, no_shows: b.customers?.no_show_count ?? 0,
  };
}

export default async function CalendarPage({ searchParams }: PageProps<"/dashboard/calendario">) {
  const { supabase, shop, role } = await requireShop();
  const sp = await searchParams;
  const tz = shop.timezone;
  const today = localDateKey(new Date(), tz);
  const view: View = sp.vista === "semana" || sp.vista === "mes" ? sp.vista : "dia";
  const date = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;
  const barberFilter = typeof sp.barbero === "string" ? sp.barbero : "";

  // Rango visible
  let start = date, days = 1;
  if (view === "semana") { start = addDays(date, -((weekdayOf(date) + 6) % 7)); days = 7; }
  if (view === "mes") {
    const first = date.slice(0, 8) + "01";
    start = addDays(first, -((weekdayOf(first) + 6) % 7)); days = 42;
  }
  const end = addDays(start, days);

  const [bookings, { data: barbersAll }, { data: services }, { data: links }, { data: hours }, { data: blocks }] = await Promise.all([
    bookingsBetween(supabase, shop.id, zonedToUtc(start, "00:00", tz), zonedToUtc(end, "00:00", tz)),
    supabase.from("barbers").select("id, name").eq("barbershop_id", shop.id).eq("active", true).order("sort"),
    supabase.from("services").select("id, name, duration_min").eq("barbershop_id", shop.id).eq("active", true).order("sort"),
    supabase.from("barber_services").select("barber_id, service_id").eq("barbershop_id", shop.id),
    supabase.from("business_hours").select("weekday, open_time, close_time").eq("barbershop_id", shop.id),
    supabase.from("time_off").select("id, barber_id, starts_at, ends_at, reason").eq("barbershop_id", shop.id)
      .lt("starts_at", zonedToUtc(end, "00:00", tz).toISOString()).gt("ends_at", zonedToUtc(start, "00:00", tz).toISOString()),
  ]);
  const barbers = barbersAll ?? [];
  const visibleBarbers = barberFilter ? barbers.filter((b) => b.id === barberFilter) : barbers;
  const list = bookings.filter((b) => !barberFilter || b.barber_id === barberFilter);
  const dayKey = (iso: string) => localDateKey(new Date(iso), tz);

  const shift = view === "dia" ? 1 : view === "semana" ? 7 : 0;
  const prev = view === "mes" ? (() => { const [y, m] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10); })() : addDays(date, -shift);
  const next = view === "mes" ? (() => { const [y, m] = date.split("-").map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); })() : addDays(date, shift);
  const href = (p: Partial<{ vista: View; fecha: string; barbero: string }>) => {
    const q = new URLSearchParams({ vista: p.vista ?? view, fecha: p.fecha ?? date });
    const bf = p.barbero ?? barberFilter; if (bf) q.set("barbero", bf);
    return `/dashboard/calendario?${q}`;
  };

  // Rango horario de la vista diaria según horario del local
  const todays = (hours ?? []).filter((h) => h.weekday === weekdayOf(date));
  const minH = todays.length ? Math.min(...todays.map((h) => Number(h.open_time.slice(0, 2)))) : 9;
  const maxH = todays.length ? Math.max(...todays.map((h) => Math.ceil(Number(h.close_time.slice(0, 2)) + Number(h.close_time.slice(3, 5)) / 60))) : 21;
  const dayStartMs = zonedToUtc(date, `${String(minH).padStart(2, "0")}:00`, tz).getTime();
  const pos = (startIso: string, endIso: string) => {
    const top = ((new Date(startIso).getTime() - dayStartMs) / 3600000) * HOUR_PX;
    const height = Math.max(22, ((new Date(endIso).getTime() - new Date(startIso).getTime()) / 3600000) * HOUR_PX - 2);
    return { top, height };
  };

  const title = view === "mes"
    ? formatDate(zonedToUtc(date, "12:00", tz), tz, { weekday: undefined, day: undefined, month: "long", year: "numeric" })
    : view === "semana" ? `Semana del ${formatDate(zonedToUtc(start, "12:00", tz), tz, { weekday: undefined })}`
    : formatDate(zonedToUtc(date, "12:00", tz), tz);

  return (
    <div className="animate-in">
      <PageHeader title="Calendario" description={title} action={
        <div className="flex gap-2">
          {role !== "barber" && (
            <ModalTrigger label="Bloquear horario" title="Bloquear horario" size="md">
              <BlockForm barbers={barbers} date={date} />
            </ModalTrigger>
          )}
          <ModalTrigger label="Nuevo turno" title="Nuevo turno" variant="primary" size="md" defaultOpen={sp.nuevo === "1"}>
            <NewBookingForm services={services ?? []} barbers={barbers} date={date} links={links ?? []} />
          </ModalTrigger>
        </div>
      } />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-line bg-white p-0.5 text-sm">
          {(["dia", "semana", "mes"] as View[]).map((v) => (
            <Link key={v} href={href({ vista: v })} className={cn("rounded-full px-3.5 py-1.5", v === view ? "bg-ink text-white" : "text-ink/60 hover:text-ink")}>
              {v === "dia" ? "Día" : v === "semana" ? "Semana" : "Mes"}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Link aria-label="Anterior" href={href({ fecha: prev })} className="rounded-full p-2 hover:bg-mist"><ChevronLeft className="size-4" /></Link>
          <Link href={href({ fecha: today })} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm">Hoy</Link>
          <Link aria-label="Siguiente" href={href({ fecha: next })} className="rounded-full p-2 hover:bg-mist"><ChevronRight className="size-4" /></Link>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5 text-sm">
          <Link href={href({ barbero: "" }).replace(/&barbero=[^&]*/, "")} className={cn("rounded-full px-3 py-1.5", !barberFilter ? "bg-ink text-white" : "border border-line bg-white text-ink/60")}>Todos</Link>
          {barbers.map((b) => (
            <Link key={b.id} href={href({ barbero: b.id })} className={cn("rounded-full px-3 py-1.5", barberFilter === b.id ? "bg-ink text-white" : "border border-line bg-white text-ink/60")}>{b.name}</Link>
          ))}
        </div>
      </div>

      {barbers.length === 0 && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Agregá barberos para ver la agenda por profesional.</p>}

      {view === "dia" && (
        <Card className="overflow-x-auto">
          <div className="flex min-w-fit">
            <div className="w-14 shrink-0 border-r border-line pt-10">
              {Array.from({ length: maxH - minH }, (_, i) => (
                <div key={i} style={{ height: HOUR_PX }} className="pr-2 text-right font-mono text-[11px] text-ink/40">{String(minH + i).padStart(2, "0")}:00</div>
              ))}
            </div>
            {visibleBarbers.map((barber) => (
              <div key={barber.id} className="min-w-44 flex-1 border-r border-line last:border-r-0">
                <div className="sticky top-0 h-10 border-b border-line px-3 py-2.5 text-[13px] font-medium">{barber.name}</div>
                <div className="relative" style={{ height: (maxH - minH) * HOUR_PX }}>
                  {Array.from({ length: maxH - minH }, (_, i) => <div key={i} className="border-b border-line/60" style={{ height: HOUR_PX }} />)}
                  {(blocks ?? []).filter((o) => !o.barber_id || o.barber_id === barber.id).map((o) => {
                    const p = pos(o.starts_at, o.ends_at);
                    const top = Math.max(0, p.top), h = Math.min((maxH - minH) * HOUR_PX, p.top + p.height) - top;
                    if (h <= 0) return null;
                    return (
                      <div key={o.id} className="absolute inset-x-1 rounded-lg bg-[repeating-linear-gradient(45deg,#f0f0f1,#f0f0f1_6px,#e8e8ea_6px,#e8e8ea_12px)] px-2 py-1 text-[11px] text-ink/50" style={{ top, height: h }}>
                        {o.reason || "Bloqueado"}
                        {role !== "barber" && <form action={deleteBlock} className="inline"><input type="hidden" name="id" value={o.id} /><button className="ml-1 underline">quitar</button></form>}
                      </div>
                    );
                  })}
                  {list.filter((b) => b.barber_id === barber.id && dayKey(b.starts_at) === date).map((b) => {
                    const p = pos(b.starts_at, b.ends_at);
                    return <BookingChip key={b.id} b={toChip(b)} tz={tz} currency={shop.currency} barbers={barbers} localDate={date}
                      style={{ top: p.top + 1, height: p.height, left: 4, right: 4, width: "auto" }} compact={p.height < 40} />;
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {view === "semana" && (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
            const items = list.filter((b) => dayKey(b.starts_at) === d);
            return (
              <Card key={d} className={cn("min-h-40 p-2.5", d === today && "ring-2 ring-ink")}>
                <Link href={href({ vista: "dia", fecha: d })} className="mb-2 block px-1 text-[13px]">
                  <span className="text-ink/50">{WEEKDAYS_SHORT[weekdayOf(d)]}</span> <span className="font-semibold">{Number(d.slice(8))}</span>
                </Link>
                <div className="space-y-1.5">
                  {items.map((b) => <BookingChip key={b.id} b={toChip(b)} tz={tz} currency={shop.currency} barbers={barbers} localDate={d} />)}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {view === "mes" && (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line text-center text-xs text-ink/45">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="py-2">{WEEKDAYS_SHORT[d]}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((d) => {
              const items = list.filter((b) => dayKey(b.starts_at) === d && b.status !== "cancelled");
              const inMonth = d.slice(0, 7) === date.slice(0, 7);
              return (
                <Link key={d} href={href({ vista: "dia", fecha: d })}
                  className={cn("min-h-20 border-r border-b border-line p-2 text-left hover:bg-mist sm:min-h-24", !inMonth && "bg-mist/50 text-ink/30")}>
                  <span className={cn("inline-grid size-6 place-items-center rounded-full text-xs", d === today && "bg-ink text-white")}>{Number(d.slice(8))}</span>
                  {items.length > 0 && (
                    <>
                      <p className="mt-1 text-xs font-medium sm:hidden">{items.length}</p>
                      <div className="mt-1 hidden space-y-0.5 sm:block">
                        {items.slice(0, 3).map((b) => <p key={b.id} className="truncate text-[11px] text-ink/60"><span className="font-mono">{formatTime(b.starts_at, tz)}</span> {b.customers?.name}</p>)}
                        {items.length > 3 && <p className="text-[11px] text-ink/40">+{items.length - 3} más</p>}
                      </div>
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        </Card>
      )}
      <p className="mt-3 text-xs text-ink/40">Tocá un turno para ver el detalle, cambiar su estado o reprogramarlo.</p>
    </div>
  );
}
