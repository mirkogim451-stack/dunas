import { cn } from "@/lib/utils";

export type FormState = { ok?: boolean; error?: string; message?: string } | undefined;

export function FormMessage({ state, className }: { state: FormState; className?: string }) {
  if (!state?.error && !state?.message) return null;
  return (
    <p role="status" className={cn("rounded-xl px-3.5 py-2.5 text-[13px]", state.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700", className)}>
      {state.error ?? state.message}
    </p>
  );
}
