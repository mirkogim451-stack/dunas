import Link from "next/link";
import { DashboardNav } from "@/components/dashboard/nav";
import { getProfile, requireShop } from "@/lib/session";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const { shop, shops, user, demo } = await requireShop();
  const profile = await getProfile();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <DashboardNav shop={{ id: shop.id, name: shop.name, slug: shop.slug, logo_url: shop.logo_url }} shops={shops.map((s) => ({ id: s.id, name: s.name }))}
        isSuperAdmin={!!profile?.is_super_admin} userEmail={user.email ?? ""} demo={demo} />
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12 lg:py-10">
        {demo && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white">
            <span>Vista previa sin sesión · Barbería de ejemplo con datos ficticios. Los cambios se guardan pero cualquiera con la vista previa puede verlos.</span>
            <Link href="/registro" className="font-medium underline underline-offset-4">Crear mi cuenta</Link>
          </div>
        )}
        {shop.status === "suspended" && (
          <div className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Esta barbería está suspendida: su página pública no acepta reservas. Contactá a soporte.
          </div>
        )}
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
