"use client";
import { useActionState, useEffect, useState } from "react";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { ImageUpload } from "@/components/dashboard/image-upload";
import { saveService } from "./actions";
import type { Service } from "@/lib/types";

export function ServiceForm({ shopId, service, barbers, enabled, onDone }: {
  shopId: string; service?: Service; barbers: { id: string; name: string }[]; enabled: string[]; onDone?: () => void;
}) {
  const [state, action] = useActionState(saveService, undefined);
  useEffect(() => { if (state?.ok) onDone?.(); }, [state, onDone]);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {service && <input type="hidden" name="id" value={service.id} />}
      <Field label="Nombre" className="sm:col-span-2"><Input name="name" defaultValue={service?.name} required placeholder="Corte clásico" /></Field>
      <Field label="Precio"><Input name="price" type="number" min={0} step="1" defaultValue={service?.price} required inputMode="numeric" /></Field>
      <Field label="Duración (minutos)"><Input name="duration_min" type="number" min={5} max={480} step={5} defaultValue={service?.duration_min ?? 30} required /></Field>
      <Field label="Categoría" hint="Ej: Cortes, Barba, Combos"><Input name="category" defaultValue={service?.category ?? ""} /></Field>
      <Field label="Imagen"><ImageUpload shopId={shopId} name="image_url" folder="services" defaultValue={service?.image_url} /></Field>
      <Field label="Descripción" className="sm:col-span-2"><Textarea name="description" defaultValue={service?.description ?? ""} maxLength={400} /></Field>
      <fieldset className="sm:col-span-2">
        <legend className="text-[13px] font-medium text-ink/80">Barberos que lo realizan</legend>
        {barbers.length === 0 ? <p className="mt-1.5 text-xs text-ink/45">Todavía no cargaste barberos. Sin barberos habilitados, el servicio no se puede reservar.</p> : (
          <div className="mt-2 flex flex-wrap gap-2">
            {barbers.map((b) => (
              <label key={b.id} className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-checked:border-ink has-checked:bg-ink has-checked:text-white">
                <input type="checkbox" name="barbers" value={b.id} defaultChecked={service ? enabled.includes(b.id) : true} className="sr-only" />{b.name}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <FormMessage state={state} className="sm:col-span-2" />
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{service ? "Guardar cambios" : "Crear servicio"}</SubmitButton>
        {onDone && <Button type="button" variant="ghost" onClick={onDone}>Cancelar</Button>}
      </div>
    </form>
  );
}

export function ServiceEditor(props: Omit<Parameters<typeof ServiceForm>[0], "onDone"> & { label: string; variant?: "primary" | "secondary" | "ghost" }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button size="sm" variant={props.variant ?? "secondary"} onClick={() => setOpen(true)}>{props.label}</Button>;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-ink/25 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="animate-in relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
        <h2 className="mb-5 text-lg font-semibold tracking-tight">{props.service ? "Editar servicio" : "Nuevo servicio"}</h2>
        <ServiceForm {...props} onDone={() => setOpen(false)} />
      </div>
    </div>
  );
}
