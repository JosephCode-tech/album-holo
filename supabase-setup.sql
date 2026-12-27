-- ==========================================================================
-- JOSEPH ARTS — Script SQL Único para Supabase (Copia, Pega y Ejecuta en SQL Editor)
-- Crea la tabla 'artworks', el bucket de imágenes 'artworks' y seguridad RLS:
--   • Seguidores (público): SOLO LECTURA (pueden ver el álbum e imágenes).
--   • Creador (tu cuenta autenticada): CONTROL TOTAL (subir, editar y borrar).
-- ==========================================================================

-- 1. Tabla de obras del álbum
create table if not exists public.artworks (
  id text primary key,
  title text not null,
  subtitle text default '',
  rarity text default 'SSR',
  holo text default 'prism',
  frame text default 'ur',
  holo_intensity numeric default 1.05,
  note text default '',
  art_date text default '',
  favorite boolean default false,
  sort_order integer default 0,
  image_url text not null,
  created_at timestamptz default now()
);

alter table public.artworks enable row level security;

-- Lectura pública para seguidores
drop policy if exists "Public can read artworks" on public.artworks;
create policy "Public can read artworks"
  on public.artworks for select
  using (true);

-- Solo tú (usuario autenticado en Supabase) puedes agregar, editar o borrar
drop policy if exists "Authenticated creator can insert" on public.artworks;
create policy "Authenticated creator can insert"
  on public.artworks for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated creator can update" on public.artworks;
create policy "Authenticated creator can update"
  on public.artworks for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated creator can delete" on public.artworks;
create policy "Authenticated creator can delete"
  on public.artworks for delete
  to authenticated
  using (true);

-- 2. Bucket público de Storage para tus dibujos en calidad original sin compresión
insert into storage.buckets (id, name, public)
values ('artworks', 'artworks', true)
on conflict (id) do nothing;

drop policy if exists "Public can view artwork images" on storage.objects;
create policy "Public can view artwork images"
  on storage.objects for select
  using (bucket_id = 'artworks');

drop policy if exists "Authenticated creator can upload images" on storage.objects;
create policy "Authenticated creator can upload images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'artworks');

drop policy if exists "Authenticated creator can update images" on storage.objects;
create policy "Authenticated creator can update images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'artworks');

drop policy if exists "Authenticated creator can delete images" on storage.objects;
create policy "Authenticated creator can delete images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'artworks');
