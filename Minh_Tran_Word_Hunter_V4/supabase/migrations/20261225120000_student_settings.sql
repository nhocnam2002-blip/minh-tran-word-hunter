-- Private account settings. Only the Reasy server role can access this data.
create table public.wh_student_profiles (
  student_id uuid primary key,
  display_name text not null check(char_length(display_name) between 1 and 60),
  goal text not null default '' check(char_length(goal)<=500),
  exam_date date,
  updated_at timestamptz not null default now()
);
alter table public.wh_student_profiles enable row level security;
revoke all on public.wh_student_profiles from public,anon,authenticated;
grant select,insert,update on public.wh_student_profiles to service_role;
create function public.wh_student_profile_save(p_student uuid,p_name text,p_goal text,p_exam date)
returns public.wh_student_profiles language plpgsql security invoker set search_path='' as $$
declare result public.wh_student_profiles;
begin
  insert into public.wh_student_profiles(student_id,display_name,goal,exam_date)
  values(p_student,p_name,p_goal,p_exam)
  on conflict(student_id) do update set display_name=excluded.display_name,goal=excluded.goal,exam_date=excluded.exam_date,updated_at=now()
  returning * into result;
  update public.wh_classroom_members set display_name=p_name where student_id=p_student;
  update public.wh_classroom_recipients set display_name=p_name where student_id=p_student;
  return result;
end
$$;
revoke all on function public.wh_student_profile_save(uuid,text,text,date) from public,anon,authenticated;
grant execute on function public.wh_student_profile_save(uuid,text,text,date) to service_role;
