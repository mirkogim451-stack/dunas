import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/session";
import { formatDate, formatMoney } from "@/lib/utils";
import { setPlanPrice, setShopPlan, setShopStatus } from "./actions";

export const metadata = { title: "Super admin" };

export default async function AdminPage() {
  const profile = await getProfile();
  if (!profile?.is_super_admin) notFound();
  const supabase = await createClient();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const [{ data: stats }, { data: shops }, { data: plans }, { data: bookings }] = await Promise.all([
    supabase.rpc("platform_stats"),
    supabase.from("barbershops").select("id, name, slug, city, plan_id, status, created_at").order("created_at", { ascending: false }),
    supabase.from("plans").select("*").order("sort"),
    supabase.from("bookings").select("barbershop_id").gte("created_at", since.toISOString()),
  ]);
  const s = (stats ?? {}) as Record<string, number>;
  const count = (id: string) => (bookings ?? []).filter((b) => b.barbershop_id === id).length;
  const mrr = (shops ?? []).filter((x) => x.status === "active").reduce((sum, x) => sum + Number((plans ?? []).find((p) => p.id === x.plan_id)?.price_monthly ?? 0), 0);

  return (
    <div className="flex-1">
      <header className="flex items-center justify-between border-b border-line px-5 py-4"><Logo href="/dashboard" /><Badge tone="dark">Super admin</Badge></header>
      <main className="mx-auto max-w-6xl space-y-6 px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Plataforma</h1>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {[["Barberías", s.shops], ["Activas", s.active_shops], ["Usuarios", s.users], ["Reservas", s.bookings_total], ["Reservas 30d", s.bookings_30d], ["Clientes finales", s.customers]].map(([l, v]) => (
            <Card key={String(l)} className="p-4"><p className="text-xs text-ink/50">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v ?? 0}</p></Card>
          ))}
        </div>

        <Card>
          <CardHeader title="Planes" description={`Facturación mensual estimada (barberías activas × precio de plan): ${formatMoney(mrr)}. El cobro automático de suscripciones requiere integrar el proveedor de pagos.`} />
          <div className="grid gap-3 px-5 pb-5 md:grid-cols-3">
            {(plans ?? []).map((p) => (
              <form key={p.id} action={setPlanPrice} className="rounded-xl border border-line p-4">
                <input type="hidden" name="id" value={p.id} />
                <p className="font-medium">{p.name}</p>
                <p className="mt-1 text-xs text-ink/45">{(p.features as string[]).join(", ")}</p>
                <div className="mt-3 flex gap-2"><Input name="price" type="number" min={0} defaultValue={p.price_monthly} className="h-9" /><Button size="sm" variant="secondary">Guardar</Button></div>
              </form>
            ))}
          </div>
        </Card>

        <Card className="overflow-x-auto">
          <CardHeader title="Barberías" />
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-y border-line text-left text-xs text-ink/45">
              <th className="px-5 py-2.5 font-medium">Barbería</th><th className="px-3 font-medium">Alta</th><th className="px-3 font-medium">Reservas 30d</th><th className="px-3 font-medium">Plan</th><th className="px-3 font-medium">Estado</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {(shops ?? []).map((x) => (
                <tr key={x.id}>
                  <td className="px-5 py-3"><a href={`/${x.slug}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">{x.name}</a><p className="text-xs text-ink/45">/{x.slug}{x.city ? ` · ${x.city}` : ""}</p></td>
                  <td className="px-3 text-ink/60">{formatDate(x.created_at, "America/Argentina/Buenos_Aires", { weekday: undefined, year: "numeric", month: "short" })}</td>
                  <td className="px-3 tabular-nums">{count(x.id)}</td>
                  <td className="px-3">
                    <form action={setShopPlan} className="flex gap-1.5"><input type="hidden" name="id" value={x.id} />
                      <select name="plan" defaultValue={x.plan_id} className="rounded-lg border border-line px-2 py-1">{(plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                      <Button size="sm" variant="ghost">Aplicar</Button></form>
                  </td>
                  <td className="px-3">
                    <form action={setShopStatus} className="flex items-center gap-2"><input type="hidden" name="id" value={x.id} />
                      <Badge tone={x.status === "active" ? "green" : "red"}>{x.status === "active" ? "Activa" : "Suspendida"}</Badge>
                      <Button size="sm" variant="ghost" name="status" value={x.status === "active" ? "suspended" : "active"}>{x.status === "active" ? "Suspender" : "Reactivar"}</Button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </main>
    </div>
  );
}
