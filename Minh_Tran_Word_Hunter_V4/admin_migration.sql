-- Run once in the Supabase SQL Editor before creating an admin account.
-- Admin access is granted only after the server verifies ADMIN_SETUP_CODE.
alter table public.wh_auth_sessions
  drop constraint if exists wh_auth_sessions_role_check;

alter table public.wh_auth_sessions
  add constraint wh_auth_sessions_role_check
  check (role in ('teacher', 'student', 'admin'));
