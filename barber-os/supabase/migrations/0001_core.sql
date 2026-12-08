-- BARBER OS — esquema núcleo (multi-tenant)
-- Cada fila de negocio lleva barbershop_id y queda protegida por RLS.

create extension if not exists btree_gist with schema extensions;

-- ───────────────────────── Planes ─────────────────────────
create table public.plans (
  id text primary key,                 -- starter | pro | business
  name text not null,
  price_monthly numeric(12,2) not null default 0,
  currency text not null default 'ARS',
  features jsonb not null default '[]'::jsonb,
  sort int not null default 0
);

insert into public.plans (id, name, price_monthly, features, sort) values
  ('starter', 'Starter', 0, '["public_page","online_booking","basic_clients","qr"]', 1),
  ('pro', 'Pro', 0, '["public_page","online_booking","basic_clients","qr","stats","reminders","loyalty","waitlist"]', 2),
  ('business', 'Business', 0, '["public_page","online_booking","basic_clients","qr","stats","reminders","loyalty","waitlist","advanced_team","reports","branding"]', 3);
-- Los precios quedan en 0 a propósito: los define el dueño del SaaS desde el panel super admin.

-- ───────────────────────── Perfiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ───────────────────────── Barberías ─────────────────────────
create table public.barbershops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (char_length(name) between 2 and 80),
  tagline text,
  description text,
  address text,
  city text,
  maps_query text,
  phone text,
  whatsapp text,
  instagram text,
  email text,
  logo_url text,
  cover_url text,
  accent_color text not null default '#111111' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  timezone text not null default 'America/Argentina/Buenos_Aires',
  currency text not null default 'ARS',
  slot_interval_min int not null default 15 check (slot_interval_min in (5,10,15,20,30,60)),
  min_notice_min int not null default 60 check (min_notice_min >= 0),
  booking_window_days int not null default 30 check (booking_window_days between 1 and 365),
  cancellation_hours int not null default 2 check (cancellation_hours >= 0),
  cancellation_policy text,
  deposit_required boolean not null default false,
  deposit_percent int not null default 0 check (deposit_percent between 0 and 100),
  payment_methods text[] not null default array['efectivo']::text[],
  plan_id text not null default 'starter' references public.plans(id),
  status text not null default 'active' check (status in ('active','suspended')),
  owner_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','barber')),
  created_at timestamptz not null default now(),
  primary key (barbershop_id, user_id)
);
create index on public.memberships (user_id);

-- Horario general del local (0 = domingo … 6 = sábado). Varias filas por día = turno partido / descanso.
create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  open_time time not null,
  close_time time not null,
  check (close_time > open_time)
);
create index on public.business_hours (barbershop_id, weekday);

-- ───────────────────────── Equipo y servicios ─────────────────────────
create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 2 and 60),
  bio text,
  photo_url text,
  specialties text[] not null default '{}',
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.barbers (barbershop_id);

-- Comisiones: dato interno, separado de la tabla pública de barberos.
create table public.barber_commissions (
  barber_id uuid primary key references public.barbers(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  commission_percent numeric(5,2) not null default 0 check (commission_percent between 0 and 100)
);

-- Horario propio de cada barbero. Si un barbero no tiene filas, usa el horario del local.
create table public.barber_hours (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index on public.barber_hours (barber_id, weekday);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text,
  category text,
  price numeric(12,2) not null check (price >= 0),
  duration_min int not null check (duration_min between 5 and 480),
  image_url text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.services (barbershop_id);

create table public.barber_services (
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  primary key (barber_id, service_id)
);

-- Bloqueos: feriados (barber_id null = todo el local), vacaciones, descansos puntuales.
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid references public.barbers(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);
create index on public.time_off (barbershop_id, starts_at);

-- ───────────────────────── Clientes y reservas ─────────────────────────
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  phone text not null,
  email text,
  notes text,
  preferred_cut text,
  no_show_count int not null default 0,
  points int not null default 0,
  created_at timestamptz not null default now(),
  unique (barbershop_id, phone)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id),
  service_id uuid not null references public.services(id),
  customer_id uuid not null references public.customers(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed'
    check (status in ('pending','confirmed','completed','cancelled','no_show')),
  price numeric(12,2) not null,
  deposit_amount numeric(12,2) not null default 0,
  deposit_status text not null default 'none' check (deposit_status in ('none','pending','paid','refunded')),
  code text not null unique,
  source text not null default 'online' check (source in ('online','manual')),
  notes text,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (ends_at > starts_at),
  -- Garantía a nivel base de datos: un barbero no puede tener dos turnos activos superpuestos.
  constraint bookings_no_overlap exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending','confirmed'))
);
create index on public.bookings (barbershop_id, starts_at);
create index on public.bookings (customer_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  booking_id uuid unique references public.bookings(id) on delete set null,
  author_name text not null,
  rating int not null check (rating between 1 and 5),
  comment text,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  url text not null,
  caption text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  barber_id uuid references public.barbers(id) on delete set null,
  desired_date date not null,
  name text not null,
  phone text not null,
  email text,
  status text not null default 'waiting' check (status in ('waiting','contacted','booked','expired')),
  created_at timestamptz not null default now()
);
create index on public.waitlist (barbershop_id, desired_date);

-- Registro de notificaciones: solo se marca "sent" cuando un proveedor real respondió OK.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,
  channel text not null check (channel in ('email','whatsapp')),
  kind text not null,
  recipient text not null,
  status text not null check (status in ('sent','failed','skipped')),
  detail text,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Helpers de permisos ─────────────────────────
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.member_role(shop uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.memberships where barbershop_id = shop and user_id = auth.uid()
$$;

create or replace function public.is_member(shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.member_role(shop) is not null or public.is_super_admin()
$$;

create or replace function public.is_shop_admin(shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.member_role(shop) in ('owner','admin') or public.is_super_admin()
$$;

-- ───────────────────────── RLS ─────────────────────────
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.barbershops enable row level security;
alter table public.memberships enable row level security;
alter table public.business_hours enable row level security;
alter table public.barbers enable row level security;
alter table public.barber_hours enable row level security;
alter table public.services enable row level security;
alter table public.barber_services enable row level security;
alter table public.time_off enable row level security;
alter table public.customers enable row level security;
alter table public.bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.gallery_images enable row level security;
alter table public.waitlist enable row level security;
alter table public.notifications enable row level security;
alter table public.barber_commissions enable row level security;

create policy plans_read on public.plans for select using (true);
create policy plans_admin on public.plans for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_super_admin());
create policy profiles_self_update on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and is_super_admin = (select p.is_super_admin from public.profiles p where p.id = auth.uid()));

-- Datos públicos de la vitrina: solo barberías activas.
create policy shops_public_read on public.barbershops for select
  using (status = 'active' or public.is_member(id));
create policy shops_admin_update on public.barbershops for update
  using (public.is_shop_admin(id)) with check (public.is_shop_admin(id));
create policy shops_super_delete on public.barbershops for delete using (public.is_super_admin());
-- La creación se hace por la función create_barbershop (valida y crea la membresía).

create policy memberships_read on public.memberships for select
  using (user_id = auth.uid() or public.is_shop_admin(barbershop_id));
create policy memberships_admin on public.memberships for all
  using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id) and role <> 'owner');

-- Tablas de vitrina: lectura pública si la barbería está activa; escritura solo admins.
do $$
declare t text;
begin
  foreach t in array array['business_hours','barbers','barber_hours','services','barber_services','gallery_images'] loop
    execute format($f$
      create policy %1$s_public_read on public.%1$s for select using (
        exists (select 1 from public.barbershops b where b.id = barbershop_id and b.status = 'active')
        or public.is_member(barbershop_id));
      create policy %1$s_admin_write on public.%1$s for all
        using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));
    $f$, t);
  end loop;
end $$;

create policy reviews_public_read on public.reviews for select using (visible or public.is_member(barbershop_id));
create policy reviews_admin on public.reviews for update using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

-- Datos privados del negocio: solo miembros.
create policy time_off_member_read on public.time_off for select using (public.is_member(barbershop_id));
create policy time_off_admin_write on public.time_off for all using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy customers_member on public.customers for select using (public.is_member(barbershop_id));
create policy customers_admin_write on public.customers for all using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));

create policy bookings_member_read on public.bookings for select using (public.is_member(barbershop_id));
create policy bookings_member_write on public.bookings for all using (public.is_member(barbershop_id)) with check (public.is_member(barbershop_id));

create policy waitlist_member on public.waitlist for all using (public.is_member(barbershop_id)) with check (public.is_member(barbershop_id));
create policy commissions_member_read on public.barber_commissions for select using (public.is_member(barbershop_id));
create policy commissions_admin_write on public.barber_commissions for all using (public.is_shop_admin(barbershop_id)) with check (public.is_shop_admin(barbershop_id));
create policy notifications_member on public.notifications for select using (public.is_member(barbershop_id));
create policy notifications_member_insert on public.notifications for insert with check (public.is_member(barbershop_id));
