-- Sabrina saved portfolios. Run once in the Supabase SQL editor (or `npm run setup:supabase`).
-- Files live in the private Storage bucket "portfolios", which the app creates on first use.
-- Only the server (service-role key) reads or writes: RLS is on with no policies, so the
-- public anon key has no access.

create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  name text not null,
  file_name text not null,
  file_path text not null,
  mime_type text,
  size_bytes integer not null default 0,
  content_hash text not null,
  fund_count integer not null default 0,
  total_nav numeric,
  ai_reason text,
  summary jsonb,
  created_at timestamptz not null default now()
);

create index if not exists portfolios_owner_created_idx on public.portfolios (owner_email, created_at desc);
create unique index if not exists portfolios_owner_hash_idx on public.portfolios (owner_email, content_hash);

alter table public.portfolios enable row level security;
