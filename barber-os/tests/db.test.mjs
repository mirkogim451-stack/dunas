// Pruebas de integración del esquema (RLS + motor de reservas) sobre Postgres embebido (PGlite).
// Ejecutar: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = process.argv[2] ?? fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const db = new PGlite({ extensions: { btree_gist } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓", m); } else { fail++; console.log("  ✗", m); } };
const expectErr = async (p, needle, m) => { try { await p; ok(false, m + " (no error)"); } catch (e) { ok(String(e.message).includes(needle), `${m} → ${e.message}`); } };

// ── Emulación mínima del entorno Supabase ──
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema extensions;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
for (const f of ["0001_core.sql", "0002_booking_engine.sql", "0004_tighten_grants.sql", "0005_demo_shop.sql", "0006_reminders_15min.sql", "0008_shop_theme.sql", "0009_google_reviews.sql"]) {
  await db.exec(readFileSync(`${dir}/${f}`, "utf8"));
  console.log("migración OK:", f);
}

const as = async (uid, sql, params) => {
  await db.exec(uid === "anon" ? `set role anon; select set_config('request.jwt.claim.sub','',false);`
    : `set role authenticated; select set_config('request.jwt.claim.sub','${uid}',false);`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role;"); }
};

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into auth.users (id,email,raw_user_meta_data) values ('${A}','a@x.com','{"full_name":"Ana"}'),('${B}','b@x.com','{}');`);
console.log("\nPerfiles y alta de barbería");
ok((await db.query("select count(*)::int n from profiles")).rows[0].n === 2, "trigger crea perfiles");
const [{ create_barbershop: slugA }] = await as(A, "select create_barbershop('Black Studio','blackstudio')");
ok(slugA === "blackstudio", "A crea barbería");
await as(B, "select create_barbershop('Barber Club','barberclub')");
await expectErr(as(B, "select create_barbershop('X','blackstudio')"), "SLUG_TAKEN", "slug duplicado rechazado");
await expectErr(as(B, "select create_barbershop('X','dashboard')"), "SLUG_RESERVED", "slug reservado rechazado");
await expectErr(as("anon", "select create_barbershop('X','anonshop')"), "", "anónimo no puede crear barbería");

const shopA = (await db.query("select id from barbershops where slug='blackstudio'")).rows[0].id;
const shopB = (await db.query("select id from barbershops where slug='barberclub'")).rows[0].id;

console.log("\nConfiguración (RLS escritura)");
const [svc] = await as(A, `insert into services (barbershop_id,name,price,duration_min) values ($1,'Corte',8000,30) returning id`, [shopA]);
const [barber1] = await as(A, `insert into barbers (barbershop_id,name) values ($1,'Leo') returning id`, [shopA]);
const [barber2] = await as(A, `insert into barbers (barbershop_id,name) values ($1,'Tomi') returning id`, [shopA]);
await as(A, `insert into barber_services values ($1,$2,$3),($1,$4,$3)`, [shopA, barber1.id, svc.id, barber2.id]);
ok(!!svc.id && !!barber1.id, "A carga servicio y barberos");
await expectErr(as(B, `insert into services (barbershop_id,name,price,duration_min) values ($1,'Hack',1,30)`, [shopA]), "row-level security", "B NO puede crear servicios en la barbería de A");
const upd = await as(B, `update barbershops set name='hacked' where id=$1 returning id`, [shopA]);
ok(upd.length === 0, "B NO puede editar la barbería de A");
await as(A, `insert into barber_commissions values ($1,$2,40)`, [barber1.id, shopA]);
ok((await as("anon", `select * from barber_commissions`)).length === 0, "comisiones invisibles para el público");
ok((await as(B, `select * from barber_commissions`)).length === 0, "comisiones invisibles para otra barbería");

// Próximo día laboral (lun-sáb) a partir de mañana en hora de Buenos Aires
const { rows: [{ d }] } = await db.query(`select (select g::date from generate_series((now() at time zone 'America/Argentina/Buenos_Aires')::date + 1, (now() at time zone 'America/Argentina/Buenos_Aires')::date + 8, interval '1 day') g where extract(dow from g) between 1 and 6 limit 1)::text d`);
console.log("\nDisponibilidad para", d);
const slots = await as("anon", `select * from get_available_slots('blackstudio',$1,null,$2::date)`, [svc.id, d]);
// 10:00–20:00 cada 15', servicio 30' → última 19:30 → 39 inicios × 2 barberos
ok(slots.length === 78, `78 slots (39 × 2 barberos), obtenidos ${slots.length}`);
const first = slots[0].slot;
ok(new Date(first).toISOString().endsWith("13:00:00.000Z"), `primer turno 10:00 ART = 13:00Z (${new Date(first).toISOString()})`);

console.log("\nReservas públicas");
const ts = new Date(first).toISOString();
const [{ create_booking: r1 }] = await as("anon", `select create_booking('blackstudio',$1,$2,$3,'Juan Pérez','+54 9 291 400-0000','juan@x.com')`, [svc.id, barber1.id, ts]);
ok(/^[A-Z2-9]{7}$/.test(r1.code) && r1.status === "confirmed", `reserva creada con código ${r1.code}`);
await expectErr(as("anon", `select create_booking('blackstudio',$1,$2,$3,'Otro','2914111111','')`, [svc.id, barber1.id, ts]), "SLOT_UNAVAILABLE", "mismo barbero/horario rechazado");
const [{ create_booking: r2 }] = await as("anon", `select create_booking('blackstudio',$1,null,$2,'María','2914222222','')`, [svc.id, ts]);
ok(r2.barber_id === barber2.id, "'cualquiera' asigna al barbero libre");
await expectErr(as("anon", `select create_booking('blackstudio',$1,null,$2,'Pedro','2914333333','')`, [svc.id, ts]), "SLOT_UNAVAILABLE", "sin barberos libres → rechazado");
const t1015 = new Date(new Date(first).getTime() + 15 * 60000).toISOString();
await expectErr(as("anon", `select create_booking('blackstudio',$1,$2,$3,'Pedro','2914333333','')`, [svc.id, barber1.id, t1015]), "SLOT_UNAVAILABLE", "superposición parcial (10:15 con turno 10:00–10:30) rechazada");
const slots2 = await as("anon", `select * from get_available_slots('blackstudio',$1,$2,$3::date)`, [svc.id, barber1.id, d]);
ok(!slots2.some((s) => [ts, t1015].includes(new Date(s.slot).toISOString())), "los horarios ocupados desaparecen de la disponibilidad");
await expectErr(as("anon", `select create_booking('blackstudio',$1,$2,'2020-01-01T13:00:00Z','Pedro','2914333333','')`, [svc.id, barber1.id]), "SLOT_UNAVAILABLE", "horario pasado rechazado");
await expectErr(as("anon", `select create_booking('blackstudio',$1,$2,$3,'Pedro','12','')`, [svc.id, barber1.id, t1015]), "INVALID_PHONE", "teléfono inválido rechazado");
const t0310 = new Date(new Date(first).getTime() - 7 * 3600000).toISOString();
await expectErr(as("anon", `select create_booking('blackstudio',$1,$2,$3,'Pedro','2914333333','')`, [svc.id, barber1.id, t0310]), "SLOT_UNAVAILABLE", "fuera del horario laboral rechazado");

console.log("\nAislamiento de datos");
ok((await as("anon", `select * from bookings`)).length === 0, "anónimo no ve reservas");
ok((await as("anon", `select * from customers`)).length === 0, "anónimo no ve clientes");
ok((await as(B, `select * from bookings`)).length === 0, "B no ve reservas de A");
ok((await as(B, `select * from customers`)).length === 0, "B no ve clientes de A");
ok((await as(A, `select * from bookings`)).length === 2, "A ve sus 2 reservas");
await expectErr(as("anon", `select * from _slots($1,$2,null,$3::date)`, [shopA, svc.id, d]), "permission denied", "función interna _slots no expuesta");
const cust = (await db.query("select id from customers limit 1")).rows[0].id;
await expectErr(as("anon", `insert into bookings (barbershop_id,barber_id,service_id,customer_id,starts_at,ends_at,price,code) values ($1,$2,$3,$4,now()+interval '3 day',now()+interval '3 day 30 min',1,'HACK123')`, [shopA, barber1.id, svc.id, cust]), "row-level security", "anónimo no puede insertar reservas directo");

console.log("\nGestión por código");
const [{ get_booking: g }] = await as("anon", `select get_booking($1,'2914000000')`, [r1.code]).catch(() => [{ get_booking: null }]);
ok(g === null, "teléfono incorrecto no revela la reserva");
const [{ get_booking: g2 }] = await as("anon", `select get_booking($1,'+54 9 291 400-0000')`, [r1.code.toLowerCase()]);
ok(g2.service_name === "Corte" && g2.can_modify === true, "código + teléfono devuelve la reserva");
const later = new Date(new Date(first).getTime() + 2 * 3600000).toISOString();
await as("anon", `select reschedule_booking($1,'+5492914000000',$2)`, [r1.code, later]);
ok(new Date((await db.query("select starts_at from bookings where code=$1", [r1.code])).rows[0].starts_at).toISOString() === later, "reprogramación aplicada");
await expectErr(as("anon", `select reschedule_booking($1,'+5492914000000',$2)`, [r2.code.replace(/./, "Z"), later]), "BOOKING_NOT_FOUND", "código inexistente");
await expectErr(as("anon", `select reschedule_booking($1,'2914222222',$2)`, [r2.code, t0310]), "SLOT_UNAVAILABLE", "reprogramar fuera de horario rechazado");
const st = (await db.query("select status, starts_at from bookings where code=$1", [r2.code])).rows[0];
ok(st.status === "confirmed" && new Date(st.starts_at).toISOString() === ts, "si la reprogramación falla, el turno original queda intacto");
await as("anon", `select cancel_booking($1,'2914222222')`, [r2.code]);
ok((await db.query("select status from bookings where code=$1", [r2.code])).rows[0].status === "cancelled", "cancelación por el cliente");
const [{ create_booking: r3 }] = await as("anon", `select create_booking('blackstudio',$1,$2,$3,'Lucía','2914555555','')`, [svc.id, barber2.id, ts]);
ok(!!r3.code, "el horario cancelado vuelve a estar disponible");

console.log("\nPanel: manual, estados, puntos, ausencias, bloqueos");
const [{ admin_create_booking: mc }] = await as(A, `select admin_create_booking($1,$2,$3,$4,'Walk-in','2914666666','','')`, [shopA, svc.id, barber1.id, ts]);
ok(!!mc, "turno manual creado");
await expectErr(as(B, `select admin_create_booking($1,$2,$3,$4,'X','2914777777','','')`, [shopA, svc.id, barber1.id, later]), "FORBIDDEN", "B no puede crear turnos en A");
await as(A, `update bookings set status='completed' where code=$1`, [mc]);
ok((await db.query("select points from customers where phone='2914666666'")).rows[0].points === 1, "completado suma 1 punto");
await as(A, `update bookings set status='no_show' where code=$1`, [r3.code]);
ok((await db.query("select no_show_count from customers where phone='2914555555'")).rows[0].no_show_count === 1, "ausencia registrada");
const nextD = (await db.query(`select ($1::date + 7)::text x`, [d])).rows[0].x;
const before = (await as("anon", `select * from get_available_slots('blackstudio',$1,null,$2::date)`, [svc.id, nextD])).length;
await as(A, `insert into time_off (barbershop_id, starts_at, ends_at, reason) values ($1, ($2::date + time '00:00') at time zone 'America/Argentina/Buenos_Aires', ($2::date + time '23:59') at time zone 'America/Argentina/Buenos_Aires', 'Feriado')`, [shopA, nextD]);
const after = (await as("anon", `select * from get_available_slots('blackstudio',$1,null,$2::date)`, [svc.id, nextD])).length;
ok(before > 0 && after === 0, `feriado bloquea el día (${before} → ${after})`);
await as(A, `insert into barber_hours (barbershop_id, barber_id, weekday, start_time, end_time) values ($1,$2,extract(dow from $3::date)::int,'14:00','16:00')`, [shopA, barber1.id, d]);
const own = await as("anon", `select * from get_available_slots('blackstudio',$1,$2,$3::date)`, [svc.id, barber1.id, d]);
ok(own.length > 0 && own.every((s) => { const h = new Date(s.slot).getUTCHours(); return h >= 17 && h < 19; }), `horario propio del barbero respetado (${own.length} slots 14–16 h)`);

console.log("\nSuspensión y super admin");
await db.exec(`update barbershops set status='suspended' where slug='barberclub'`);
ok((await as("anon", `select * from barbershops where slug='barberclub'`)).length === 0, "barbería suspendida no es pública");
await expectErr(as(A, "select platform_stats()"), "FORBIDDEN", "platform_stats solo super admin");
await db.exec(`update profiles set is_super_admin=true where id='${B}'`);
ok((await as(B, "select platform_stats() s"))[0].s.shops === 2, "super admin ve métricas globales");
const esc = await as(A, `update profiles set is_super_admin=true where id='${A}' returning id`).catch(() => []);
ok(esc.length === 0 && !(await db.query(`select is_super_admin from profiles where id='${A}'`)).rows[0].is_super_admin, "un usuario no puede auto-otorgarse super admin");

console.log("\nBarbería demo");
await db.exec(`insert into barbershops (name, slug, is_demo) values ('Demo','demo', true)`);
const demo = (await db.query("select id from barbershops where slug='demo'")).rows[0].id;
await as("anon", `insert into services (barbershop_id,name,price,duration_min) values ($1,'Demo corte',1,30)`, [demo]);
ok((await db.query("select count(*)::int n from services where barbershop_id=$1", [demo])).rows[0].n === 1, "la demo se puede editar sin sesión");
ok((await as("anon", `select * from customers`)).length === 0, "la demo no expone clientes de barberías reales");
await expectErr(as(A, `update barbershops set is_demo=true where id=$1 returning id`, [shopA]), "FORBIDDEN", "una barbería real no puede volverse demo desde la API");
await expectErr(as("anon", "select create_barbershop('X','anonshop2')"), "permission denied", "anónimo no puede ejecutar create_barbershop");

console.log("\nRecordatorio 15 minutos");
const custE = (await db.query("select id from customers where phone='+5492914000000'")).rows[0].id;
await db.query(`insert into bookings (barbershop_id,barber_id,service_id,customer_id,starts_at,ends_at,price,code)
  values ($1,$2,$3,$4, now()+interval '10 minutes', now()+interval '40 minutes', 1, 'REMIND1'),
         ($1,$2,$3,$4, now()+interval '50 minutes', now()+interval '80 minutes', 1, 'LATER01')`, [shopA, barber2.id, svc.id, custE]);
const c1 = (await db.query("select * from claim_due_reminders(15)")).rows;
ok(c1.length === 1 && c1[0].code === "REMIND1" && c1[0].email === "juan@x.com", "toma solo el turno que empieza en ≤15 min");
const c2 = (await db.query("select * from claim_due_reminders(15)")).rows;
ok(c2.length === 0, "no repite el recordatorio de un turno ya avisado");
await expectErr(as("anon", "select * from claim_due_reminders(15)"), "permission denied", "público no puede disparar recordatorios");

console.log(`\n${pass} OK, ${fail} fallidas`);
process.exit(fail ? 1 : 0);
