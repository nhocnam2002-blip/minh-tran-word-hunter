-- Additive, server-only classroom learning records; native activities remain authoritative.
create table public.wh_classroom_assignments (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.wh_classrooms(id) on delete restrict,
  mode text not null check(mode in ('word','scan','studio','escape','decision')),
  content_id text not null,
  content_revision text not null,
  title text not null check(char_length(title) between 1 and 180),
  instructions text not null default '' check(char_length(instructions)<=2000),
  total integer not null check(total>0),
  status text not null default 'draft' check(status in ('draft','published','closed','archived')),
  due_at timestamptz,
  allow_late boolean not null default true,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index wh_classroom_assignments_class_idx on public.wh_classroom_assignments(classroom_id,created_at desc,id);
create table public.wh_classroom_recipients (
  assignment_id uuid not null references public.wh_classroom_assignments(id) on delete restrict,
  student_id uuid not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  feedback text not null default '' check(char_length(feedback)<=2000),
  primary key(assignment_id,student_id)
);
create index wh_classroom_recipients_student_idx on public.wh_classroom_recipients(student_id,assignment_id);
create table public.wh_classroom_attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  student_id uuid not null,
  native_id uuid not null,
  mode text not null check(mode in ('word','scan','studio','escape','decision')),
  created_at timestamptz not null default now(),
  foreign key(assignment_id,student_id) references public.wh_classroom_recipients(assignment_id,student_id) on delete restrict,
  unique(mode,native_id)
);
create index wh_classroom_attempts_latest_idx on public.wh_classroom_attempts(assignment_id,student_id,created_at desc,id desc);
create table public.wh_classroom_announcements (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.wh_classrooms(id) on delete restrict,
  title text not null check(char_length(title) between 1 and 120),
  message text not null check(char_length(message) between 1 and 3000),
  created_at timestamptz not null default now(),
  archived boolean not null default false
);
create index wh_classroom_announcements_idx on public.wh_classroom_announcements(classroom_id,created_at desc,id);
create table public.wh_classroom_announcement_reads (
  announcement_id uuid not null references public.wh_classroom_announcements(id) on delete restrict,
  student_id uuid not null,
  read_at timestamptz not null default now(),
  primary key(announcement_id,student_id)
);
create table public.wh_classroom_live (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.wh_classrooms(id) on delete restrict,
  mode text not null check(mode in ('word','scan','studio','escape','decision','battle')),
  room_id uuid not null unique,
  title text not null,
  created_at timestamptz not null default now()
);
create index wh_classroom_live_class_idx on public.wh_classroom_live(classroom_id,created_at desc,id);
alter table public.wh_classroom_assignments enable row level security;
alter table public.wh_classroom_recipients enable row level security;
alter table public.wh_classroom_attempts enable row level security;
alter table public.wh_classroom_announcements enable row level security;
alter table public.wh_classroom_announcement_reads enable row level security;
alter table public.wh_classroom_live enable row level security;
revoke all on public.wh_classroom_assignments,public.wh_classroom_recipients,public.wh_classroom_attempts,public.wh_classroom_announcements,public.wh_classroom_announcement_reads,public.wh_classroom_live from public,anon,authenticated;
grant select,insert,update on public.wh_classroom_assignments,public.wh_classroom_recipients,public.wh_classroom_attempts,public.wh_classroom_announcements,public.wh_classroom_announcement_reads,public.wh_classroom_live to service_role;

-- Recipient snapshot and status transition are one transaction. Repeated publish
-- and explicit sync never overwrite previous membership, feedback or attempts.
create function public.wh_classroom_publish(p_assignment uuid,p_owner uuid,p_sync boolean default false)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.wh_classroom_assignments; c public.wh_classrooms;
begin
 select * into a from public.wh_classroom_assignments where id=p_assignment for update;
 if not found then return false; end if;
 select * into c from public.wh_classrooms where id=a.classroom_id for update;
 if not found or c.owner_id<>p_owner or c.archived then return false; end if;
 if a.status='draft' and not p_sync then
   update public.wh_classroom_assignments set status='published',published_at=now() where id=a.id;
 elsif a.status<>'published' then return false;
 end if;
 insert into public.wh_classroom_recipients(assignment_id,student_id,display_name)
 select a.id,m.student_id,m.display_name from public.wh_classroom_members m where m.classroom_id=c.id and m.status='active'
 on conflict do nothing;
 return true;
end;
$$;
create function public.wh_classroom_latest_attempts(p_assignment uuid,p_students uuid[])
returns setof public.wh_classroom_attempts language sql stable security invoker set search_path='' as $$
 select distinct on(student_id) * from public.wh_classroom_attempts
 where assignment_id=p_assignment and student_id=any(p_students)
 order by student_id,created_at desc,id desc
$$;
revoke all on function public.wh_classroom_publish(uuid,uuid,boolean), public.wh_classroom_latest_attempts(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.wh_classroom_publish(uuid,uuid,boolean), public.wh_classroom_latest_attempts(uuid,uuid[]) to service_role;
create function public.wh_classroom_overview(p_classroom uuid,p_student uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'students',case when p_student is null then (select count(*) from public.wh_classroom_members where classroom_id=p_classroom and status='active') else null end,
 'assignments',(select count(*) from public.wh_classroom_assignments a where a.classroom_id=p_classroom and a.status<>'archived' and (p_student is null or (a.status<>'draft' and exists(select 1 from public.wh_classroom_recipients r where r.assignment_id=a.id and r.student_id=p_student)))),
 'announcements',(select count(*) from public.wh_classroom_announcements n where n.classroom_id=p_classroom and not n.archived),
 'unread',case when p_student is null then 0 else (select count(*) from public.wh_classroom_announcements n where n.classroom_id=p_classroom and not n.archived and not exists(select 1 from public.wh_classroom_announcement_reads r where r.announcement_id=n.id and r.student_id=p_student)) end,
 'sessions',(select count(*) from public.wh_classroom_live where classroom_id=p_classroom))
$$;
revoke all on function public.wh_classroom_overview(uuid,uuid) from public,anon,authenticated;
grant execute on function public.wh_classroom_overview(uuid,uuid) to service_role;

-- Optional join approval (off by default, preserving existing Phase 1 behavior).
alter table public.wh_classrooms add column approval_required boolean not null default false;
alter table public.wh_classroom_members drop constraint wh_classroom_members_status_check;
alter table public.wh_classroom_members add constraint wh_classroom_members_status_check check(status in ('active','pending','left','removed'));
create or replace function public.wh_classroom_join(p_code text,p_student_id uuid,p_name text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare c uuid; result uuid; approval boolean;
begin
 select id,approval_required into c,approval from public.wh_classrooms where invite_code=p_code and not archived for update;
 if c is null then return null; end if;
 insert into public.wh_classroom_members as m(classroom_id,student_id,display_name,status)
 values(c,p_student_id,p_name,case when approval then 'pending' else 'active' end)
 on conflict(classroom_id,student_id) do update
 set status=case when m.status='active' then 'active' when m.status='pending' and approval then 'pending' when approval then 'pending' else 'active' end,
 display_name=excluded.display_name where m.status<>'removed'
 returning classroom_id into result;
 return result;
end;
$$;
revoke all on function public.wh_classroom_join(text,uuid,text) from public,anon,authenticated;
grant execute on function public.wh_classroom_join(text,uuid,text) to service_role;

-- Published teacher-owned hunts may be assigned privately without toggling
-- the existing global studentLibrary flag or disclosing any answer content.
create function public.wh_classroom_word_catalog(p_owner uuid)
returns table(id text,title text,count integer) language sql stable security invoker set search_path='' as $$
 select g->>'id',g->>'title',
 case when jsonb_typeof(g->'questions')='array' then jsonb_array_length(g->'questions')
      when jsonb_typeof(g->'count')='number' then (g->>'count')::integer else null end
 from public.wh_workspace w cross join lateral jsonb_array_elements(coalesce(w.data->'games','[]'::jsonb)) g
 where w.id='main' and g->>'published'='true'
 and (g->>'studentLibrary'='true' or g->>'ownerId'=p_owner::text or coalesce(g->>'ownerId','')='')
 order by g->>'title',g->>'id'
$$;
revoke all on function public.wh_classroom_word_catalog(uuid) from public,anon,authenticated;
grant execute on function public.wh_classroom_word_catalog(uuid) to service_role;
