-- Run once in the Supabase SQL Editor. Service role only, no public policies.
create table if not exists public.wh_workspace (id text primary key, data jsonb not null);
create table if not exists public.wh_sessions (id uuid primary key, state jsonb not null, version integer not null default 0, created_at timestamptz not null default now());
create table if not exists public.wh_results (id uuid primary key, result jsonb not null, created_at timestamptz not null default now());
alter table public.wh_workspace enable row level security;
alter table public.wh_sessions enable row level security;
alter table public.wh_results enable row level security;
revoke all on public.wh_workspace, public.wh_sessions, public.wh_results from anon, authenticated;
grant all on public.wh_workspace, public.wh_sessions, public.wh_results to service_role;
create index if not exists wh_results_created_at_idx on public.wh_results(created_at desc);
create table if not exists public.wh_invites (id uuid primary key, game_id text not null, name text not null, created_at timestamptz not null default now());
alter table public.wh_invites enable row level security;
revoke all on public.wh_invites from anon, authenticated;
grant all on public.wh_invites to service_role;
-- Supabase Auth stores passwords and role metadata. This table stores only revocable app sessions.
create table if not exists public.wh_auth_sessions (
  id uuid primary key,
  user_id uuid null references auth.users(id) on delete cascade,
  role text not null check (role in ('teacher', 'student', 'admin')),
  email text null,
  expires_at timestamptz not null,
  revoked_at timestamptz null,
  created_at timestamptz not null default now()
);
alter table public.wh_auth_sessions enable row level security;
revoke all on public.wh_auth_sessions from anon, authenticated;
grant all on public.wh_auth_sessions to service_role;
create index if not exists wh_auth_sessions_expiry_idx on public.wh_auth_sessions(expires_at) where revoked_at is null;
