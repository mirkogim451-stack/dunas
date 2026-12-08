import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { CalendarCheck, LayoutDashboard, QrCode, ShieldCheck, Clock3, Users } from "lucide-react";

const features = [
  { icon: CalendarCheck, title: "Reservas en segundos", text: "Tus clientes eligen servicio, barbero y horario disponible real. Sin llamadas, sin superposiciones." },
  { icon: LayoutDashboard, title: "Panel claro", text: "Turnos del día, ingresos, clientes y equipo en un solo lugar, pensado para usar desde el celular." },
  { icon: Users, title: "Clientes que vuelven", text: "Historial de visitas, barbero favorito, notas internas y puntos por cada corte." },
  { icon: Clock3, title: "Horarios a tu medida", text: "Turnos partidos, horario por barbero, feriados y bloqueos puntuales." },
  { icon: QrCode, title: "Tu link y tu QR", text: "Cada barbería tiene su página propia y un QR listo para imprimir en el mostrador." },
  { icon: ShieldCheck, title: "Datos aislados", text: "Cada negocio ve solo su información. Seguridad a nivel base de datos." },
];

export default function Home() {
  return (
    <div className="flex-1">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ButtonLink href="/login" variant="ghost" size="sm">Ingresar</ButtonLink>
          <ButtonLink href="/registro" size="sm">Crear cuenta</ButtonLink>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-5 pt-16 pb-24 sm:pt-28">
        <div className="animate-in max-w-3xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs text-ink/60">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Sistema de reservas para barberías
          </p>
          <h1 className="text-[42px] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-7xl">
            Tu barbería,<br />
            <span className="text-ink/35">en piloto automático.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-ink/55">
            Página propia, reservas online y un panel para manejar agenda, clientes y equipo. Configurado en minutos.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/registro" size="lg">Empezar ahora</ButtonLink>
            {process.env.DEMO_MODE === "1" ? (
              <ButtonLink href="/dashboard" size="lg" variant="secondary">Ver demo del panel</ButtonLink>
            ) : (
              <ButtonLink href="/login" size="lg" variant="secondary">Ya tengo cuenta</ButtonLink>
            )}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-white p-8">
              <Icon className="size-5 text-ink" strokeWidth={1.6} />
              <h3 className="mt-5 font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/55">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-5 py-10 text-xs text-ink/40">© {new Date().getFullYear()} BARBER OS</footer>
    </div>
  );
}
