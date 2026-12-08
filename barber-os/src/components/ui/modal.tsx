"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "./button";

const ModalContext = createContext<{ close: () => void }>({ close: () => {} });
/** Dentro de un ModalTrigger, devuelve la función para cerrarlo. */
export const useModal = () => useContext(ModalContext);

export function ModalTrigger({ label, title, variant = "secondary", size = "sm", defaultOpen = false, children }: {
  label: ReactNode; title: string; variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md"; defaultOpen?: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <Button type="button" size={size} variant={variant} onClick={() => setOpen(true)}>{label}</Button>
      {open && (
        <ModalContext.Provider value={{ close: () => setOpen(false) }}>
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
            <div className="absolute inset-0 bg-ink/25 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <div className="animate-in relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
              <h2 className="mb-5 text-lg font-semibold tracking-tight">{title}</h2>
              {children}
            </div>
          </div>
        </ModalContext.Provider>
      )}
    </>
  );
}
