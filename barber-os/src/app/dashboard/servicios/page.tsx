import { requireShop } from "@/lib/session";
import { Card, Badge, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";
import type { Service } from "@/lib/types";
import { ServiceEditor } from "./service-form";
import { deleteService, toggleService } from "./actions";

export const metadata = { title: "Servicios" };

export default async function ServicesPage() {
  const { supabase, shop, role } = await requireShop();
  const [{ data: services }, { data: barbers }, { data: links }] = await Promise.all([
    supabase.from("services").select("*").eq("barbershop_id", shop.id).order("sort").order("created_at"),
    supabase.from("barbers").select("id, name").eq("barbershop_id", shop.id).eq("active", true).order("sort"),
    supabase.from("barber_services").select("barber_id, service_id").eq("barbershop_id", shop.id),
  ]);
  const list = (services ?? []) as Service[];
  const canEdit = role !== "barber";
  const enabledFor = (id: string) => (links ?? []).filter((l) => l.service_id === id).map((l) => l.barber_id);

  return (
    <div className="animate-in">
      <PageHeader title="Servicios" description="Lo que tus clientes pueden reservar, con precio y duración."
        action={canEdit && <ServiceEditor shopId={shop.id} barbers={barbers ?? []} enabled={[]} label="Nuevo servicio" variant="primary" />} />
      {list.length === 0 ? <EmptyState title="Sin servicios todavía">Creá tu primer servicio para habilitar las reservas.</EmptyState> : (
        <Card className="divide-y divide-line">
          {list.map((s) => {
            const enabled = enabledFor(s.id);
            const names = (barbers ?? []).filter((b) => enabled.includes(b.id)).map((b) => b.name);
            return (
              <div key={s.id} className="flex flex-wrap items-center gap-4 p-4 sm:px-5">
                {s.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.image_url} alt="" className="size-12 rounded-xl object-cover" />
                ) : <div className="size-12 rounded-xl bg-mist" />}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">{s.name} {!s.active && <Badge>Inactivo</Badge>}</p>
                  <p className="text-[13px] text-ink/50">{s.duration_min} min{s.category ? ` · ${s.category}` : ""} · {names.length ? names.join(", ") : <span className="text-amber-700">sin barberos asignados</span>}</p>
                </div>
                <p className="font-semibold tabular-nums">{formatMoney(s.price, shop.currency)}</p>
                {canEdit && (
                  <div className="flex gap-1.5">
                    <ServiceEditor shopId={shop.id} service={s} barbers={barbers ?? []} enabled={enabled} label="Editar" variant="ghost" />
                    <form action={toggleService}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={String(!s.active)} />
                      <Button size="sm" variant="ghost">{s.active ? "Desactivar" : "Activar"}</Button></form>
                    <form action={deleteService}><input type="hidden" name="id" value={s.id} />
                      <Button size="sm" variant="ghost" className="text-red-600">Eliminar</Button></form>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
