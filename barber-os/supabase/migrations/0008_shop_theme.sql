-- Identidad visual por barbería: tema claro/oscuro y tipografía de títulos.
-- Se aplica a la página pública, al flujo de reserva y a los emails.
alter table public.barbershops
  add column theme text not null default 'light' check (theme in ('light', 'dark')),
  add column heading_font text not null default 'sans' check (heading_font in ('sans', 'serif'));
