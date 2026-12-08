-- Ejecuta la Edge Function "reminders" cada minuto (recordatorio 15 min antes del turno).
-- Usa la anon key pública solo para pasar el gateway; la función trabaja con la service role.
-- En otro proyecto: reemplazar la URL y la anon key por las propias.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('barber-os-reminders-15')
where exists (select 1 from cron.job where jobname = 'barber-os-reminders-15');

select cron.schedule(
  'barber-os-reminders-15',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://puedvktnbhzkinrzcbfm.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB1ZWR2a3RuYmh6a2lucnpjYmZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0OTgzODUsImV4cCI6MjExMjA3NDM4NX0.Frbm_HsBYxhgD2K7x7nMaYKyUpIxjj-mRDTBaUpPH2c'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
