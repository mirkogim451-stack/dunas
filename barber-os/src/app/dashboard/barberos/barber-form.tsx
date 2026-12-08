"use client";
import { useActionState, useEffect, useState } from "react";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { ImageUpload } from "@/components/dashboard/image-upload";
import { WEEKDAYS } from "@/lib/utils";
import type { Barber } from "@/lib/types";
import { saveBarber } from "./actions";
import { useModal } from "@/components/ui/modal";

type Hour = { weekday: number; start_time: string; end_time: string };

export function BarberForm({ shopId, barber, services, enabled, hours, commission = 0 }: {
  shopId: string; barber?: Barber; services: { id: string; name: string }[]; enabled: string[]; hours: Hour[]; commission?: number;
}) {
  const [state, action] = useActionState(saveBarber, undefined);
  const [custom, setCustom] = useState(hours.length > 0);
  const { close } = useModal();
  useEffect(() => { if (state?.ok) close(); }, [state, close]);
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <form action={action} className="grid gap-4">
      {barber && <input type="hidden" name="id" value={barber.id} />}
      <Field label="Foto"><ImageUpload shopId={shopId} name="photo_url" folder="barbers" defaultValue={barber?.photo_url} round /></Field>
      <Field label="Nombre"><Input name="name" defaultValue={barber?.name} required /></Field>
      <Field label="Especialidades" hint="Separadas por coma: fade, barba, diseño"><Input name="specialties" defaultValue={barber?.specialties.join(", ")} /></Field>
      <Field label="Presentación"><Textarea name="bio" defaultValue={barber?.bio ?? ""} maxLength={300} /></Field>
      <Field label="Comisión (%)" hint="Se usa para calcular lo que le corresponde por turno completado."><Input name="commission_percent" type="number" min={0} max={100} step="0.5" defaultValue={commission} /></Field>

      <fieldset>
        <legend className="text-[13px] font-medium text-ink/80">Servicios que realiza</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {services.length === 0 && <p className="text-xs text-ink/45">Cargá servicios primero.</p>}
          {services.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center rounded-full border border-line px-3 py-1.5 text-sm has-checked:border-ink has-checked:bg-ink has-checked:text-white">
              <input type="checkbox" name="services" value={s.id} defaultChecked={barber ? enabled.includes(s.id) : true} className="sr-only" />{s.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="rounded-2xl border border-line p-4">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Horario propio
          <input type="checkbox" name="custom_hours" checked={custom} onChange={(e) => setCustom(e.target.checked)} className="size-4 accent-ink" />
        </label>
        <p className="mt-1 text-xs text-ink/45">Si está desactivado, trabaja en el horario general de la barbería.</p>
        {custom && (
          <div className="mt-3 space-y-2">
            {order.map((d) => {
              const h = hours.find((x) => x.weekday === d);
              return (
                <div key={d} className="flex items-center gap-2 text-sm">
                  <label className="flex w-28 items-center gap-2"><input type="checkbox" name={`day_${d}`} defaultChecked={!!h || (hours.length === 0 && d !== 0)} className="accent-ink" />{WEEKDAYS[d]}</label>
                  <Input type="time" name={`start_${d}`} defaultValue={h?.start_time.slice(0, 5) ?? "10:00"} className="h-9" />
                  <span className="text-ink/40">–</span>
                  <Input type="time" name={`end_${d}`} defaultValue={h?.end_time.slice(0, 5) ?? "20:00"} className="h-9" />
                </div>
              );
            })}
          </div>
        )}
      </fieldset>
      <FormMessage state={state} />
      <SubmitButton>{barber ? "Guardar cambios" : "Agregar barbero"}</SubmitButton>
    </form>
  );
}
