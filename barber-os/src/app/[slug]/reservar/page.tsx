import { notFound } from "next/navigation";
import { getPublicShop } from "@/lib/public-shop";
import { localDateKey } from "@/lib/utils";
import { shopThemeProps } from "@/lib/shop-theme";
import { BookingFlow } from "./booking-flow";

export async function generateMetadata({ params }: PageProps<"/[slug]/reservar">) {
  const data = await getPublicShop((await params).slug);
  return { title: { absolute: data ? `Reservar · ${data.shop.name}` : "Reservar" } };
}

export default async function BookPage({ params, searchParams }: PageProps<"/[slug]/reservar">) {
  const { slug } = await params;
  const { servicio } = await searchParams;
  const data = await getPublicShop(slug);
  if (!data) notFound();
  const { shop, services, barbers, links, hours, barberHours } = data;
  const theme = shopThemeProps(shop);
  return (
    <div {...theme} className={`${theme.className} flex flex-1 flex-col`}>
    <BookingFlow
      shop={{ slug: shop.slug, name: shop.name, logo_url: shop.logo_url, timezone: shop.timezone, currency: shop.currency,
        windowDays: shop.booking_window_days, cancellationHours: shop.cancellation_hours, cancellationPolicy: shop.cancellation_policy, address: shop.address }}
      services={services.filter((s) => links.some((l) => l.service_id === s.id))}
      barbers={barbers} links={links} openWeekdays={[...new Set([...hours.map((h) => h.weekday), ...barberHours.map((h) => h.weekday)])]}
      today={localDateKey(new Date(), shop.timezone)}
      initialService={typeof servicio === "string" ? servicio : undefined}
    />
    </div>
  );
}
