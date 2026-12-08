"use client";
import { useState } from "react";
import { Phone, Mail, StickyNote, X } from "lucide-react";
import { cn, formatTime, formatMoney } from "@/lib/utils";
import { STATUS_LABEL, type BookingStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { updateBookingStatus } from "./actions";
import { RescheduleForm } from "./forms";

export type ChipBooking = {
  id: string; code: string; starts_at: string; ends_at: string; status: BookingStatus; price: number; source: string; notes: string | null;
  barber_id: string; service: string; barber: string; customer: string; phone: string; email: string | null; no_shows: number;
};

const tone: Record<BookingStatus, string> = {
  pending: "bg-amber-50 border-amber-200 text-amber-900",
  confirmed: "bg-ink text-white border-ink",
  completed: "bg-emerald-50 border-emerald-200 text-emerald-900",
  cancelled: "bg-mist border-line text-ink/40 line-through",
  no_show: "bg-red-50 border-red-200 text-red-800",
};

export function BookingChip({ b, tz, currency, barbers, style, compact, localDate }: {
  b: ChipBooking; tz: string; currency: string; barbers: { id: string; name: string }[];
  style?: React.CSSProperties; compact?: boolean; localDate: string;
}) {
  const [open, setOpen] = useState(false);
  const t = formatTime(b.starts_at, tz);
  return (
    <>
      <button onClick={() => setOpen(true)} style={style}
        className={cn("w-full overflow-hidden rounded-lg border px-2 py-1 text-left text-xs transition-transform hover:scale-[1.01]", tone[b.status], style && "absolute")}>
        <span className="font-mono tabular-nums opacity-70">{t}</span> <span className="font-medium">{b.customer}</span>
        {!compact && <span className="block truncate opacity-70">{b.service}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink/25 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="animate-in relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
            <button aria-label="Cerrar" onClick={() => setOpen(false)} className="absolute top-4 right-4 rounded-full p-2 hover:bg-mist"><X className="size-4" /></button>
            <p className="text-xs text-ink/45">Código <span className="font-mono">{b.code}</span> · {b.source === "online" ? "Reserva online" : "Carga manual"}</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">{b.customer}</h2>
            <p className="mt-1 text-sm text-ink/60">{b.service} con {b.barber} · {t}–{formatTime(b.ends_at, tz)} · {formatMoney(b.price, currency)}</p>
            <div className="mt-4 space-y-1.5 text-sm">
              <a className="flex items-center gap-2 text-ink/70 hover:text-ink" href={`tel:${b.phone}`}><Phone className="size-3.5" />{b.phone}</a>
              <a className="flex items-center gap-2 text-ink/70 hover:text-ink" href={`https://wa.me/${b.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">↗ Abrir WhatsApp</a>
              {b.email && <a className="flex items-center gap-2 text-ink/70 hover:text-ink" href={`mailto:${b.email}`}><Mail className="size-3.5" />{b.email}</a>}
              {b.notes && <p className="flex items-start gap-2 text-ink/70"><StickyNote className="mt-0.5 size-3.5" />{b.notes}</p>}
              {b.no_shows > 0 && <p className="text-red-600">⚠ {b.no_shows} ausencia(s) registradas</p>}
            </div>

            <p className="mt-6 mb-2 text-[13px] font-medium">Estado: {STATUS_LABEL[b.status]}</p>
            <div className="flex flex-wrap gap-2">
              {(["confirmed", "completed", "no_show", "cancelled"] as BookingStatus[]).filter((s) => s !== b.status).map((s) => (
                <form key={s} action={async (fd) => { await updateBookingStatus(fd); setOpen(false); }}>
                  <input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value={s} />
                  <Button size="sm" variant={s === "cancelled" ? "danger" : s === "completed" ? "primary" : "secondary"}>
                    {s === "confirmed" ? "Confirmar" : s === "completed" ? "Marcar completado" : s === "no_show" ? "No asistió" : "Cancelar turno"}
                  </Button>
                </form>
              ))}
            </div>
            {(b.status === "confirmed" || b.status === "pending") && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="mb-3 text-[13px] font-medium">Reprogramar</p>
                <RescheduleForm id={b.id} date={localDate} time={t} barberId={b.barber_id} barbers={barbers} />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
