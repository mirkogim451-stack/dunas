import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireShop } from "@/lib/session";
import { bookingsBetween, ACTIVE } from "@/lib/bookings";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { addDays, formatDate, formatMoney, formatTime, localDateKey, zonedToUtc } from "@/lib/utils";

export const metadata = { title: "Inicio" };

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-5">
      <p className="text-[13px] text-ink/50">{label}</p>
      <p className="mt-2 text-[28px] font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink/40">{hint}</p>}
    </Card>
  );
}

export default async function DashboardHome({ searchParams }: PageProps<"/dashboard">) {
  const { shop, supabase } = await requireShop();
  const { welcome } = await searchParams;
  const tz = shop.timezone;
  const today = localDateKey(new Date(), tz);
  const monthStart = today.slice(0, 8) + "01";
  const [y, m] = today.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

  const from = zonedToUtc(addDays(today, -13) < monthStart ? addDays(today, -13) : monthStart, "00:00", tz);
  const to = zonedToUtc(addDays(today, 8), "00:00", tz);
  const [bookings, servicesCount, barbersCount, newCustomers] = await Promise.all([
    bookingsBetween(supabase, shop.id, from, to),
    supabase.from("services").select("id", { count: "exact", head: true }).eq("barbershop_id", shop.id),
    supabase.from("barbers").select("id", { count: "exact", head: true }).eq("barbershop_id", shop.id),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("barbershop_id", shop.id)
      .gte("created_at", zonedToUtc(monthStart, "00:00", tz).toISOString()),
  ]);

  const dayOf = (iso: string) => localDateKey(new Date(iso), tz);
  const todays = bookings.filter((b) => dayOf(b.starts_at) === today && b.status !== "cancelled");
  const upcoming = bookings.filter((b) => dayOf(b.starts_at) > today && ACTIVE.includes(b.status)).slice(0, 6);
  const inMonth = bookings.filter((b) => dayOf(b.starts_at) >= monthStart && dayOf(b.starts_at) < nextMonth);
  const revenueToday = todays.filter((b) => b.status === "completed").reduce((s, b) => s + Number(b.price), 0);
  const expectedToday = todays.filter((b) => b.status !== "no_show").reduce((s, b) => s + Number(b.price), 0);
  const revenueMonth = inMonth.filter((b) => b.status === "completed").reduce((s, b) => s + Number(b.price), 0);

  const topServices = Object.entries(
    inMonth.filter((b) => b.status !== "cancelled").reduce<Record<string, number>>((acc, b) => {
      const k = b.services?.name ?? "—"; acc[k] = (acc[k] ?? 0) + 1; return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((d) => ({
    d, n: bookings.filter((b) => dayOf(b.starts_at) === d && b.status !== "cancelled").length,
  }));
  const max = Math.max(1, ...last14.map((x) => x.n));

  const setupMissing = (servicesCount.count ?? 0) === 0 || (barbersCount.count ?? 0) === 0;

  return (
    <div className="animate-in">
      <PageHeader title={welcome ? `¡Listo, ${shop.name} ya existe!` : "Inicio"}
        description={formatDate(new Date(), tz)}
        action={<ButtonLink href="/dashboard/calendario?nuevo=1">Nuevo turno</ButtonLink>} />

      {setupMissing && (
        <Card className="mb-6 p-5">
          <p className="font-medium">Terminá la configuración para empezar a recibir reservas</p>
          <ol className="mt-3 space-y-2 text-sm text-ink/60">
            <li className="flex items-center justify-between gap-3">1. Cargá tus servicios con precio y duración
              <Link className="font-medium text-ink" href="/dashboard/servicios">Servicios →</Link></li>
            <li className="flex items-center justify-between gap-3">2. Agregá los barberos y qué servicios hace cada uno
              <Link className="font-medium text-ink" href="/dashboard/barberos">Barberos →</Link></li>
            <li className="flex items-center justify-between gap-3">3. Revisá horarios, dirección y políticas
              <Link className="font-medium text-ink" href="/dashboard/configuracion">Configuración →</Link></li>
          </ol>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Turnos de hoy" value={String(todays.length)} />
        <Stat label="Ingresos del día" value={formatMoney(revenueToday, shop.currency)} hint={`Esperado: ${formatMoney(expectedToday, shop.currency)}`} />
        <Stat label="Ingresos del mes" value={formatMoney(revenueMonth, shop.currency)} hint="Turnos completados" />
        <Stat label="Clientes nuevos" value={String(newCustomers.count ?? 0)} hint="Este mes" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Hoy" description={`${todays.length} turnos`}
            action={<Link href="/dashboard/calendario" className="inline-flex items-center gap-1 text-[13px] text-ink/50 hover:text-ink">Calendario <ArrowUpRight className="size-3.5" /></Link>} />
          <div className="px-2 pb-3">
            {todays.length === 0 ? <div className="p-3"><EmptyState title="Sin turnos hoy" /></div> : todays.map((b) => (
              <div key={b.id} className="flex items-center gap-4 rounded-xl px-3 py-3 hover:bg-mist">
                <span className="w-12 font-mono text-sm tabular-nums">{formatTime(b.starts_at, tz)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{b.customers?.name}</p>
                  <p className="truncate text-xs text-ink/50">{b.services?.name} · {b.barbers?.name}</p>
                </div>
                <StatusBadge status={b.status} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Próximas reservas" />
          <div className="px-2 pb-3">
            {upcoming.length === 0 ? <p className="px-3 pb-3 text-sm text-ink/45">No hay reservas próximas.</p> : upcoming.map((b) => (
              <div key={b.id} className="rounded-xl px-3 py-2.5">
                <p className="text-sm font-medium">{b.customers?.name}</p>
                <p className="text-xs text-ink/50">{formatDate(b.starts_at, tz, { weekday: "short", month: "short" })} · {formatTime(b.starts_at, tz)} · {b.services?.name}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Rendimiento" description="Turnos por día, últimos 14 días" />
          <div className="flex h-44 items-end gap-1.5 px-5 pb-5">
            {last14.map(({ d, n }) => (
              <div key={d} className="group flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] text-ink/0 tabular-nums group-hover:text-ink/60">{n}</span>
                <div className="w-full rounded-md bg-ink/85 transition-all group-hover:bg-ink" style={{ height: `${(n / max) * 120 + 2}px` }} />
                <span className="text-[10px] text-ink/40">{d.slice(8)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Servicios más vendidos" description="Este mes" />
          <div className="space-y-3 px-5 pb-5">
            {topServices.length === 0 ? <p className="text-sm text-ink/45">Todavía sin datos.</p> : topServices.map(([name, n]) => (
              <div key={name}>
                <div className="flex justify-between text-sm"><span className="truncate">{name}</span><span className="tabular-nums text-ink/50">{n}</span></div>
                <div className="mt-1.5 h-1.5 rounded-full bg-mist"><div className="h-full rounded-full bg-ink" style={{ width: `${(n / topServices[0][1]) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
