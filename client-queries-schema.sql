-- Run this once in the Supabase SQL Editor for the project configured in config.js.
-- Public visitors can insert questions, but cannot read or modify submitted rows.

create table if not exists public.client_queries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  organization text not null default '' check (char_length(organization) <= 160),
  email text not null check (char_length(btrim(email)) between 3 and 254),
  message text not null check (char_length(btrim(message)) between 3 and 4000),
  created_at timestamptz not null default now()
);

alter table public.client_queries enable row level security;

revoke all on table public.client_queries from public, anon, authenticated;
grant usage on schema public to anon;
grant insert on table public.client_queries to anon;

drop policy if exists "Public can submit client queries" on public.client_queries;
create policy "Public can submit client queries"
  on public.client_queries
  for insert
  to anon
  with check (true);

notify pgrst, 'reload schema';
