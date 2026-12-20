-- Wedding Invitation Platform — Supabase Database Schema
-- Run this entire script in Supabase Dashboard -> SQL Editor -> Click RUN

-- 1. Table: weddings
create table if not exists weddings (
  id text primary key,
  owner_id text,
  slug text unique not null,
  groom jsonb not null default '{}'::jsonb,
  bride jsonb not null default '{}'::jsonb,
  wedding_date text,
  wedding_time text,
  lunar_date text,
  hero_image text,
  cover_image text,
  description text,
  venue_name text,
  venue_address text,
  google_maps_url text,
  facebook text,
  instagram text,
  template_id text default 'template-01',
  theme_id text default 'burgundy',
  font_preset text default 'serif',
  layout_preset text default 'editorial',
  album_layout text default 'editorial',
  status text not null default 'PUBLISHED',
  show_ornaments boolean default true,
  music_url text default '/music/vay-cuoi.mp3',
  music_enabled boolean default true,
  music_autoplay boolean default true,
  music_volume numeric default 0.35,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Table: settings
create table if not exists settings (
  wedding_id text primary key references weddings(id) on delete cascade,
  cover_title text,
  invitation_prefix text,
  default_guest_label text,
  share_message_template text,
  seo_title text,
  seo_description text
);

-- 3. Table: events
create table if not exists events (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  title text not null,
  date text,
  time text,
  address text,
  description text,
  image text,
  google_maps_url text,
  icon text,
  sort_order int default 0
);

-- 4. Table: photos
create table if not exists photos (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  url text not null,
  alt text,
  width int,
  height int,
  size_label text,
  bytes int,
  sort_order int default 0,
  is_cover boolean default false,
  category text default 'album'
);

-- 5. Table: love_stories
create table if not exists love_stories (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  year text,
  title text,
  content text,
  image text,
  sort_order int default 0
);

-- 6. Table: bank_accounts
create table if not exists bank_accounts (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  bank_name text,
  account_name text,
  account_number text,
  qr_image text,
  for_person text
);

-- 7. Table: guests
create table if not exists guests (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  name text not null,
  display_name text not null,
  slug text not null,
  prefix text,
  number_of_guests int default 1,
  relationship text,
  guest_group text,
  status text default 'pending',
  created_at timestamptz default now(),
  unique (wedding_id, slug)
);

-- 8. Table: wishes
create table if not exists wishes (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  name text not null,
  message text not null,
  visibility text default 'visible',
  created_at timestamptz default now()
);

-- 9. Table: rsvps
create table if not exists rsvps (
  id text primary key,
  wedding_id text not null references weddings(id) on delete cascade,
  guest_id text,
  name text not null,
  number_of_guests int default 1,
  attendance text check (attendance in ('yes','no')),
  message text,
  created_at timestamptz default now()
);

-- 10. Table: wedding_snapshots (Lưu toàn bộ gói dữ liệu JSON của thiệp cưới để đồng bộ tức thì mọi lúc)
create table if not exists wedding_snapshots (
  wedding_id text primary key,
  slug text unique not null,
  data jsonb not null,
  updated_at timestamptz default now()
);

-- Enable RLS and permissive policies for anon client
do $$
declare
  t text;
begin
  for t in select unnest(array[
    'weddings', 'settings', 'events', 'photos', 'love_stories',
    'bank_accounts', 'guests', 'wishes', 'rsvps', 'wedding_snapshots'
  ]) loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists "anon_select_%I" on %I;', t, t);
    execute format('drop policy if exists "anon_insert_%I" on %I;', t, t);
    execute format('drop policy if exists "anon_update_%I" on %I;', t, t);
    execute format('drop policy if exists "anon_delete_%I" on %I;', t, t);
    
    execute format('create policy "anon_select_%I" on %I for select using (true);', t, t);
    execute format('create policy "anon_insert_%I" on %I for insert with check (true);', t, t);
    execute format('create policy "anon_update_%I" on %I for update using (true);', t, t);
    execute format('create policy "anon_delete_%I" on %I for delete using (true);', t, t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

-- ============================================================
-- STORAGE: Bucket "wedding-images" để lưu ảnh cưới thực
-- ============================================================
-- Tạo bucket public (nếu chưa có) để lưu ảnh cưới được upload từ thiết bị
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wedding-images',
  'wedding-images',
  true,
  10485760,  -- 10 MB per file
  array['image/jpeg','image/jpg','image/png','image/webp','image/gif']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/jpg','image/png','image/webp','image/gif'];

-- Policy: cho phép anon đọc, ghi, xóa ảnh trong bucket
drop policy if exists "anon read wedding images" on storage.objects;
drop policy if exists "anon upload wedding images" on storage.objects;
drop policy if exists "anon delete wedding images" on storage.objects;

create policy "anon read wedding images"
  on storage.objects for select
  using (bucket_id = 'wedding-images');

create policy "anon upload wedding images"
  on storage.objects for insert
  with check (bucket_id = 'wedding-images');

create policy "anon delete wedding images"
  on storage.objects for delete
  using (bucket_id = 'wedding-images');
