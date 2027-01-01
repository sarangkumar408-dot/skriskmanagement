-- Run this once in the Supabase SQL Editor for the project configured in config.js.
-- Run AFTER the portal migration (public.profiles must exist).
-- Festival & special occasion theme calendar for SK Risk Management.
-- Public visitors can read festival dates; only super admins can manage them.

create table if not exists public.festival_calendar (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  slug text not null check (char_length(btrim(slug)) between 1 and 80),
  festival_type text not null default 'custom' check (festival_type in ('solar','lunar','custom')),
  month integer check (month between 1 and 12),
  day integer check (day between 1 and 31),
  year integer,
  active_from timestamptz not null,
  active_until timestamptz not null check (active_until > active_from),
  duration_days integer not null default 7 check (duration_days between 1 and 60),
  priority integer not null default 0,
  enabled boolean not null default true,
  greeting text,
  decoration text default 'none',
  animation text default 'none',
  theme_config jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists festival_calendar_year_active_from_idx
  on public.festival_calendar (year, active_from);

insert into public.festival_calendar (
  name, slug, festival_type, month, day, year, active_from, active_until,
  duration_days, priority, enabled, greeting, decoration, animation, theme_config
)
select
  'New Year 2027', 'new-year', 'solar', 1, 1, 2027,
  '2027-01-01 00:00:00+05:30'::timestamptz,
  '2027-01-08 00:00:00+05:30'::timestamptz,
  7, 60, true, 'Happy New Year 2027', 'sparks', 'fireworks',
  '{"colors":{"headerBg":"#08182d","headerBorder":"#d8bd75","accent1":"#f7dfa3","accent2":"#c9a45c","greetingColor":"#f7dfa3"}}'::jsonb
where not exists (
  select 1 from public.festival_calendar where slug = 'new-year' and year = 2027
);

alter table public.festival_calendar enable row level security;

revoke all on table public.festival_calendar from public, anon, authenticated;
grant usage on schema public to anon;
grant usage on schema public to authenticated;
grant select on table public.festival_calendar to anon, authenticated;
grant insert, update, delete on table public.festival_calendar to authenticated;

drop policy if exists "Public can read festival calendar" on public.festival_calendar;
create policy "Public can read festival calendar"
  on public.festival_calendar for select
  to anon, authenticated
  using (true);

drop policy if exists "Super admins manage festival calendar" on public.festival_calendar;
create policy "Super admins manage festival calendar"
  on public.festival_calendar for all
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
  ));

create table if not exists public.festival_settings (
  id integer primary key default 1 check (id = 1),
  theme_paused boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.festival_settings enable row level security;
revoke all on table public.festival_settings from public, anon, authenticated;
grant select on table public.festival_settings to anon, authenticated;
grant update on table public.festival_settings to authenticated;

drop policy if exists "Public can read festival settings" on public.festival_settings;
create policy "Public can read festival settings"
  on public.festival_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Super admins manage festival settings" on public.festival_settings;
create policy "Super admins manage festival settings"
  on public.festival_settings for all
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
  ));

insert into public.festival_settings (id, theme_paused) values (1, false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('festival-decorations', 'festival-decorations', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view festival decorations" on storage.objects;
create policy "Public can view festival decorations"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'festival-decorations');

drop policy if exists "Super admins upload festival decorations" on storage.objects;
create policy "Super admins upload festival decorations"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'festival-decorations'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
    )
  );

drop policy if exists "Super admins update festival decorations" on storage.objects;
create policy "Super admins update festival decorations"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'festival-decorations'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
    )
  )
  with check (
    bucket_id = 'festival-decorations'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
    )
  );

drop policy if exists "Super admins delete festival decorations" on storage.objects;
create policy "Super admins delete festival decorations"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'festival-decorations'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'super_admin' and p.active = true
    )
  );

notify pgrst, 'reload schema';