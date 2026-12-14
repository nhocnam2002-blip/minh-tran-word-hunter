-- Run once in the Supabase SQL Editor before deploying email/password auth.
-- Account passwords and verified app roles are managed by Supabase Auth.
-- This table stores only revocable, signed app sessions; clients have no access.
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
create index if not exists wh_auth_sessions_expiry_idx
  on public.wh_auth_sessions(expires_at)
  where revoked_at is null;
