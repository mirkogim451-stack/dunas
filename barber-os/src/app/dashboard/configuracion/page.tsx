import QRCode from "qrcode";
import { requireShopAdmin } from "@/lib/session";
import { Card, CardHeader, PageHeader, Badge } from "@/components/ui/card";
import { env } from "@/lib/env";
import { paymentsConfigured } from "@/lib/integrations/payments";
import { ProfileForm, HoursForm, PoliciesForm } from "./forms";
import { Gallery } from "./gallery";

export const metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const { supabase, shop } = await requireShopAdmin();
  const [{ data: hours }, { data: gallery }, { data: plan }] = await Promise.all([
    supabase.from("business_hours").select("weekday, open_time, close_time").eq("barbershop_id", shop.id),
    supabase.from("gallery_images").select("id, url").eq("barbershop_id", shop.id).order("sort").order("created_at"),
    supabase.from("plans").select("name").eq("id", shop.plan_id).single(),
  ]);
  const publicUrl = `${env.siteUrl}/${shop.slug}`;
  const qrSvg = await QRCode.toString(`${publicUrl}/reservar`, { type: "svg", margin: 1, color: { dark: "#0b0b0c", light: "#ffffff" } });
  const qrPng = await QRCode.toDataURL(`${publicUrl}/reservar`, { width: 1024, margin: 2 });

  return (
    <div className="animate-in space-y-6">
      <PageHeader title="Configuración" description="Lo que ven tus clientes y cómo funcionan las reservas." action={<Badge tone="dark">Plan {plan?.name ?? shop.plan_id}</Badge>} />

      <Card>
        <CardHeader title="Enlace público y QR" description="Compartilo en Instagram, WhatsApp o imprimí el QR para el mostrador." />
        <div className="flex flex-wrap items-center gap-6 px-5 pb-5">
          <div className="size-36 rounded-xl border border-line p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <div className="space-y-3 text-sm">
            <p className="font-mono text-[13px]">{publicUrl}</p>
            <div className="flex flex-wrap gap-3">
              <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="font-medium underline-offset-4 hover:underline">Abrir página</a>
              <a href={qrPng} download={`qr-${shop.slug}.png`} className="font-medium underline-offset-4 hover:underline">Descargar QR (PNG)</a>
            </div>
            <p className="text-xs text-ink/45">El QR abre directamente el flujo de reserva.</p>
          </div>
        </div>
      </Card>

      <Card><CardHeader title="Datos de la barbería" /><div className="px-5 pb-5"><ProfileForm shop={shop} host={env.siteUrl.replace(/^https?:\/\//, "")} /></div></Card>
      <Card><CardHeader title="Horario de atención" /><div className="px-5 pb-5"><HoursForm hours={hours ?? []} /></div></Card>
      <Card><CardHeader title="Reservas, cancelaciones y pagos" /><div className="px-5 pb-5"><PoliciesForm shop={shop} paymentsReady={paymentsConfigured()} /></div></Card>
      <Card><CardHeader title="Galería de trabajos" description="Se muestra en tu página pública." /><div className="px-5 pb-5"><Gallery shopId={shop.id} images={gallery ?? []} /></div></Card>
    </div>
  );
}
