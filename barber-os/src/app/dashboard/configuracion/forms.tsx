"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { ImageUpload } from "@/components/dashboard/image-upload";
import { WEEKDAYS } from "@/lib/utils";
import type { Barbershop } from "@/lib/types";
import { saveHours, savePolicies, saveProfile } from "./actions";

export function ProfileForm({ shop, host }: { shop: Barbershop; host: string }) {
  const [state, action] = useActionState(saveProfile, undefined);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Logo"><ImageUpload shopId={shop.id} name="logo_url" folder="brand" defaultValue={shop.logo_url} /></Field>
      <Field label="Portada"><ImageUpload shopId={shop.id} name="cover_url" folder="brand" defaultValue={shop.cover_url} /></Field>
      <Field label="Nombre"><Input name="name" defaultValue={shop.name} required /></Field>
      <Field label="Enlace público" hint={`${host}/${shop.slug}`}><Input name="slug" defaultValue={shop.slug} required /></Field>
      <Field label="Frase corta" className="sm:col-span-2"><Input name="tagline" defaultValue={shop.tagline ?? ""} placeholder="Cortes de precisión en el centro" /></Field>
      <Field label="Descripción" className="sm:col-span-2"><Textarea name="description" defaultValue={shop.description ?? ""} /></Field>
      <Field label="Dirección"><Input name="address" defaultValue={shop.address ?? ""} /></Field>
      <Field label="Ciudad"><Input name="city" defaultValue={shop.city ?? ""} /></Field>
      <Field label="Ubicación para el mapa" hint="Dirección completa o nombre tal como aparece en Google Maps" className="sm:col-span-2"><Input name="maps_query" defaultValue={shop.maps_query ?? ""} /></Field>
      <Field label="Teléfono"><Input name="phone" defaultValue={shop.phone ?? ""} /></Field>
      <Field label="WhatsApp" hint="Con código de país, ej: 5492914000000"><Input name="whatsapp" defaultValue={shop.whatsapp ?? ""} /></Field>
      <Field label="Instagram" hint="Usuario sin @"><Input name="instagram" defaultValue={shop.instagram ?? ""} /></Field>
      <Field label="Email de contacto"><Input name="email" type="email" defaultValue={shop.email ?? ""} /></Field>
      <Field label="Color de marca" hint="Botones y detalles de tu página y reservas"><Input name="accent_color" type="color" defaultValue={shop.accent_color} className="h-11 w-20 p-1" /></Field>
      <Field label="Estilo de la página">
        <Select name="theme" defaultValue={shop.theme}>
          <option value="light">Claro</option>
          <option value="dark">Oscuro</option>
        </Select>
      </Field>
      <Field label="Tipografía de títulos">
        <Select name="heading_font" defaultValue={shop.heading_font}>
          <option value="sans">Moderna</option>
          <option value="serif">Clásica (barbería vieja escuela)</option>
        </Select>
      </Field>
      <Field label="Calificación en Google" hint="Tal como figura en tu ficha de Google Maps, ej: 4,9"><Input name="google_rating" inputMode="decimal" defaultValue={shop.google_rating ?? ""} /></Field>
      <Field label="Cantidad de reseñas en Google"><Input name="google_reviews_count" type="number" min={0} defaultValue={shop.google_reviews_count ?? ""} /></Field>
      <Field label="Link de tu ficha de Google Maps" hint="Las estrellas de tu página llevan a este link para ver las reseñas" className="sm:col-span-2"><Input name="google_maps_url" type="url" defaultValue={shop.google_maps_url ?? ""} /></Field>
      <FormMessage state={state} className="sm:col-span-2" />
      <div className="sm:col-span-2"><SubmitButton>Guardar datos</SubmitButton></div>
    </form>
  );
}

type Hour = { weekday: number; open_time: string; close_time: string };

export function HoursForm({ hours }: { hours: Hour[] }) {
  const [state, action] = useActionState(saveHours, undefined);
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <form action={action} className="space-y-3">
      {order.map((d) => {
        const list = hours.filter((h) => h.weekday === d).sort((a, b) => a.open_time.localeCompare(b.open_time));
        const [a, b] = list;
        return (
          <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex w-28 items-center gap-2"><input type="checkbox" name={`open_${d}`} defaultChecked={list.length > 0} className="accent-ink" />{WEEKDAYS[d]}</label>
            <Input type="time" name={`start_${d}_a`} defaultValue={a?.open_time.slice(0, 5) ?? "10:00"} className="h-9 w-28" />
            <span className="text-ink/40">–</span>
            <Input type="time" name={`end_${d}_a`} defaultValue={a?.close_time.slice(0, 5) ?? "20:00"} className="h-9 w-28" />
            <span className="ml-2 text-xs text-ink/40">y</span>
            <Input type="time" name={`start_${d}_b`} defaultValue={b?.open_time.slice(0, 5) ?? ""} className="h-9 w-28" aria-label="Segundo turno desde" />
            <span className="text-ink/40">–</span>
            <Input type="time" name={`end_${d}_b`} defaultValue={b?.close_time.slice(0, 5) ?? ""} className="h-9 w-28" aria-label="Segundo turno hasta" />
          </div>
        );
      })}
      <p className="text-xs text-ink/45">El segundo tramo es opcional: usalo para turno partido (ej. 9–13 y 16–20). Los feriados se cargan desde Calendario → Bloquear horario.</p>
      <FormMessage state={state} />
      <SubmitButton>Guardar horarios</SubmitButton>
    </form>
  );
}

const METHODS = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["debito", "Débito"], ["credito", "Crédito"], ["mercadopago", "Mercado Pago"]];

export function PoliciesForm({ shop, paymentsReady }: { shop: Barbershop; paymentsReady: boolean }) {
  const [state, action] = useActionState(savePolicies, undefined);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Intervalo entre turnos">
        <Select name="slot_interval_min" defaultValue={String(shop.slot_interval_min)}>
          {[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>Cada {m} min</option>)}
        </Select>
      </Field>
      <Field label="Anticipación mínima (minutos)"><Input name="min_notice_min" type="number" min={0} defaultValue={shop.min_notice_min} /></Field>
      <Field label="Reservas con hasta (días)"><Input name="booking_window_days" type="number" min={1} max={365} defaultValue={shop.booking_window_days} /></Field>
      <Field label="Cancelar/reprogramar hasta (horas antes)"><Input name="cancellation_hours" type="number" min={0} max={168} defaultValue={shop.cancellation_hours} /></Field>
      <Field label="Zona horaria" className="sm:col-span-2"><Input name="timezone" defaultValue={shop.timezone} /></Field>
      <Field label="Política de cancelación (visible para clientes)" className="sm:col-span-2"><Textarea name="cancellation_policy" defaultValue={shop.cancellation_policy ?? ""} /></Field>
      <fieldset className="sm:col-span-2">
        <legend className="text-[13px] font-medium text-ink/80">Medios de pago aceptados en el local</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {METHODS.map(([v, l]) => (
            <label key={v} className="flex cursor-pointer items-center rounded-full border border-line px-3 py-1.5 text-sm has-checked:border-ink has-checked:bg-ink has-checked:text-white">
              <input type="checkbox" name="payment_methods" value={v} defaultChecked={shop.payment_methods.includes(v)} className="sr-only" />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="rounded-2xl border border-line p-4 sm:col-span-2">
        <label className="flex items-center justify-between text-sm font-medium">Pedir seña al reservar
          <input type="checkbox" name="deposit_required" defaultChecked={shop.deposit_required} className="size-4 accent-ink" disabled={!paymentsReady} /></label>
        <div className="mt-3 max-w-40"><Field label="Porcentaje de seña"><Input name="deposit_percent" type="number" min={0} max={100} defaultValue={shop.deposit_percent} /></Field></div>
        <p className="mt-2 text-xs text-ink/45">
          {paymentsReady ? "Con seña activa, la reserva queda “pendiente” hasta que se acredite el pago."
            : "Requiere configurar MERCADOPAGO_ACCESS_TOKEN en el servidor. Hasta entonces las reservas no piden seña."}
        </p>
      </fieldset>
      <FormMessage state={state} className="sm:col-span-2" />
      <div className="sm:col-span-2"><SubmitButton>Guardar políticas</SubmitButton></div>
    </form>
  );
}
