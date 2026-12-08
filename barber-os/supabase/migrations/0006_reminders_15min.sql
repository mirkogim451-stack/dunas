-- Recordatorio por email 15 minutos antes del turno.
-- Flujo: pg_cron (cada minuto) → Edge Function "reminders" → claim_due_reminders() → Resend.
-- claim_due_reminders "reserva" cada recordatorio con una fila en notifications (índice único),
-- así cada turno recibe un solo email aunque la función corra varias veces en paralelo.

alter table public.notifications drop constraint notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('pending','sent','failed','skipped'));

create unique index notifications_one_reminder_per_booking
  on public.notifications (booking_id, kind) where kind = 'reminder_15';

create or replace function public.claim_due_reminders(p_minutes int default 15)
returns table (
  notification_id uuid, booking_id uuid, email text, customer_name text, service_name text,
  barber_name text, starts_at timestamptz, timezone text, shop_name text, shop_address text, code text
)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select b.id, b.barbershop_id, c.email
    from bookings b join customers c on c.id = b.customer_id
    where b.status in ('pending','confirmed')
      and b.starts_at > now()
      and b.starts_at <= now() + make_interval(mins => p_minutes)
      and c.email is not null
  ),
  claimed as (
    insert into notifications (barbershop_id, booking_id, channel, kind, recipient, status)
    select d.barbershop_id, d.id, 'email', 'reminder_15', d.email, 'pending' from due d
    on conflict (booking_id, kind) where kind = 'reminder_15' do nothing
    returning id, notifications.booking_id
  )
  select cl.id, b.id, c.email, c.name, s.name, br.name, b.starts_at, sh.timezone, sh.name, sh.address, b.code
  from claimed cl
  join bookings b on b.id = cl.booking_id
  join customers c on c.id = b.customer_id
  join services s on s.id = b.service_id
  join barbers br on br.id = b.barber_id
  join barbershops sh on sh.id = b.barbershop_id;
end $$;

revoke execute on function public.claim_due_reminders(int) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(int) to service_role;
