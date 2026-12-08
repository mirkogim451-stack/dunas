"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CalendarDays, Home, Scissors, Settings, Users, UserRound, ListOrdered, Menu, X, ExternalLink, Shield, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { signOut } from "@/app/auth-actions";
import { switchShop } from "@/app/dashboard/actions";

const items = [
  { href: "/dashboard", label: "Inicio", icon: Home },
  { href: "/dashboard/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/dashboard/clientes", label: "Clientes", icon: Users },
  { href: "/dashboard/barberos", label: "Barberos", icon: UserRound },
  { href: "/dashboard/servicios", label: "Servicios", icon: Scissors },
  { href: "/dashboard/espera", label: "Lista de espera", icon: ListOrdered },
  { href: "/dashboard/configuracion", label: "Configuración", icon: Settings },
];

type Props = { shop: { id: string; name: string; slug: string; logo_url?: string | null }; shops: { id: string; name: string }[]; isSuperAdmin: boolean; userEmail: string; demo?: boolean };

function NavLinks({ onNavigate, isSuperAdmin }: { onNavigate?: () => void; isSuperAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/dashboard" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} onClick={onNavigate}
            className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] transition-colors",
              active ? "bg-white font-medium text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-ink/55 hover:text-ink hover:bg-white/60")}>
            <Icon className="size-4" strokeWidth={1.8} /> {label}
          </Link>
        );
      })}
      {isSuperAdmin && (
        <Link href="/admin" onClick={onNavigate} className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-ink/55 hover:text-ink">
          <Shield className="size-4" strokeWidth={1.8} /> Super admin
        </Link>
      )}
    </nav>
  );
}

function ShopBlock({ shop, shops }: Pick<Props, "shop" | "shops">) {
  return (
    <div className="space-y-2">
      {shop.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shop.logo_url} alt={`Logo ${shop.name}`} className="mx-3 mb-1 size-14 rounded-full object-cover" />
      )}
      {shops.length > 1 ? (
        <form action={switchShop}>
          <select name="shop" defaultValue={shop.id} onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className="w-full rounded-lg border border-line bg-white px-2.5 py-2 text-sm font-medium">
            {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </form>
      ) : (
        <p className="truncate px-3 text-sm font-semibold">{shop.name}</p>
      )}
      <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 text-xs text-ink/45 hover:text-ink">
        Ver página pública <ExternalLink className="size-3" />
      </a>
    </div>
  );
}

export function DashboardNav(props: Props) {
  const [open, setOpen] = useState(false);
  const footer = (
    <div className="space-y-1 border-t border-line pt-4">
      <p className="truncate px-3 text-xs text-ink/40">{props.userEmail}</p>
      {props.demo ? (
        <Link href="/login" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-ink/55 hover:text-ink">
          <LogOut className="size-4" strokeWidth={1.8} /> Ingresar con mi cuenta
        </Link>
      ) : (
        <form action={signOut}>
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-ink/55 hover:text-ink">
            <LogOut className="size-4" strokeWidth={1.8} /> Cerrar sesión
          </button>
        </form>
      )}
    </div>
  );
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 border-r border-line bg-mist/60 p-4 lg:flex">
        <div className="px-3 pt-1"><Logo href="/dashboard" /></div>
        <ShopBlock shop={props.shop} shops={props.shops} />
        <div className="flex-1"><NavLinks isSuperAdmin={props.isSuperAdmin} /></div>
        {footer}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo href="/dashboard" />
        <button aria-label="Abrir menú" onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-mist"><Menu className="size-5" /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/20 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="animate-in absolute inset-y-0 left-0 flex w-72 flex-col gap-6 bg-paper p-4">
            <div className="flex items-center justify-between px-3"><Logo href="/dashboard" />
              <button aria-label="Cerrar menú" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-mist"><X className="size-5" /></button>
            </div>
            <ShopBlock shop={props.shop} shops={props.shops} />
            <div className="flex-1"><NavLinks isSuperAdmin={props.isSuperAdmin} onNavigate={() => setOpen(false)} /></div>
            {footer}
          </div>
        </div>
      )}
    </>
  );
}
