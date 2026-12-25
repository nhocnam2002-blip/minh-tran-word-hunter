-- Dedicated classroom data; existing Reasy tables are untouched.
create table public.wh_classrooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  invite_code text not null unique check (invite_code ~ '^[A-F0-9]{16}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index wh_classrooms_owner_idx on public.wh_classrooms(owner_id, created_at desc);
create table public.wh_classroom_members (
  classroom_id uuid not null references public.wh_classrooms(id) on delete restrict,
  student_id uuid not null,
  display_name text not null check (char_length(display_name) between 1 and 100),
  status text not null default 'active' check (status in ('active','left','removed')),
  joined_at timestamptz not null default now(),
  primary key (classroom_id, student_id)
);
create index wh_classroom_members_student_idx on public.wh_classroom_members(student_id, status, classroom_id);
create index wh_classroom_members_roster_idx on public.wh_classroom_members(classroom_id, status, joined_at, student_id);
alter table public.wh_classrooms enable row level security;
alter table public.wh_classroom_members enable row level security;
revoke all on public.wh_classrooms, public.wh_classroom_members from public, anon, authenticated;
grant select, insert, update on public.wh_classrooms, public.wh_classroom_members to service_role;

-- Join atomically with the current code and archive state. Invoker is the trusted
-- server only; API obtains student identity from the existing authenticated session.
create function public.wh_classroom_join(p_code text, p_student_id uuid, p_name text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare c uuid; result uuid;
begin
  select id into c from public.wh_classrooms where invite_code = p_code and not archived for update;
  if c is null then return null; end if;
  insert into public.wh_classroom_members as m(classroom_id, student_id, display_name)
  values(c, p_student_id, p_name)
  on conflict (classroom_id, student_id) do update
    set status = 'active', display_name = excluded.display_name
    where m.status <> 'removed'
  returning classroom_id into result;
  return result;
end;
$$;
revoke all on function public.wh_classroom_join(text, uuid, text) from public, anon, authenticated;
grant execute on function public.wh_classroom_join(text, uuid, text) to service_role;
