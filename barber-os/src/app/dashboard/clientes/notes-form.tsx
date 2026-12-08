"use client";
import { useActionState } from "react";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { saveCustomerNotes } from "./actions";

export function NotesForm({ id, notes, preferredCut, email, disabled }: { id: string; notes: string; preferredCut: string; email: string; disabled: boolean }) {
  const [state, action] = useActionState(saveCustomerNotes, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Field label="Email"><Input name="email" type="email" defaultValue={email} disabled={disabled} /></Field>
      <Field label="Corte habitual"><Input name="preferred_cut" defaultValue={preferredCut} placeholder="Ej: fade bajo, tijera arriba" disabled={disabled} /></Field>
      <Field label="Notas internas" hint="Solo las ve tu equipo."><Textarea name="notes" defaultValue={notes} disabled={disabled} /></Field>
      <FormMessage state={state} />
      {!disabled && <SubmitButton variant="secondary">Guardar</SubmitButton>}
    </form>
  );
}
