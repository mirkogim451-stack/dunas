-- Calificación pública en Google, cargada por la barbería desde su ficha de Google Maps.
-- Se muestra en la página pública con un link a la ficha (las reseñas viven en Google, no se copian).
alter table public.barbershops
  add column google_rating numeric(2,1) check (google_rating between 1 and 5),
  add column google_reviews_count int check (google_reviews_count >= 0),
  add column google_maps_url text check (google_maps_url is null or google_maps_url ~ '^https://');
