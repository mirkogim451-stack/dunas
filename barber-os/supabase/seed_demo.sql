-- Datos de EJEMPLO para la barbería demo (/demo). Nombres y teléfonos ficticios.
-- Se puede volver a correr: borra la demo anterior y la recrea.
delete from public.barbershops where is_demo;

do $$
declare
  shop uuid;
  s_corte uuid; s_fade uuid; s_barba uuid; s_combo uuid;
  b1 uuid; b2 uuid; b3 uuid;
  tz text := 'America/Argentina/Buenos_Aires';
  today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  d int; bi int; ti int; k int;
  day date; svc uuid; price numeric; dur int; st timestamptz; status text; cust uuid;
  times text[] := array['10:00','11:00','12:00','13:30','15:00','16:00','17:00','18:30'];
  barbers uuid[]; services uuid[];
  customers uuid[];
begin
  insert into barbershops (name, slug, is_demo, tagline, description, address, city, maps_query, whatsapp, instagram, accent_color, cancellation_policy, payment_methods)
  values ('Barbería Demo', 'demo', true, 'Cortes de precisión, sin apuro.',
          'Barbería de ejemplo para recorrer BARBER OS. Todos los datos son ficticios y se pueden modificar libremente.',
          'Av. Colón 100', 'Bahía Blanca', 'Av. Colón 100, Bahía Blanca', '5492910000000', 'barberiademo', '#111111',
          'Si no podés venir, cancelá desde el link de tu reserva.', array['efectivo','transferencia','mercadopago'])
  returning id into shop;

  for d in 1..5 loop
    insert into business_hours (barbershop_id, weekday, open_time, close_time) values (shop, d, '10:00', '20:00');
  end loop;
  insert into business_hours (barbershop_id, weekday, open_time, close_time) values (shop, 6, '10:00', '18:00');

  insert into services (barbershop_id, name, description, category, price, duration_min, sort) values
    (shop, 'Corte clásico', 'Tijera y máquina, lavado incluido', 'Cortes', 9000, 30, 1) returning id into s_corte;
  insert into services (barbershop_id, name, description, category, price, duration_min, sort) values
    (shop, 'Fade', 'Degradé a navaja', 'Cortes', 11000, 45, 2) returning id into s_fade;
  insert into services (barbershop_id, name, description, category, price, duration_min, sort) values
    (shop, 'Barba', 'Perfilado con toalla caliente', 'Barba', 6000, 30, 3) returning id into s_barba;
  insert into services (barbershop_id, name, description, category, price, duration_min, sort) values
    (shop, 'Corte + barba', 'El combo completo', 'Combos', 14000, 60, 4) returning id into s_combo;

  insert into barbers (barbershop_id, name, bio, specialties, sort) values (shop, 'Leo', 'Especialista en fades.', array['fade','diseño'], 1) returning id into b1;
  insert into barbers (barbershop_id, name, bio, specialties, sort) values (shop, 'Tomi', 'Clásicos y tijera.', array['tijera','clásico'], 2) returning id into b2;
  insert into barbers (barbershop_id, name, bio, specialties, sort) values (shop, 'Nico', 'Barbas y perfilados.', array['barba','navaja'], 3) returning id into b3;
  insert into barber_commissions values (b1, shop, 40), (b2, shop, 40), (b3, shop, 35);
  insert into barber_services (barbershop_id, barber_id, service_id)
    select shop, b, s from unnest(array[b1,b2,b3]) b, unnest(array[s_corte,s_fade,s_barba,s_combo]) s;

  insert into customers (barbershop_id, name, phone, email, preferred_cut) values
    (shop, 'Martín Ejemplo', '2910000001', null, 'Fade bajo'),
    (shop, 'Lucas Prueba', '2910000002', null, null),
    (shop, 'Julián Demo', '2910000003', null, 'Tijera arriba'),
    (shop, 'Facundo Muestra', '2910000004', null, null),
    (shop, 'Santiago Ficticio', '2910000005', null, null),
    (shop, 'Joaquín Ejemplo', '2910000006', null, null),
    (shop, 'Tomás Prueba', '2910000007', null, null),
    (shop, 'Bruno Demo', '2910000008', null, null),
    (shop, 'Agustín Muestra', '2910000009', null, null),
    (shop, 'Mateo Ficticio', '2910000010', null, null);
  select array_agg(id order by phone) into customers from customers where barbershop_id = shop;

  barbers := array[b1, b2, b3];
  services := array[s_corte, s_fade, s_barba, s_combo];

  -- Turnos desde hace 20 días hasta dentro de 7 (sin domingos). Patrón determinístico, sin superposiciones.
  k := 0;
  for d in -20..7 loop
    day := today + d;
    continue when extract(dow from day) = 0;
    for bi in 1..3 loop
      for ti in 1..array_length(times, 1) loop
        k := k + 1;
        continue when (k * 7 + bi * 3 + d) % 5 in (0, 3);   -- deja huecos libres
        continue when extract(dow from day) = 6 and times[ti] > '17:00';
        svc := services[1 + (k % 4)];
        select s.price, s.duration_min into price, dur from services s where s.id = svc;
        st := (day + times[ti]::time) at time zone tz;
        status := case
          when st > now() then 'confirmed'
          when k % 17 = 0 then 'no_show'
          when k % 11 = 0 then 'cancelled'
          else 'completed' end;
        cust := customers[1 + (k % 10)];
        insert into bookings (barbershop_id, barber_id, service_id, customer_id, starts_at, ends_at, status, price, code, source)
        values (shop, barbers[bi], svc, cust, st, st + make_interval(mins => dur), status, price,
                'D' || lpad(k::text, 6, '0'), case when k % 4 = 0 then 'manual' else 'online' end);
      end loop;
    end loop;
  end loop;

  update customers c set
    points = (select count(*) from bookings b where b.customer_id = c.id and b.status = 'completed'),
    no_show_count = (select count(*) from bookings b where b.customer_id = c.id and b.status = 'no_show')
  where c.barbershop_id = shop;

  insert into waitlist (barbershop_id, service_id, desired_date, name, phone)
  values (shop, s_fade, today + 2, 'Ramiro Ejemplo', '2910000011');
end $$;
