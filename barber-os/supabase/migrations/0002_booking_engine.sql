-- BARBER OS — motor de reservas.
-- El público nunca escribe tablas directamente: todo pasa por estas funciones,
-- que validan disponibilidad real y dejan que la restricción de exclusión impida duplicados.

-- ───────── Disponibilidad (interna) ─────────
create or replace function public._slots(p_shop uuid, p_service uuid, p_barber uuid, p_date date)
returns table (slot timestamptz, barber_id uuid)
language sql stable security definer set search_path = public as $$
  with shop as (
    select * from barbershops where id = p_shop and status = 'active'
  ),
  svc as (
    select * from services where id = p_service and barbershop_id = p_shop and active
  ),
  eligible as (
    select b.id from barbers b
    join barber_services bs on bs.barber_id = b.id and bs.service_id = p_service
    where b.barbershop_id = p_shop and b.active and (p_barber is null or b.id = p_barber)
  ),
  windows as (
    select e.id as barber_id, bh.start_time as st, bh.end_time as et
    from eligible e
    join barber_hours bh on bh.barber_id = e.id and bh.weekday = extract(dow from p_date)::int
    union all
    select e.id, h.open_time, h.close_time
    from eligible e
    join business_hours h on h.barbershop_id = p_shop and h.weekday = extract(dow from p_date)::int
    where not exists (select 1 from barber_hours x where x.barber_id = e.id)
  ),
  cand as (
    select w.barber_id,
           (t at time zone shop.timezone) as slot_start,
           ((t + make_interval(mins => svc.duration_min)) at time zone shop.timezone) as slot_end,
           shop.min_notice_min, shop.booking_window_days, shop.timezone
    from windows w, shop, svc,
         generate_series(p_date + w.st,
                          p_date + w.et - make_interval(mins => svc.duration_min),
                          make_interval(mins => shop.slot_interval_min)) as t
  )
  select c.slot_start, c.barber_id
  from cand c
  where c.slot_start >= now() + make_interval(mins => c.min_notice_min)
    and p_date <= (now() at time zone c.timezone)::date + c.booking_window_days
    and not exists (
      select 1 from bookings bk
      where bk.barber_id = c.barber_id and bk.status in ('pending','confirmed')
        and tstzrange(bk.starts_at, bk.ends_at, '[)') && tstzrange(c.slot_start, c.slot_end, '[)'))
    and not exists (
      select 1 from time_off o
      where o.barbershop_id = p_shop and (o.barber_id is null or o.barber_id = c.barber_id)
        and tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(c.slot_start, c.slot_end, '[)'))
  order by 1, 2
$$;
revoke execute on function public._slots(uuid, uuid, uuid, date) from public, anon, authenticated;

-- ───────── Disponibilidad (pública) ─────────
create or replace function public.get_available_slots(p_slug text, p_service_id uuid, p_barber_id uuid, p_date date)
returns table (slot timestamptz, barber_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_shop uuid;
begin
  select id into v_shop from barbershops where slug = lower(p_slug) and status = 'active';
  if v_shop is null then raise exception 'SHOP_NOT_FOUND'; end if;
  return query select s.slot, s.barber_id from public._slots(v_shop, p_service_id, p_barber_id, p_date) s;
end $$;
grant execute on function public.get_available_slots(text, uuid, uuid, date) to anon, authenticated;

-- ───────── Utilidades ─────────
create or replace function public._normalize_phone(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g')
$$;

create or replace function public._new_booking_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..7 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end $$;

create or replace function public._upsert_customer(p_shop uuid, p_name text, p_phone text, p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into customers (barbershop_id, name, phone, email)
  values (p_shop, p_name, p_phone, nullif(p_email, ''))
  on conflict (barbershop_id, phone) do update
    set name = excluded.name,
        email = coalesce(excluded.email, customers.email)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public._upsert_customer(uuid, text, text, text) from public, anon, authenticated;

-- ───────── Crear reserva (público, invitado) ─────────
create or replace function public.create_booking(
  p_slug text, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_email text, p_notes text default null)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  v_shop barbershops%rowtype;
  v_svc services%rowtype;
  v_barber uuid;
  v_customer uuid;
  v_phone text := public._normalize_phone(p_phone);
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_local_date date;
  v_code text;
  v_id uuid;
  v_deposit numeric(12,2) := 0;
  v_active int;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'INVALID_NAME'; end if;
  if char_length(regexp_replace(v_phone, '\D', '', 'g')) not between 8 and 15 then raise exception 'INVALID_PHONE'; end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_EMAIL'; end if;

  select * into v_shop from barbershops where slug = lower(p_slug) and status = 'active';
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;
  select * into v_svc from services where id = p_service_id and barbershop_id = v_shop.id and active;
  if not found then raise exception 'SERVICE_NOT_FOUND'; end if;

  -- Antiabuso: máximo 3 turnos futuros activos por teléfono y barbería.
  select count(*) into v_active from bookings b join customers c on c.id = b.customer_id
  where b.barbershop_id = v_shop.id and c.phone = v_phone
    and b.status in ('pending','confirmed') and b.starts_at > now();
  if v_active >= 3 then raise exception 'TOO_MANY_ACTIVE_BOOKINGS'; end if;

  v_local_date := (p_starts_at at time zone v_shop.timezone)::date;

  -- El horario debe existir en la disponibilidad real. Con "cualquiera", se elige el barbero
  -- disponible con menos turnos ese día (reparto equilibrado).
  select s.barber_id into v_barber
  from public._slots(v_shop.id, v_svc.id, p_barber_id, v_local_date) s
  where s.slot = p_starts_at
  order by (select count(*) from bookings b where b.barber_id = s.barber_id
              and b.status in ('pending','confirmed')
              and (b.starts_at at time zone v_shop.timezone)::date = v_local_date), random()
  limit 1;
  if v_barber is null then raise exception 'SLOT_UNAVAILABLE'; end if;

  v_customer := public._upsert_customer(v_shop.id, v_name, v_phone, v_email);

  if v_shop.deposit_required and v_shop.deposit_percent > 0 then
    v_deposit := round(v_svc.price * v_shop.deposit_percent / 100.0, 2);
  end if;

  loop
    v_code := public._new_booking_code();
    begin
      insert into bookings (barbershop_id, barber_id, service_id, customer_id, starts_at, ends_at,
                            status, price, deposit_amount, deposit_status, code, source, notes)
      values (v_shop.id, v_barber, v_svc.id, v_customer, p_starts_at,
              p_starts_at + make_interval(mins => v_svc.duration_min),
              case when v_deposit > 0 then 'pending' else 'confirmed' end,
              v_svc.price, v_deposit, case when v_deposit > 0 then 'pending' else 'none' end,
              v_code, 'online', nullif(left(btrim(coalesce(p_notes, '')), 500), ''))
      returning id into v_id;
      exit;
    exception
      when unique_violation then continue;          -- colisión de código: se genera otro
      when exclusion_violation then raise exception 'SLOT_UNAVAILABLE';  -- otra persona lo tomó
    end;
  end loop;

  return json_build_object('id', v_id, 'code', v_code, 'starts_at', p_starts_at,
    'barber_id', v_barber, 'deposit_amount', v_deposit,
    'status', case when v_deposit > 0 then 'pending' else 'confirmed' end);
end $$;
grant execute on function public.create_booking(text, uuid, uuid, timestamptz, text, text, text, text) to anon, authenticated;

-- ───────── Consultar / cancelar / reprogramar (código + teléfono) ─────────
create or replace function public._find_booking(p_code text, p_phone text)
returns uuid language sql stable security definer set search_path = public as $$
  select b.id from bookings b join customers c on c.id = b.customer_id
  where b.code = upper(btrim(p_code)) and c.phone = public._normalize_phone(p_phone)
$$;
revoke execute on function public._find_booking(text, text) from public, anon, authenticated;

create or replace function public.get_booking(p_code text, p_phone text)
returns json language plpgsql stable security definer set search_path = public as $$
declare v_id uuid; r json;
begin
  v_id := public._find_booking(p_code, p_phone);
  if v_id is null then raise exception 'BOOKING_NOT_FOUND'; end if;
  select json_build_object(
    'code', b.code, 'status', b.status, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
    'price', b.price, 'deposit_amount', b.deposit_amount, 'deposit_status', b.deposit_status,
    'service_id', s.id, 'service_name', s.name, 'duration_min', s.duration_min,
    'barber_id', br.id, 'barber_name', br.name, 'customer_name', c.name,
    'shop_name', sh.name, 'shop_slug', sh.slug, 'shop_address', sh.address,
    'timezone', sh.timezone, 'currency', sh.currency,
    'cancellation_hours', sh.cancellation_hours, 'cancellation_policy', sh.cancellation_policy,
    'can_modify', b.status in ('pending','confirmed')
                  and b.starts_at - now() >= make_interval(hours => sh.cancellation_hours))
  into r
  from bookings b join services s on s.id = b.service_id join barbers br on br.id = b.barber_id
  join customers c on c.id = b.customer_id join barbershops sh on sh.id = b.barbershop_id
  where b.id = v_id;
  return r;
end $$;
grant execute on function public.get_booking(text, text) to anon, authenticated;

create or replace function public.cancel_booking(p_code text, p_phone text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid; v_ok boolean;
begin
  v_id := public._find_booking(p_code, p_phone);
  if v_id is null then raise exception 'BOOKING_NOT_FOUND'; end if;
  select b.status in ('pending','confirmed') and b.starts_at - now() >= make_interval(hours => sh.cancellation_hours)
    into v_ok from bookings b join barbershops sh on sh.id = b.barbershop_id where b.id = v_id;
  if not v_ok then raise exception 'CANNOT_MODIFY'; end if;
  update bookings set status = 'cancelled', cancelled_at = now() where id = v_id;
end $$;
grant execute on function public.cancel_booking(text, text) to anon, authenticated;

create or replace function public.reschedule_booking(p_code text, p_phone text, p_new_start timestamptz)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid; v_b bookings%rowtype; v_shop barbershops%rowtype; v_dur int;
begin
  v_id := public._find_booking(p_code, p_phone);
  if v_id is null then raise exception 'BOOKING_NOT_FOUND'; end if;
  select * into v_b from bookings where id = v_id for update;
  select * into v_shop from barbershops where id = v_b.barbershop_id;
  if v_b.status not in ('pending','confirmed')
     or v_b.starts_at - now() < make_interval(hours => v_shop.cancellation_hours) then
    raise exception 'CANNOT_MODIFY';
  end if;
  select duration_min into v_dur from services where id = v_b.service_id;

  -- Se libera temporalmente el turno actual para evaluar el nuevo horario con el mismo barbero.
  update bookings set status = 'cancelled' where id = v_id;
  if not exists (
    select 1 from public._slots(v_b.barbershop_id, v_b.service_id, v_b.barber_id,
                                (p_new_start at time zone v_shop.timezone)::date) s
    where s.slot = p_new_start
  ) then
    raise exception 'SLOT_UNAVAILABLE';   -- revierte toda la transacción, el turno original queda intacto
  end if;
  begin
    update bookings set status = v_b.status, starts_at = p_new_start,
      ends_at = p_new_start + make_interval(mins => v_dur), cancelled_at = null where id = v_id;
  exception when exclusion_violation then raise exception 'SLOT_UNAVAILABLE';
  end;
  return json_build_object('code', v_b.code, 'starts_at', p_new_start);
end $$;
grant execute on function public.reschedule_booking(text, text, timestamptz) to anon, authenticated;

-- ───────── Lista de espera ─────────
create or replace function public.join_waitlist(
  p_slug text, p_service_id uuid, p_barber_id uuid, p_date date, p_name text, p_phone text, p_email text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_shop uuid; v_phone text := public._normalize_phone(p_phone);
begin
  select id into v_shop from barbershops where slug = lower(p_slug) and status = 'active';
  if v_shop is null then raise exception 'SHOP_NOT_FOUND'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 2 then raise exception 'INVALID_NAME'; end if;
  if char_length(regexp_replace(v_phone, '\D', '', 'g')) not between 8 and 15 then raise exception 'INVALID_PHONE'; end if;
  if p_date < current_date then raise exception 'INVALID_DATE'; end if;
  if exists (select 1 from waitlist where barbershop_id = v_shop and phone = v_phone
             and desired_date = p_date and status = 'waiting') then
    return;  -- ya anotado: idempotente
  end if;
  insert into waitlist (barbershop_id, service_id, barber_id, desired_date, name, phone, email)
  values (v_shop,
          (select id from services where id = p_service_id and barbershop_id = v_shop),
          (select id from barbers where id = p_barber_id and barbershop_id = v_shop),
          p_date, btrim(p_name), v_phone, nullif(lower(btrim(coalesce(p_email,''))), ''));
end $$;
grant execute on function public.join_waitlist(text, uuid, uuid, date, text, text, text) to anon, authenticated;

-- ───────── Alta de barbería (usuario autenticado) ─────────
create or replace function public.create_barbershop(p_name text, p_slug text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(btrim(p_slug));
  v_id uuid;
  d int;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if v_slug in ('login','registro','signup','dashboard','admin','api','reserva','cuenta','auth',
                'precios','planes','soporte','legal','terminos','privacidad','www','app','static','_next','onboarding') then
    raise exception 'SLUG_RESERVED';
  end if;
  if exists (select 1 from barbershops where slug = v_slug) then raise exception 'SLUG_TAKEN'; end if;
  if (select count(*) from barbershops where owner_id = v_uid) >= 5 then raise exception 'TOO_MANY_SHOPS'; end if;

  insert into barbershops (name, slug, owner_id) values (btrim(p_name), v_slug, v_uid) returning id into v_id;
  insert into memberships (barbershop_id, user_id, role) values (v_id, v_uid, 'owner');
  -- Horario inicial editable: lunes a sábado 10:00–20:00.
  for d in 1..6 loop
    insert into business_hours (barbershop_id, weekday, open_time, close_time) values (v_id, d, '10:00', '20:00');
  end loop;
  return v_slug;
end $$;
grant execute on function public.create_barbershop(text, text) to authenticated;

-- ───────── Reserva manual desde el panel ─────────
create or replace function public.admin_create_booking(
  p_shop uuid, p_service_id uuid, p_barber_id uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_email text, p_notes text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_svc services%rowtype; v_customer uuid; v_code text; v_phone text := public._normalize_phone(p_phone);
begin
  if not public.is_member(p_shop) then raise exception 'FORBIDDEN'; end if;
  select * into v_svc from services where id = p_service_id and barbershop_id = p_shop;
  if not found then raise exception 'SERVICE_NOT_FOUND'; end if;
  if not exists (select 1 from barbers where id = p_barber_id and barbershop_id = p_shop) then
    raise exception 'BARBER_NOT_FOUND';
  end if;
  if char_length(btrim(coalesce(p_name,''))) < 2 then raise exception 'INVALID_NAME'; end if;
  if char_length(regexp_replace(v_phone, '\D', '', 'g')) not between 6 and 15 then raise exception 'INVALID_PHONE'; end if;
  v_customer := public._upsert_customer(p_shop, btrim(p_name), v_phone, lower(btrim(coalesce(p_email,''))));
  loop
    v_code := public._new_booking_code();
    begin
      insert into bookings (barbershop_id, barber_id, service_id, customer_id, starts_at, ends_at,
                            status, price, code, source, notes)
      values (p_shop, p_barber_id, v_svc.id, v_customer, p_starts_at,
              p_starts_at + make_interval(mins => v_svc.duration_min), 'confirmed', v_svc.price,
              v_code, 'manual', nullif(btrim(coalesce(p_notes,'')), ''));
      exit;
    exception
      when unique_violation then continue;
      when exclusion_violation then raise exception 'SLOT_UNAVAILABLE';
    end;
  end loop;
  return v_code;
end $$;
grant execute on function public.admin_create_booking(uuid, uuid, uuid, timestamptz, text, text, text, text) to authenticated;

-- ───────── Efectos de estado: puntos y ausencias ─────────
create or replace function public._on_booking_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'completed' and old.status <> 'completed' then
      update customers set points = points + 1 where id = new.customer_id;
    elsif old.status = 'completed' and new.status <> 'completed' then
      update customers set points = greatest(points - 1, 0) where id = new.customer_id;
    end if;
    if new.status = 'no_show' and old.status <> 'no_show' then
      update customers set no_show_count = no_show_count + 1 where id = new.customer_id;
    elsif old.status = 'no_show' and new.status <> 'no_show' then
      update customers set no_show_count = greatest(no_show_count - 1, 0) where id = new.customer_id;
    end if;
    if new.status = 'cancelled' and new.cancelled_at is null then new.cancelled_at := now(); end if;
  end if;
  return new;
end $$;
create trigger bookings_status_effects before update of status on public.bookings
  for each row execute function public._on_booking_status();

-- ───────── Métricas globales (super admin) ─────────
create or replace function public.platform_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'FORBIDDEN'; end if;
  return json_build_object(
    'shops', (select count(*) from barbershops),
    'active_shops', (select count(*) from barbershops where status = 'active'),
    'users', (select count(*) from profiles),
    'bookings_total', (select count(*) from bookings),
    'bookings_30d', (select count(*) from bookings where created_at > now() - interval '30 days'),
    'customers', (select count(*) from customers)
  );
end $$;
grant execute on function public.platform_stats() to authenticated;

-- Cerrar ejecución pública por defecto de los helpers internos.
revoke execute on function public._new_booking_code() from public, anon, authenticated;
revoke execute on function public._on_booking_status() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
