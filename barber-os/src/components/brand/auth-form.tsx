"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit";
import { FormMessage } from "@/components/ui/form-message";
import { signIn, signUp } from "@/app/auth-actions";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string }) {
  const [state, action] = useActionState(mode === "login" ? signIn : signUp, undefined);
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {mode === "signup" && (
        <Field label="Tu nombre"><Input name="full_name" autoComplete="name" required minLength={2} /></Field>
      )}
      <Field label="Email"><Input type="email" name="email" autoComplete="email" required /></Field>
      <Field label="Contraseña" hint={mode === "signup" ? "Mínimo 8 caracteres" : undefined}>
        <Input type="password" name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" size="lg" pendingText="Un momento…">
        {mode === "login" ? "Ingresar" : "Crear cuenta"}
      </SubmitButton>
      <p className="text-center text-[13px] text-ink/50">
        {mode === "login" ? (<>¿No tenés cuenta? <Link className="text-ink underline-offset-4 hover:underline" href="/registro">Registrate</Link></>)
          : (<>¿Ya tenés cuenta? <Link className="text-ink underline-offset-4 hover:underline" href="/login">Ingresá</Link></>)}
      </p>
    </form>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="animate-in w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 mb-8 text-sm text-ink/50">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
