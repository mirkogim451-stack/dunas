"use client";
import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { slugify } from "@/lib/utils";
import { createShop } from "./actions";

export function OnboardingForm({ host }: { host: string }) {
  const [state, action] = useActionState(createShop, undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  return (
    <form action={action} className="space-y-5">
      <Field label="Nombre de la barbería">
        <Input name="name" value={name} required maxLength={80} placeholder="Ej: Black Studio"
          onChange={(e) => { setName(e.target.value); if (!touched) setSlug(slugify(e.target.value)); }} />
      </Field>
      <Field label="Tu enlace" hint="Lo vas a compartir con tus clientes. Podés cambiarlo más adelante.">
        <div className="flex h-11 items-center rounded-xl border border-line bg-white pl-3.5 focus-within:border-ink/40 focus-within:ring-4 focus-within:ring-ink/5">
          <span className="text-[15px] text-ink/40">{host}/</span>
          <input name="slug" value={slug} required className="h-full flex-1 rounded-r-xl bg-transparent pr-3 text-[15px] outline-none"
            onChange={(e) => { setTouched(true); setSlug(slugify(e.target.value)); }} />
        </div>
      </Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full" pendingText="Creando…">Crear barbería</SubmitButton>
    </form>
  );
}
