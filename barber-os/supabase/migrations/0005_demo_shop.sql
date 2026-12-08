-- Barbería de demostración: se puede ver y editar sin iniciar sesión (solo ella).
-- Sirve para la vista previa del panel. Para quitarla: delete from barbershops where is_demo;
alter table public.barbershops add column is_demo boolean not null default false;
alter table public.barbershops alter column owner_id drop not null;
alter table public.barbershops add constraint barbershops_owner_required check (is_demo or owner_id is not null);

create or replace function public.is_demo_shop(shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_demo from public.barbershops where id = shop), false)
$$;

create or replace function public.is_member(shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.member_role(shop) is not null or public.is_super_admin() or public.is_demo_shop(shop)
$$;

create or replace function public.is_shop_admin(shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.member_role(shop) in ('owner','admin') or public.is_super_admin() or public.is_demo_shop(shop)
$$;

-- Nadie puede convertir una barbería real en demo desde la API (solo el dueño de la base vía SQL).
create or replace function public._guard_demo_flag()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_demo is distinct from old.is_demo and current_user in ('anon','authenticated') then
    raise exception 'FORBIDDEN';
  end if;
  return new;
end $$;
create trigger barbershops_guard_demo before update on public.barbershops
  for each row execute function public._guard_demo_flag();
revoke execute on function public._guard_demo_flag() from public, anon, authenticated;
