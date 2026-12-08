import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireShop } from "@/lib/session";
import { BOOKING_SELECT, type BookingRow } from "@/lib/bookings";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { formatDate, formatMoney, formatTime } from "@/lib/utils";
import { NotesForm } from "../notes-form";

export default async function ClientDetail({ params }: PageProps<"/dashboard/clientes/[id]">) {
  const { id } = await params;
  const { supabase, shop, role } = await requireShop();
  const { data: c } = await supabase.from("customers").select("*").eq("id", id).eq("barbershop_id", shop.id).maybeSingle();
  if (!c) notFound();
  const { data } = await supabase.from("bookings").select(BOOKING_SELECT).eq("customer_id", id).order("starts_at", { ascending: false });
  const history = (data ?? []) as unknown as BookingRow[];
  const done = history.filter((b) => b.status === "completed");
  const spent = done.reduce((s, b) => s + Number(b.price), 0);
  const fav = Object.entries(done.reduce<Record<string, number>>((a, b) => { const n = b.barbers?.name ?? ""; a[n] = (a[n] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1])[0]?.[0];
  const services = [...new Set(done.map((b) => b.services?.name))].filter(Boolean);
  // Frecuencia promedio entre visitas completadas (días)
  const times = done.map((b) => new Date(b.starts_at).getTime()).sort();
  const freq = times.length >= 2 ? Math.round((times[times.length - 1] - times[0]) / 86400000 / (times.length - 1)) : null;

  return (
    <div className="animate-in">
      <Link href="/dashboard/clientes" className="mb-4 inline-flex items-center gap-1 text-sm text-ink/50 hover:text-ink"><ChevronLeft className="size-4" />Clientes</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
      <p className="mt-1 text-sm text-ink/50">{c.phone} · cliente desde {formatDate(c.created_at, shop.timezone, { weekday: undefined, year: "numeric" })}</p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Visitas", String(done.length)], ["Gastado", formatMoney(spent, shop.currency)], ["Puntos", String(c.points)],
          ["Ausencias", String(c.no_show_count)], ["Frecuencia", freq ? `cada ${freq} días` : "—"]].map(([l, v]) => (
          <Card key={l} className="p-4"><p className="text-xs text-ink/50">{l}</p><p className="mt-1 text-lg font-semibold tabular-nums">{v}</p></Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Historial" description={`Barbero favorito: ${fav || "—"} · Servicios: ${services.join(", ") || "—"}`} />
          <div className="divide-y divide-line px-5 pb-2">
            {history.length === 0 && <p className="py-4 text-sm text-ink/45">Sin turnos.</p>}
            {history.map((b) => (
              <div key={b.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="flex-1">
                  <p className="font-medium">{b.services?.name} <span className="font-normal text-ink/50">con {b.barbers?.name}</span></p>
                  <p className="text-xs text-ink/45">{formatDate(b.starts_at, shop.timezone, { year: "numeric" })} · {formatTime(b.starts_at, shop.timezone)}</p>
                </div>
                <span className="tabular-nums text-ink/60">{formatMoney(b.price, shop.currency)}</span>
                <StatusBadge status={b.status} />
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <NotesForm id={c.id} notes={c.notes ?? ""} preferredCut={c.preferred_cut ?? ""} email={c.email ?? ""} disabled={role === "barber"} />
        </Card>
      </div>
    </div>
  );
}
