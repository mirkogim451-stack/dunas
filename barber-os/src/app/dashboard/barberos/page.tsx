import { requireShop } from "@/lib/session";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ModalTrigger } from "@/components/ui/modal";
import { formatMoney, localDateKey, zonedToUtc } from "@/lib/utils";
import type { Barber } from "@/lib/types";
import { BarberForm } from "./barber-form";
import { toggleBarber } from "./actions";

export const metadata = { title: "Barberos" };

export default async function BarbersPage() {
  const { supabase, shop, role } = await requireShop();
  const monthStart = zonedToUtc(localDateKey(new Date(), shop.timezone).slice(0, 8) + "01", "00:00", shop.timezone);
  const [{ data: barbers }, { data: services }, { data: links }, { data: hours }, { data: monthBookings }, { data: commissions }] = await Promise.all([
    supabase.from("barbers").select("*").eq("barbershop_id", shop.id).order("sort").order("created_at"),
    supabase.from("services").select("id, name").eq("barbershop_id", shop.id).eq("active", true).order("sort"),
    supabase.from("barber_services").select("barber_id, service_id").eq("barbershop_id", shop.id),
    supabase.from("barber_hours").select("barber_id, weekday, start_time, end_time").eq("barbershop_id", shop.id),
    supabase.from("bookings").select("barber_id, status, price").eq("barbershop_id", shop.id).gte("starts_at", monthStart.toISOString()),
    supabase.from("barber_commissions").select("barber_id, commission_percent").eq("barbershop_id", shop.id),
  ]);
  const commissionOf = (id: string) => Number((commissions ?? []).find((c) => c.barber_id === id)?.commission_percent ?? 0);
  const list = (barbers ?? []) as Barber[];
  const canEdit = role !== "barber";

  const perf = (id: string) => {
    const mine = (monthBookings ?? []).filter((b) => b.barber_id === id);
    const done = mine.filter((b) => b.status === "completed");
    const revenue = done.reduce((s, b) => s + Number(b.price), 0);
    return { total: mine.filter((b) => b.status !== "cancelled").length, done: done.length, revenue };
  };

  return (
    <div className="animate-in">
      <PageHeader title="Barberos" description="Tu equipo, sus horarios, servicios y rendimiento del mes."
        action={canEdit && (
          <ModalTrigger label="Agregar barbero" title="Nuevo barbero" variant="primary" size="md">
            <BarberForm shopId={shop.id} services={services ?? []} enabled={[]} hours={[]} />
          </ModalTrigger>
        )} />
      {list.length === 0 ? <EmptyState title="Sin barberos todavía">Agregá al menos un barbero para recibir reservas.</EmptyState> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((b) => {
            const p = perf(b.id);
            const enabled = (links ?? []).filter((l) => l.barber_id === b.id).map((l) => l.service_id);
            const myHours = (hours ?? []).filter((h) => h.barber_id === b.id);
            return (
              <Card key={b.id} className="flex flex-col p-5">
                <div className="flex items-center gap-3">
                  {b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="size-12 rounded-full object-cover" />
                  ) : <div className="grid size-12 place-items-center rounded-full bg-mist text-sm font-semibold">{b.name.slice(0, 1)}</div>}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">{b.name} {!b.active && <Badge>Inactivo</Badge>}</p>
                    <p className="truncate text-xs text-ink/50">{b.specialties.join(" · ") || "Sin especialidades"}</p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-mist p-3 text-center">
                  <div><p className="text-lg font-semibold tabular-nums">{p.total}</p><p className="text-[11px] text-ink/50">Reservas</p></div>
                  <div><p className="text-lg font-semibold tabular-nums">{p.done}</p><p className="text-[11px] text-ink/50">Completadas</p></div>
                  <div><p className="text-sm font-semibold tabular-nums leading-7">{formatMoney(p.revenue * commissionOf(b.id) / 100, shop.currency)}</p><p className="text-[11px] text-ink/50">Comisión {commissionOf(b.id)}%</p></div>
                </div>
                <p className="mt-3 text-xs text-ink/45">{enabled.length} servicios · {myHours.length ? "Horario propio" : "Horario del local"}</p>
                {canEdit && (
                  <div className="mt-4 flex gap-2">
                    <ModalTrigger label="Editar" title={`Editar ${b.name}`}>
                      <BarberForm shopId={shop.id} barber={b} commission={commissionOf(b.id)} services={services ?? []} enabled={enabled} hours={myHours} />
                    </ModalTrigger>
                    <form action={toggleBarber}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="active" value={String(!b.active)} />
                      <Button size="sm" variant="ghost">{b.active ? "Desactivar" : "Activar"}</Button></form>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
