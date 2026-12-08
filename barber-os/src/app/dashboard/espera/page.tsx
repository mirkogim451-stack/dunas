import { revalidatePath } from "next/cache";
import { requireShop } from "@/lib/session";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { emailConfigured } from "@/lib/integrations/email";
import { formatDate, zonedToUtc } from "@/lib/utils";

export const metadata = { title: "Lista de espera" };

async function setStatus(formData: FormData) {
  "use server";
  const { supabase, shop } = await requireShop();
  const status = String(formData.get("status"));
  if (!["waiting", "contacted", "booked", "expired"].includes(status)) return;
  await supabase.from("waitlist").update({ status }).eq("id", String(formData.get("id"))).eq("barbershop_id", shop.id);
  revalidatePath("/dashboard/espera");
}

const label = { waiting: "Esperando", contacted: "Avisado", booked: "Reservó", expired: "Vencido" } as const;

export default async function WaitlistPage() {
  const { supabase, shop } = await requireShop();
  const { data } = await supabase.from("waitlist").select("*, services(name), barbers(name)")
    .eq("barbershop_id", shop.id).order("desired_date").order("created_at").limit(200);
  return (
    <div className="animate-in">
      <PageHeader title="Lista de espera" description="Clientes que no encontraron horario y quieren que les avises si se libera uno." />
      {!emailConfigured() && (
        <p className="mb-5 rounded-xl bg-mist px-4 py-3 text-[13px] text-ink/60">
          El aviso automático por email está desactivado hasta configurar <code>RESEND_API_KEY</code> y <code>EMAIL_FROM</code>. Mientras tanto, contactalos desde acá por WhatsApp.
        </p>
      )}
      {(data ?? []).length === 0 ? <EmptyState title="Nadie en espera">Cuando un día no tenga horarios, tus clientes van a poder anotarse.</EmptyState> : (
        <Card className="divide-y divide-line">
          {(data ?? []).map((w) => (
            <div key={w.id} className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{w.name} <Badge tone={w.status === "waiting" ? "amber" : "neutral"} className="ml-1">{label[w.status as keyof typeof label]}</Badge></p>
                <p className="text-[13px] text-ink/50">{formatDate(zonedToUtc(w.desired_date, "12:00", shop.timezone), shop.timezone)} · {(w.services as { name: string } | null)?.name ?? "Cualquier servicio"} · {(w.barbers as { name: string } | null)?.name ?? "Cualquier barbero"}</p>
              </div>
              <a href={`https://wa.me/${w.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-sm font-medium underline-offset-4 hover:underline">WhatsApp {w.phone}</a>
              <form action={setStatus} className="flex gap-1">
                <input type="hidden" name="id" value={w.id} />
                {w.status !== "contacted" && <Button size="sm" variant="ghost" name="status" value="contacted">Avisado</Button>}
                {w.status !== "booked" && <Button size="sm" variant="ghost" name="status" value="booked">Reservó</Button>}
                {w.status !== "expired" && <Button size="sm" variant="ghost" name="status" value="expired">Quitar</Button>}
              </form>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
