import Link from "next/link";
import { requireShop } from "@/lib/session";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Clientes" };

export default async function ClientsPage({ searchParams }: PageProps<"/dashboard/clientes">) {
  const { supabase, shop } = await requireShop();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 60) : "";
  let query = supabase.from("customers").select("id, name, phone, email, points, no_show_count, created_at")
    .eq("barbershop_id", shop.id).order("created_at", { ascending: false }).limit(200);
  if (term) {
    const safe = term.replace(/[%,()*]/g, "");
    query = query.or(`name.ilike.%${safe}%,phone.ilike.%${safe}%,email.ilike.%${safe}%`);
  }
  const { data: customers } = await query;
  const ids = (customers ?? []).map((c) => c.id);
  const { data: visits } = ids.length
    ? await supabase.from("bookings").select("customer_id, starts_at, status, barbers(name)").in("customer_id", ids).eq("status", "completed")
    : { data: [] as { customer_id: string; starts_at: string; status: string; barbers: unknown }[] };

  const stats = (id: string) => {
    const mine = (visits ?? []).filter((v) => v.customer_id === id).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    const counts: Record<string, number> = {};
    mine.forEach((v) => { const n = (v.barbers as { name: string } | null)?.name; if (n) counts[n] = (counts[n] ?? 0) + 1; });
    const fav = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    return { visits: mine.length, last: mine[0]?.starts_at, fav };
  };

  return (
    <div className="animate-in">
      <PageHeader title="Clientes" description="Se agregan solos con cada reserva. Tocá uno para ver su historial." />
      <form className="mb-5 max-w-sm"><Input name="q" defaultValue={term} placeholder="Buscar por nombre, teléfono o email" /></form>
      {(customers ?? []).length === 0 ? <EmptyState title={term ? "Sin resultados" : "Todavía no hay clientes"}>{!term && "Aparecen automáticamente cuando alguien reserva."}</EmptyState> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-ink/45">
              <th className="px-5 py-3 font-medium">Cliente</th><th className="px-3 py-3 font-medium">Visitas</th>
              <th className="px-3 py-3 font-medium">Última visita</th><th className="px-3 py-3 font-medium">Barbero favorito</th><th className="px-3 py-3 font-medium">Puntos</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {(customers ?? []).map((c) => {
                const s = stats(c.id);
                return (
                  <tr key={c.id} className="hover:bg-mist/60">
                    <td className="px-5 py-3"><Link href={`/dashboard/clientes/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                      <p className="text-xs text-ink/45">{c.phone}{c.no_show_count > 0 && <Badge tone="red" className="ml-2">{c.no_show_count} ausencias</Badge>}</p></td>
                    <td className="px-3 py-3 tabular-nums">{s.visits}{s.visits >= 3 && <Badge tone="dark" className="ml-2">Frecuente</Badge>}</td>
                    <td className="px-3 py-3 text-ink/60">{s.last ? formatDate(s.last, shop.timezone, { weekday: undefined, year: "numeric", month: "short" }) : "—"}</td>
                    <td className="px-3 py-3 text-ink/60">{s.fav ?? "—"}</td>
                    <td className="px-3 py-3 tabular-nums">{c.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
