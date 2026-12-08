import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, MapPin, MessageCircle, Phone, Star, AtSign } from "lucide-react";
import { getPublicShop } from "@/lib/public-shop";
import { formatMoney, WEEKDAYS } from "@/lib/utils";
import { shopThemeProps } from "@/lib/shop-theme";

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const data = await getPublicShop((await params).slug);
  if (!data) return { title: "Barbería no encontrada" };
  return { title: { absolute: data.shop.name }, description: data.shop.tagline ?? data.shop.description ?? `Reservá tu turno en ${data.shop.name}` };
}

export default async function ShopPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const data = await getPublicShop(slug);
  if (!data) notFound();
  const { shop, services, barbers, links, hours, gallery, reviews } = data;
  const bookHref = `/${shop.slug}/reservar`;
  const categories = [...new Set(services.map((s) => s.category ?? ""))];
  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const theme = shopThemeProps(shop);
  const schedule = scheduleSummary(hours);

  return (
    <div {...theme} className={`${theme.className} flex-1`}>
      {/* Portada: foto del local de fondo con degradado negro + color de marca (o el logo si no hay foto) */}
      <section className="relative overflow-hidden bg-hero text-white">
        {shop.cover_url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shop.cover_url} alt="" className="absolute inset-0 size-full object-cover object-[center_12%]" />
            <div aria-hidden className="absolute inset-0 bg-accent opacity-35 mix-blend-multiply" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-hero via-hero/60 to-transparent" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-hero via-transparent to-hero/30" />
          </>
        ) : (
          <div aria-hidden className="absolute -right-32 top-1/3 size-[34rem] rounded-full bg-accent opacity-25 blur-3xl" />
        )}
        <div className={`relative mx-auto grid max-w-5xl items-center gap-12 px-5 sm:grid-cols-[1.2fr_0.8fr] ${shop.cover_url ? "min-h-[82vh] py-16 sm:min-h-[78vh]" : "pb-16 pt-12 sm:pb-20 sm:pt-16"}`}>
          <div className="animate-in">
            {shop.cover_url && shop.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shop.logo_url} alt={`Logo ${shop.name}`} className="mb-8 size-28 rounded-full object-cover shadow-xl shadow-black/50 sm:hidden" />
            )}
            {shop.city && <p className="text-xs font-medium uppercase tracking-[0.3em] text-white/60">Barbería · {shop.city}</p>}
            <h1 className="shop-heading mt-4 text-5xl font-semibold leading-[0.95] tracking-[-0.04em] sm:text-7xl">{shop.name}</h1>
            {shop.tagline && <p className="mt-5 max-w-md text-lg text-white/75">{shop.tagline}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Cta href={bookHref} />
              {services.length > 0 && <a href="#servicios" className="inline-flex h-12 items-center rounded-full px-5 text-[15px] text-white/80 ring-1 ring-white/25 backdrop-blur-sm transition-colors hover:text-white hover:ring-white/50">Ver servicios</a>}
            </div>
            {shop.google_rating && shop.google_reviews_count ? (
              <GoogleRating rating={Number(shop.google_rating)} count={shop.google_reviews_count} href={shop.google_maps_url} />
            ) : reviews.length > 0 && <p className="mt-6 flex items-center gap-1.5 text-sm text-white/80"><Star className="size-4 fill-white" />{avg.toFixed(1)} · {reviews.length} opiniones</p>}
          </div>

          {shop.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shop.logo_url} alt={`Logo ${shop.name}`}
              className={`animate-in mx-auto rounded-full object-cover shadow-2xl shadow-black/60 ${shop.cover_url ? "hidden size-72 sm:block lg:size-[22rem]" : "size-52 sm:size-72"}`} />
          )}
        </div>
      </section>

      {/* Datos rápidos */}
      {(shop.address || schedule || shop.whatsapp) && (
        <div className="border-b border-line">
          <div className="mx-auto grid max-w-5xl gap-px px-5 text-[15px] sm:grid-cols-3">
            {shop.address && <p className="flex items-center gap-3 py-4"><MapPin className="size-4 shrink-0 text-accent-soft" />{shop.address}{shop.city ? `, ${shop.city}` : ""}</p>}
            {schedule && <p className="flex items-center gap-3 py-4"><Clock className="size-4 shrink-0 text-accent-soft" />{schedule}</p>}
            {shop.whatsapp && <a href={`https://wa.me/${shop.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-4 hover:opacity-80"><MessageCircle className="size-4 shrink-0 text-accent-soft" />Consultas por WhatsApp</a>}
          </div>
        </div>
      )}

      {/* Franja con los servicios */}
      {services.length > 0 && (
        <div aria-hidden className="overflow-hidden bg-accent py-3 text-on-accent">
          <div className="marquee flex w-max">
            {[0, 1].map((k) => (
              <p key={k} className="shop-heading flex shrink-0 items-center whitespace-nowrap text-xl">
                {Array.from({ length: 3 }, () => services.map((s) => s.name)).flat().map((n, i) => <span key={i} className="flex items-center"><span className="px-6">{n}</span>✦</span>)}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-20 px-5 py-16">
        {shop.description && <p className="max-w-2xl text-lg leading-relaxed text-ink/70">{shop.description}</p>}

        {/* Servicios */}
        <section id="servicios">
          <h2 className="shop-heading text-2xl font-semibold tracking-tight">Servicios</h2>
          {services.length === 0 ? <p className="mt-4 text-ink/50">Pronto vas a ver los servicios disponibles.</p> : categories.map((cat) => (
            <div key={cat} className="mt-6">
              {cat && <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-ink/40">{cat}</p>}
              <div className="divide-y divide-line border-y border-line">
                {services.filter((s) => (s.category ?? "") === cat).map((s) => (
                  <Link key={s.id} href={`${bookHref}?servicio=${s.id}`} className="group flex items-center gap-4 py-4">
                    {s.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.image_url} alt="" className="size-14 rounded-xl object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{s.name}</p>
                      <p className="text-sm text-ink/50">{s.duration_min} min{s.description ? ` · ${s.description}` : ""}</p>
                    </div>
                    <p className="font-semibold tabular-nums">{formatMoney(s.price, shop.currency)}</p>
                    <span className="hidden text-sm text-ink/40 transition-colors group-hover:text-ink sm:block">Reservar →</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Equipo: si hay un solo barbero, se presenta destacado */}
        {barbers.length === 1 && (() => {
          const b = barbers[0];
          const does = services.filter((sv) => links.some((l) => l.barber_id === b.id && l.service_id === sv.id)).map((sv) => sv.name);
          return (
            <section className="grid items-center gap-10 md:grid-cols-[0.8fr_1fr] md:gap-16">
              <div className="relative mx-auto w-full max-w-[17rem] md:max-w-sm">
                <div aria-hidden className="absolute inset-0 -translate-x-4 translate-y-4 rounded-[2rem] bg-accent" />
                {b.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.photo_url} alt={b.name} className="relative aspect-[4/5] w-full rounded-[2rem] object-cover shadow-2xl shadow-black/50" />
                ) : <div className="relative grid aspect-[4/5] place-items-center rounded-[2rem] bg-mist text-6xl font-semibold text-ink/20">{b.name.slice(0, 1)}</div>}
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.28em] text-accent-soft">Tu barbero</p>
                <h2 className="shop-heading mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{b.name}</h2>
                {b.bio && <p className="mt-4 max-w-md text-lg leading-relaxed text-ink/70">{b.bio}</p>}
                {b.specialties.length > 0 && <p className="mt-3 text-ink/60">{b.specialties.join(" · ")}</p>}
                {does.length > 0 && (
                  <ul className="mt-6 flex flex-wrap gap-2">
                    {does.map((n) => <li key={n} className="rounded-full border border-line px-3.5 py-1.5 text-sm text-ink/80">{n}</li>)}
                  </ul>
                )}
                <Cta href={bookHref} label={`Reservar con ${b.name.split(" ")[0]}`} className="mt-8" />
              </div>
            </section>
          );
        })()}

        {barbers.length > 1 && (
          <section>
            <h2 className="shop-heading text-2xl font-semibold tracking-tight">El equipo</h2>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {barbers.map((b) => (
                <div key={b.id}>
                  <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-mist">
                    {b.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.photo_url} alt={b.name} className="size-full object-cover" />
                    ) : <div className="grid size-full place-items-center bg-gradient-to-br from-accent/35 to-mist text-6xl font-semibold text-ink/50"><span className="shop-heading">{b.name.slice(0, 1)}</span></div>}
                  </div>
                  <p className="mt-3 font-medium">{b.name}</p>
                  {b.specialties.length > 0 && <p className="text-sm text-ink/50">{b.specialties.join(" · ")}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Galería */}
        {gallery.length > 0 && (
          <section>
            <h2 className="shop-heading text-2xl font-semibold tracking-tight">Trabajos</h2>
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {gallery.map((g) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={g.id} src={g.url} alt={g.caption ?? ""} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
              ))}
            </div>
          </section>
        )}

        {/* Opiniones reales */}
        {reviews.length > 0 && (
          <section>
            <h2 className="shop-heading text-2xl font-semibold tracking-tight">Opiniones</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {reviews.map((r) => (
                <figure key={r.id} className="rounded-2xl border border-line p-5">
                  <div className="flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <Star key={i} className={`size-3.5 ${i < r.rating ? "fill-ink" : "text-ink/20"}`} />)}</div>
                  {r.comment && <blockquote className="mt-3 text-[15px] text-ink/75">{r.comment}</blockquote>}
                  <figcaption className="mt-3 text-sm font-medium">{r.author_name}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Ubicación y horarios */}
        <section className="grid gap-10 md:grid-cols-2">
          <div>
            <h2 className="shop-heading text-2xl font-semibold tracking-tight">Horarios</h2>
            <dl className="mt-5 space-y-2.5 text-[15px]">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const list = hours.filter((h) => h.weekday === d).sort((a, b) => a.open_time.localeCompare(b.open_time));
                return (
                  <div key={d} className="flex justify-between border-b border-line pb-2.5">
                    <dt className="text-ink/60">{WEEKDAYS[d]}</dt>
                    <dd className="tabular-nums">{list.length ? list.map((h) => `${h.open_time.slice(0, 5)}–${h.close_time.slice(0, 5)}`).join(" · ") : <span className="text-ink/35">Cerrado</span>}</dd>
                  </div>
                );
              })}
            </dl>
            <div className="mt-6 space-y-2 text-[15px] text-ink/70">
              {shop.address && <p className="flex items-center gap-2"><MapPin className="size-4" />{shop.address}{shop.city ? `, ${shop.city}` : ""}</p>}
              {shop.phone && <a href={`tel:${shop.phone}`} className="flex items-center gap-2 hover:text-ink"><Phone className="size-4" />{shop.phone}</a>}
              {shop.whatsapp && <a href={`https://wa.me/${shop.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-ink"><MessageCircle className="size-4" />Escribinos por WhatsApp</a>}
              {shop.instagram && <a href={`https://instagram.com/${shop.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-ink"><AtSign className="size-4" />@{shop.instagram.replace(/^@/, "")}</a>}
            </div>
          </div>
          {(shop.maps_query || shop.address) && (
            <iframe title={`Mapa de ${shop.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
              className="h-80 w-full rounded-2xl border border-line grayscale md:h-full"
              src={`https://www.google.com/maps?q=${encodeURIComponent(shop.maps_query || `${shop.address} ${shop.city ?? ""}`)}&output=embed`} />
          )}
        </section>

        <section className="rounded-3xl bg-accent px-6 py-14 text-center text-on-accent">
          <h2 className="shop-heading text-3xl font-semibold tracking-tight">¿Listo para tu próximo corte?</h2>
          <p className="mt-2 opacity-70">Reservá en menos de un minuto.</p>
          <Link href={bookHref} className="mt-7 inline-flex h-12 items-center rounded-full bg-on-accent px-7 font-medium text-accent">Reservar turno</Link>
        </section>
      </div>

      <footer className="border-t border-line py-8 text-center text-xs text-ink/40">
        <Link href="/reserva" className="hover:text-ink">¿Ya reservaste? Gestioná tu turno</Link> · Reservas con <Link href="/" className="hover:text-ink">BARBER OS</Link>
      </footer>

      {/* CTA fija en móvil */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas/90 p-3 backdrop-blur sm:hidden">
        <Cta href={bookHref} className="w-full" />
      </div>
    </div>
  );
}

function Cta({ href, label = "Reservar turno", className = "" }: { href: string; label?: string; className?: string }) {
  return (
    <Link href={href}
      className={`inline-flex h-12 items-center justify-center rounded-full bg-accent px-7 text-[15px] font-medium text-on-accent transition-transform active:scale-[0.98] ${className}`}>
      {label}
    </Link>
  );
}

/** "Mar a Sáb · 10:00–20:00" cuando los días abiertos son consecutivos y con el mismo horario. */
function scheduleSummary(hours: { weekday: number; open_time: string; close_time: string }[]) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const byDay = order.map((d) => hours.filter((h) => h.weekday === d).sort((a, b) => a.open_time.localeCompare(b.open_time))
    .map((h) => `${h.open_time.slice(0, 5)}–${h.close_time.slice(0, 5)}`).join(" · "));
  const open = order.map((_, i) => i).filter((i) => byDay[i]);
  if (open.length === 0) return null;
  const contiguous = open.every((i, k) => k === 0 || i === open[k - 1] + 1);
  const same = open.every((i) => byDay[i] === byDay[open[0]]);
  if (!contiguous || !same) return null;
  const short = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const days = open.length === 1 ? short[open[0]] : `${short[open[0]]} a ${short[open[open.length - 1]]}`;
  return `${days} · ${byDay[open[0]]}`;
}

/** Calificación de Google en una línea; enlaza a la ficha para leer las reseñas allá. */
function GoogleRating({ rating, count, href }: { rating: number; count: number; href: string | null }) {
  const content = (
    <>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => <Star key={i} className={`size-4 ${i < Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-white/30"}`} />)}
      </span>
      <span><b className="font-semibold text-white">{rating.toFixed(1).replace(".", ",")}</b> · {count.toLocaleString("es-AR")} reseñas en Google</span>
    </>
  );
  const cls = "mt-7 inline-flex items-center gap-2.5 text-sm text-white/75";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`${rating} de 5 estrellas, ${count} reseñas en Google`} className={`${cls} transition-colors hover:text-white`}>{content}</a>
  ) : <p className={cls}>{content}</p>;
}
