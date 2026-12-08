"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Field, Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { addDays, cn, formatDate, formatMoney, formatTime, localDateKey, WEEKDAYS_SHORT, weekdayOf } from "@/lib/utils";
import { STATUS_LABEL, type BookingStatus } from "@/lib/types";
import { getSlots } from "@/app/[slug]/reservar/actions";
import { cancelBookingPublic, lookupBooking, rescheduleBookingPublic, type ManagedBooking } from "./actions";

export function ManageBooking({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState("");
  const [booking, setBooking] = useState<ManagedBooking | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"view" | "reschedule">("view");
  const [day, setDay] = useState<string | null>(null);
  const [slots, setSlots] = useState<{ slot: string }[] | null>(null);

  const run = (fn: () => Promise<{ error?: string; booking?: ManagedBooking }>, ok?: string) => start(async () => {
    setError(""); setMsg("");
    const r = await fn();
    if (r.error) return setError(r.error);
    if (r.booking) setBooking(r.booking);
    if (ok) setMsg(ok);
    setMode("view");
  });

  if (!booking) {
    return (
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => lookupBooking(code.trim(), phone.trim())); }}>
        <Field label="Código de reserva"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required className="font-mono tracking-widest" maxLength={12} /></Field>
        <Field label="Teléfono"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
        {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">{error}</p>}
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Buscando…" : "Buscar reserva"}</Button>
      </form>
    );
  }

  const tz = booking.timezone;
  const today = localDateKey(new Date(), tz);
  const pickDay = (d: string) => {
    setDay(d); setSlots(null);
    getSlots(booking.shop_slug, booking.service_id, booking.barber_id, d).then((r) => setSlots(r.slots));
  };

  return (
    <div className="animate-in space-y-6">
      <div className="rounded-2xl border border-line p-5">
        <div className="flex items-center justify-between">
          <p className="font-mono text-sm tracking-widest text-ink/50">{booking.code}</p>
          <Badge tone={booking.status === "cancelled" ? "neutral" : booking.status === "pending" ? "amber" : "dark"}>{STATUS_LABEL[booking.status as BookingStatus]}</Badge>
        </div>
        <p className="mt-3 text-xl font-semibold tracking-tight">{booking.shop_name}</p>
        <p className="mt-1 text-ink/60 first-letter:uppercase">{formatDate(booking.starts_at, tz)} · {formatTime(booking.starts_at, tz)}</p>
        <p className="text-ink/60">{booking.service_name} con {booking.barber_name} · {formatMoney(booking.price, booking.currency)}</p>
        {booking.shop_address && <p className="mt-1 text-sm text-ink/45">{booking.shop_address}</p>}
      </div>
      {msg && <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-700">{msg}</p>}
      {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">{error}</p>}

      {booking.can_modify && mode === "view" && (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" size="lg" onClick={() => setMode("reschedule")}>Reprogramar</Button>
          <Button variant="danger" size="lg" disabled={pending}
            onClick={() => { if (confirm("¿Cancelar este turno?")) run(() => cancelBookingPublic(booking.code, phone), "Tu turno fue cancelado."); }}>
            Cancelar turno
          </Button>
        </div>
      )}
      {!booking.can_modify && booking.status !== "cancelled" && booking.status !== "completed" && (
        <p className="text-sm text-ink/50">Ya no se puede modificar online (límite: {booking.cancellation_hours} h antes). Contactá a la barbería.</p>
      )}

      {mode === "reschedule" && (
        <div>
          <p className="mb-3 text-sm font-medium">Elegí una nueva fecha</p>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {Array.from({ length: 21 }, (_, i) => addDays(today, i)).map((d) => (
              <button key={d} onClick={() => pickDay(d)} className={cn("flex w-14 shrink-0 flex-col items-center rounded-xl border py-2", day === d ? "border-ink bg-ink text-white" : "border-line")}>
                <span className="text-[11px] opacity-60">{WEEKDAYS_SHORT[weekdayOf(d)]}</span><span className="font-semibold">{Number(d.slice(8))}</span>
              </button>
            ))}
          </div>
          {day && (
            slots === null ? <p className="mt-3 text-sm text-ink/45">Buscando horarios…</p> :
            slots.length === 0 ? <p className="mt-3 text-sm text-ink/45">No hay horarios ese día con {booking.barber_name}.</p> : (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {slots.map((s) => (
                  <button key={s.slot} disabled={pending} onClick={() => run(() => rescheduleBookingPublic(booking.code, phone, s.slot), "Turno reprogramado.")}
                    className="h-11 rounded-xl border border-line font-mono text-sm hover:border-ink">{formatTime(s.slot, tz)}</button>
                ))}
              </div>
            )
          )}
          <button onClick={() => setMode("view")} className="mt-4 text-sm text-ink/50">Volver</button>
        </div>
      )}
      <Link href={`/${booking.shop_slug}/reservar`} className="block text-center text-sm font-medium underline-offset-4 hover:underline">Reservar otro turno</Link>
    </div>
  );
}
