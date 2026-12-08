"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Users } from "lucide-react";
import { addDays, cn, formatDate, formatMoney, formatTime, weekdayOf, WEEKDAYS_SHORT, zonedToUtc } from "@/lib/utils";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { Barber, Service } from "@/lib/types";
import { book, getSlots, joinWaitlist, type BookingResult } from "./actions";

type Shop = {
  slug: string; name: string; logo_url: string | null; timezone: string; currency: string;
  windowDays: number; cancellationHours: number; cancellationPolicy: string | null; address: string | null;
};
type Props = {
  shop: Shop; services: Service[]; barbers: Barber[]; links: { barber_id: string; service_id: string }[];
  openWeekdays: number[]; today: string; initialService?: string;
};

const STEPS = ["Servicio", "Barbero", "Fecha", "Horario", "Tus datos", "Confirmar"];
const ANY = "any";

export function BookingFlow({ shop, services, barbers, links, openWeekdays, today, initialService }: Props) {
  const preset = services.find((s) => s.id === initialService);
  const [step, setStep] = useState(preset ? 1 : 0);
  const [serviceId, setServiceId] = useState<string | null>(preset?.id ?? null);
  const [barberId, setBarberId] = useState<string | null>(null); // null = aún no elegido, ANY = cualquiera
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<{ slot: string; barber_id: string } | null>(null);
  const [slots, setSlots] = useState<{ slot: string; barber_id: string }[] | null>(null);
  const [slotError, setSlotError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "" });
  const [result, setResult] = useState<BookingResult | null>(null);
  const [pending, start] = useTransition();

  const service = services.find((s) => s.id === serviceId);
  const eligibleBarbers = useMemo(
    () => barbers.filter((b) => links.some((l) => l.barber_id === b.id && l.service_id === serviceId)),
    [barbers, links, serviceId],
  );
  const chosenBarber = barbers.find((b) => b.id === (slot?.barber_id ?? barberId));
  const days = useMemo(() => Array.from({ length: Math.min(shop.windowDays + 1, 60) }, (_, i) => addDays(today, i)), [today, shop.windowDays]);

  // Cargar horarios disponibles reales al elegir fecha
  useEffect(() => {
    if (step !== 3 || !serviceId || !day) return;
    let cancelled = false;
    getSlots(shop.slug, serviceId, barberId === ANY ? null : barberId, day).then((r) => {
      if (cancelled) return;
      setSlotError(r.error ?? "");
      // Con "cualquiera", un horario aparece una vez aunque haya varios barberos libres.
      const unique = new Map<string, { slot: string; barber_id: string }>();
      r.slots.forEach((s) => { if (!unique.has(s.slot)) unique.set(s.slot, s); });
      setSlots([...unique.values()]);
    });
    return () => { cancelled = true; };
  }, [step, serviceId, barberId, day, shop.slug]);

  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  function confirm() {
    if (!serviceId || !slot) return;
    start(async () => {
      const r = await book({
        slug: shop.slug, serviceId, barberId: barberId === ANY ? null : barberId, startsAt: slot.slot,
        name: form.name, phone: form.phone, email: form.email, notes: form.notes,
      });
      setResult(r);
      if (!r.ok && r.error.includes("ocuparse")) { setSlot(null); setSlots(null); go(3); }
    });
  }

  if (result?.ok && slot && service) {
    return <Success shop={shop} code={result.code} when={slot.slot} service={service.name} barber={chosenBarber?.name ?? ""} email={result.email} deposit={result.deposit} status={result.status} />;
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4">
          {step > 0 ? (
            <button aria-label="Volver" onClick={() => go(step - 1)} className="-ml-2 rounded-full p-2 hover:bg-mist"><ArrowLeft className="size-5" /></button>
          ) : (
            <Link aria-label="Volver a la barbería" href={`/${shop.slug}`} className="-ml-2 rounded-full p-2 hover:bg-mist"><ArrowLeft className="size-5" /></Link>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-ink/50">{shop.name}</p>
            <p className="shop-heading font-semibold tracking-tight">{STEPS[step]}</p>
          </div>
          <span className="text-xs tabular-nums text-ink/40">{step + 1}/{STEPS.length}</span>
        </div>
        <div className="h-0.5 bg-mist"><div className="h-full bg-accent transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      </header>

      <main key={step} className="animate-in mx-auto w-full max-w-xl flex-1 px-5 py-6 pb-32">
        {/* 1. Servicio */}
        {step === 0 && (
          services.length === 0 ? <p className="text-ink/50">Esta barbería todavía no habilitó reservas online.</p> : (
            <div className="space-y-2">
              {services.map((s) => (
                <Option key={s.id} selected={serviceId === s.id}
                  onClick={() => { setServiceId(s.id); setBarberId(null); setDay(null); setSlot(null); go(1); }}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{s.name}</p>
                    <p className="text-sm text-ink/50">{s.duration_min} min{s.description ? ` · ${s.description}` : ""}</p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatMoney(s.price, shop.currency)}</p>
                </Option>
              ))}
            </div>
          )
        )}

        {/* 2. Barbero */}
        {step === 1 && (
          <div className="space-y-2">
            {eligibleBarbers.length > 1 && (
              <Option selected={barberId === ANY} onClick={() => { setBarberId(ANY); setSlot(null); go(2); }}>
                <span className="grid size-11 place-items-center rounded-full bg-mist"><Users className="size-5 text-ink/60" /></span>
                <div className="flex-1"><p className="font-medium">Cualquiera disponible</p><p className="text-sm text-ink/50">Más horarios para elegir</p></div>
              </Option>
            )}
            {eligibleBarbers.map((b) => (
              <Option key={b.id} selected={barberId === b.id} onClick={() => { setBarberId(b.id); setSlot(null); go(2); }}>
                {b.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.photo_url} alt="" className="size-11 rounded-full object-cover" />
                ) : <span className="grid size-11 place-items-center rounded-full bg-mist font-semibold">{b.name.slice(0, 1)}</span>}
                <div className="flex-1"><p className="font-medium">{b.name}</p>{b.specialties.length > 0 && <p className="text-sm text-ink/50">{b.specialties.join(" · ")}</p>}</div>
              </Option>
            ))}
          </div>
        )}

        {/* 3. Fecha */}
        {step === 2 && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {days.map((d) => {
              const closed = !openWeekdays.includes(weekdayOf(d));
              return (
                <button key={d} disabled={closed} onClick={() => { setDay(d); setSlot(null); setSlots(null); go(3); }}
                  className={cn("flex flex-col items-center rounded-2xl border py-3 transition-colors",
                    day === d ? "border-transparent bg-accent text-on-accent" : "border-line hover:border-ink/30", closed && "opacity-30")}>
                  <span className="text-[11px] uppercase opacity-60">{d === today ? "Hoy" : WEEKDAYS_SHORT[weekdayOf(d)]}</span>
                  <span className="text-xl font-semibold tabular-nums">{Number(d.slice(8))}</span>
                  <span className="text-[11px] opacity-60">{formatDate(zonedToUtc(d, "12:00", shop.timezone), shop.timezone, { weekday: undefined, day: undefined, month: "short" })}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 4. Horario */}
        {step === 3 && day && (
          <div>
            <p className="mb-4 text-sm text-ink/50 first-letter:uppercase">{formatDate(zonedToUtc(day, "12:00", shop.timezone), shop.timezone)}</p>
            {slotError && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{slotError}</p>}
            {result && !result.ok && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{result.error}</p>}
            {slots === null ? (
              <div className="grid grid-cols-4 gap-2">{Array.from({ length: 12 }, (_, i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-mist" />)}</div>
            ) : slots.length === 0 ? (
              <Waitlist shop={shop} serviceId={serviceId} barberId={barberId === ANY ? null : barberId} day={day} onOtherDay={() => go(2)} />
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {slots.map((s) => (
                  <button key={s.slot} onClick={() => { setSlot(s); setResult(null); go(4); }}
                    className={cn("h-11 rounded-xl border font-mono text-sm tabular-nums transition-colors",
                      slot?.slot === s.slot ? "border-transparent bg-accent text-on-accent" : "border-line hover:border-ink/30")}>
                    {formatTime(s.slot, shop.timezone)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. Datos */}
        {step === 4 && (
          <form id="details" className="space-y-4" onSubmit={(e) => { e.preventDefault(); go(5); }}>
            <Field label="Nombre y apellido"><Input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Teléfono (WhatsApp)" hint="Con código de área. Lo usás para gestionar tu turno.">
              <Input required type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9+\s\-()]{8,25}" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email" hint="Te mandamos la confirmación y un recordatorio 15 minutos antes del turno."><Input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="¿Algo que debamos saber? (opcional)"><Textarea maxLength={500} className="min-h-16" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </form>
        )}

        {/* 6. Confirmar */}
        {step === 5 && service && slot && (
          <div>
            <div className="divide-y divide-line rounded-2xl border border-line">
              {[["Servicio", service.name], ["Barbero", chosenBarber?.name ?? "Asignado automáticamente"],
                ["Fecha", formatDate(slot.slot, shop.timezone)], ["Hora", formatTime(slot.slot, shop.timezone)],
                ["Duración", `${service.duration_min} min`], ["Precio", formatMoney(service.price, shop.currency)],
                ["A nombre de", `${form.name} · ${form.phone}`], ["Recordatorio", `Email a ${form.email}, 15 min antes`]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-3 text-[15px]"><span className="text-ink/50">{k}</span><span className="text-right font-medium first-letter:uppercase">{v}</span></div>
              ))}
            </div>
            <p className="mt-4 text-xs text-ink/50">
              Podés cancelar o reprogramar hasta {shop.cancellationHours} h antes.{shop.cancellationPolicy ? ` ${shop.cancellationPolicy}` : ""}
            </p>
            {result && !result.ok && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{result.error}</p>}
          </div>
        )}
      </main>

      {(step === 4 || step === 5) && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-canvas/95 p-4 backdrop-blur">
          <div className="mx-auto max-w-xl">
            {step === 4 ? (
              <button form="details" type="submit" className="h-12 w-full rounded-full bg-accent font-medium text-on-accent">Continuar</button>
            ) : (
              <button onClick={confirm} disabled={pending} className="h-12 w-full rounded-full bg-accent font-medium text-on-accent disabled:opacity-60">
                {pending ? "Reservando…" : "Confirmar reserva"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cn("flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all hover:border-ink/30 active:scale-[0.99]", selected ? "border-2 border-accent" : "border-line")}>
      {children}
    </button>
  );
}

function Waitlist({ shop, serviceId, barberId, day, onOtherDay }: { shop: Shop; serviceId: string | null; barberId: string | null; day: string; onOtherDay: () => void }) {
  const [data, setData] = useState({ name: "", phone: "", email: "" });
  const [state, setState] = useState<{ ok?: boolean; error?: string }>({});
  const [pending, start] = useTransition();
  if (state.ok) return <p className="rounded-2xl bg-mist p-5 text-[15px]">Listo, te anotamos en la lista de espera. Si se libera un horario ese día, {shop.name} te va a contactar.</p>;
  return (
    <div className="rounded-2xl border border-line p-5">
      <p className="font-medium">No quedan horarios este día</p>
      <p className="mt-1 text-sm text-ink/50">Probá otra fecha o anotate en la lista de espera.</p>
      <button onClick={onOtherDay} className="mt-3 text-sm font-medium underline underline-offset-4">Elegir otra fecha</button>
      <form className="mt-5 space-y-3" onSubmit={(e) => {
        e.preventDefault();
        start(async () => { const r = await joinWaitlist({ slug: shop.slug, serviceId, barberId, day, ...data }); setState(r.ok ? { ok: true } : { error: r.error }); });
      }}>
        <Input required placeholder="Nombre" value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} />
        <Input required type="tel" placeholder="Teléfono" value={data.phone} onChange={(e) => setData({ ...data, phone: e.target.value })} />
        <Input type="email" placeholder="Email (para avisarte)" value={data.email} onChange={(e) => setData({ ...data, email: e.target.value })} />
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="h-11 w-full rounded-full border border-ink text-sm font-medium">{pending ? "Anotando…" : "Anotarme en lista de espera"}</button>
      </form>
    </div>
  );
}

function Success({ shop, code, when, service, barber, email, deposit, status }: {
  shop: Shop; code: string; when: string; service: string; barber: string; email: string; deposit: number; status: string;
}) {
  return (
    <main className="animate-in mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-accent text-on-accent"><Check className="size-7" /></span>
      <h1 className="shop-heading mt-6 text-2xl font-semibold tracking-tight">{status === "pending" ? "Reserva recibida" : "¡Turno reservado!"}</h1>
      <p className="mt-2 text-ink/60 first-letter:uppercase">{formatDate(when, shop.timezone)} · {formatTime(when, shop.timezone)}</p>
      <p className="text-ink/60">{service}{barber ? ` con ${barber}` : ""}</p>
      {shop.address && <p className="mt-1 text-sm text-ink/45">{shop.address}</p>}
      <div className="mt-8 w-full rounded-2xl bg-mist p-5">
        <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Código de reserva</p>
        <p className="mt-1 font-mono text-3xl font-semibold tracking-[0.2em]">{code}</p>
        <p className="mt-2 text-xs text-ink/50">Guardalo: con este código y tu teléfono podés cancelar o reprogramar.</p>
      </div>
      {status === "pending" && deposit > 0 && (
        <p className="mt-4 text-sm text-amber-700">Esta barbería requiere una seña de {formatMoney(deposit, shop.currency)}. El local te va a indicar cómo abonarla.</p>
      )}
      <p className="mt-4 text-xs text-ink/45">
        {email === "sent" ? "Te enviamos la confirmación por email." :
          email === "failed" ? "No pudimos enviarte el email de confirmación; guardá tu código." :
          email === "skipped" ? "Esta barbería todavía no envía confirmaciones por email; guardá tu código." : ""}
      </p>
      <div className="mt-8 flex w-full flex-col gap-2">
        <Link href={`/reserva?codigo=${code}`} className="flex h-12 items-center justify-center rounded-full border border-line font-medium">Gestionar mi turno</Link>
        <Link href={`/${shop.slug}`} className="flex h-12 items-center justify-center text-sm text-ink/50">Volver a {shop.name}</Link>
      </div>
    </main>
  );
}
