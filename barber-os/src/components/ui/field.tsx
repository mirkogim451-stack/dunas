import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

const base =
  "w-full rounded-xl border border-line bg-field px-3.5 text-[15px] text-ink placeholder:text-ink/35 " +
  "transition-colors focus:outline-none focus:border-ink/40 focus:ring-4 focus:ring-ink/5 disabled:bg-mist";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(base, "h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(base, "py-2.5 min-h-24", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(base, "h-11 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23666%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-no-repeat bg-[right_0.9rem_center] pr-9", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-[13px] font-medium text-ink/80">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink/45">{hint}</span>}
    </label>
  );
}
