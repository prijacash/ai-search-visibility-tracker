-- Visibility runs saved by the weekly cron and by `npm run check`.
-- Run this once in the Supabase SQL editor, or with the Supabase CLI.
--
-- The app connects with the service role key, which bypasses row level security.
-- Keep that key on the server (Vercel env or .env.local). Do not put it in client code.
-- With RLS on and no policies, the anon key cannot read or write this table.

create table if not exists public.visibility_runs (
  id text primary key,
  ran_at timestamptz not null,
  mode text not null check (mode in ('demo', 'live')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists visibility_runs_ran_at_idx
  on public.visibility_runs (ran_at);

alter table public.visibility_runs enable row level security;
