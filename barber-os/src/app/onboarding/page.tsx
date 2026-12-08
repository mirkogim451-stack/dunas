import { Logo } from "@/components/brand/logo";
import { env } from "@/lib/env";
import { requireUser } from "@/lib/session";
import { OnboardingForm } from "./form";

export const metadata = { title: "Configurá tu barbería" };

export default async function OnboardingPage() {
  await requireUser();
  const host = env.siteUrl.replace(/^https?:\/\//, "");
  return (
    <>
      <header className="px-5 py-5"><Logo /></header>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="animate-in w-full max-w-md">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-ink/40">Paso 1 de 1</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Creá tu barbería</h1>
          <p className="mt-2 mb-9 text-sm text-ink/50">Después agregás servicios, barberos y horarios desde el panel.</p>
          <OnboardingForm host={host} />
        </div>
      </main>
    </>
  );
}
