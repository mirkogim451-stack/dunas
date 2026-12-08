"use client";
import { useActionState, useEffect } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { useModal } from "@/components/ui/modal";
import { createBlock, createManualBooking, rescheduleBookingAdmin } from "./actions";

type Opt = { id: string; name: string };

function useCloseOnOk(state: { ok?: boolean } | undefined, delay = 900) {
  const { close } = useModal();
  useEffect(() => { if (state?.ok) { const t = setTimeout(close, delay); return () => clearTimeout(t); } }, [state, close, delay]);
}

export function NewBookingForm({ services, barbers, date, links }: { services: (Opt & { duration_min: number })[]; barbers: Opt[]; date: string; links: { barber_id: string; service_id: string }[] }) {
  const [state, action] = useActionState(createManualBooking, undefined);
  useCloseOnOk(state, 1500);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Servicio" className="sm:col-span-2">
        <Select name="service_id" required defaultValue="">
          <option value="" disabled>Elegí un servicio</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min} min</option>)}
        </Select>
      </Field>
      <Field label="Barbero" className="sm:col-span-2" hint={links.length === 0 ? "Asigná servicios a los barberos para filtrarlos." : undefined}>
        <Select name="barber_id" required defaultValue="">
          <option value="" disabled>Elegí un barbero</option>
          {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </Field>
      <Field label="Fecha"><Input type="date" name="date" defaultValue={date} required /></Field>
      <Field label="Hora"><Input type="time" name="time" step={300} required /></Field>
      <Field label="Cliente"><Input name="name" required autoComplete="off" /></Field>
      <Field label="Teléfono"><Input name="phone" type="tel" required inputMode="tel" /></Field>
      <Field label="Email (opcional)" className="sm:col-span-2"><Input name="email" type="email" /></Field>
      <Field label="Notas" className="sm:col-span-2"><Textarea name="notes" className="min-h-16" /></Field>
      <FormMessage state={state} className="sm:col-span-2" />
      <SubmitButton className="sm:col-span-2" pendingText="Creando…">Crear turno</SubmitButton>
    </form>
  );
}

export function BlockForm({ barbers, date }: { barbers: Opt[]; date: string }) {
  const [state, action] = useActionState(createBlock, undefined);
  useCloseOnOk(state);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Aplica a" className="sm:col-span-2">
        <Select name="barber_id" defaultValue="">
          <option value="">Toda la barbería (feriado / cierre)</option>
          {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </Field>
      <Field label="Desde (fecha)"><Input type="date" name="date" defaultValue={date} required /></Field>
      <Field label="Desde (hora)"><Input type="time" name="from" defaultValue="00:00" required /></Field>
      <Field label="Hasta (fecha)"><Input type="date" name="end_date" defaultValue={date} required /></Field>
      <Field label="Hasta (hora)"><Input type="time" name="to" defaultValue="23:59" required /></Field>
      <Field label="Motivo (opcional)" className="sm:col-span-2"><Input name="reason" placeholder="Feriado, vacaciones, almuerzo…" /></Field>
      <FormMessage state={state} className="sm:col-span-2" />
      <SubmitButton className="sm:col-span-2">Bloquear horario</SubmitButton>
    </form>
  );
}

export function RescheduleForm({ id, date, time, barberId, barbers }: { id: string; date: string; time: string; barberId: string; barbers: Opt[] }) {
  const [state, action] = useActionState(rescheduleBookingAdmin, undefined);
  return (
    <form action={action} className="grid grid-cols-2 gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Fecha"><Input type="date" name="date" defaultValue={date} required /></Field>
      <Field label="Hora"><Input type="time" name="time" defaultValue={time} step={300} required /></Field>
      <Field label="Barbero" className="col-span-2">
        <Select name="barber_id" defaultValue={barberId}>{barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
      </Field>
      <FormMessage state={state} className="col-span-2" />
      <SubmitButton variant="secondary" className="col-span-2">Reprogramar</SubmitButton>
    </form>
  );
}
