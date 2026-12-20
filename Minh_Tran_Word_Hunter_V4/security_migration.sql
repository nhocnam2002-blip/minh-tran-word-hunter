begin;

alter table public.wh_invites add column if not exists expires_at timestamptz;
alter table public.wh_invites add column if not exists revoked_at timestamptz;
create index if not exists wh_sessions_teacher_idx on public.wh_sessions ((state->>'teacherId'), created_at desc) where state->>'deletedAt' is null;
create index if not exists wh_results_teacher_idx on public.wh_results ((result->>'teacherId'), created_at desc);

create table if not exists public.wh_security_budget (
  key text primary key,
  hits integer not null,
  expires_at timestamptz not null
);
alter table public.wh_security_budget enable row level security;
revoke all on public.wh_security_budget from public, anon, authenticated;
grant all on public.wh_security_budget to service_role;
create index if not exists wh_security_budget_expiry_idx on public.wh_security_budget(expires_at);

create or replace function public.wh_consume_security_budget(p_key text,p_limit integer,p_seconds integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if length(p_key)>160 or p_limit<1 or p_limit>100000 or p_seconds<1 or p_seconds>86400 then return false; end if;
  insert into public.wh_security_budget as b(key,hits,expires_at)
    values(p_key,1,now()+make_interval(secs=>p_seconds))
  on conflict(key) do update set
    hits=case when b.expires_at<=now() then 1 else b.hits+1 end,
    expires_at=case when b.expires_at<=now() then excluded.expires_at else b.expires_at end
  where b.expires_at<=now() or b.hits<p_limit returning hits into n;
  if random()<0.01 then delete from public.wh_security_budget where expires_at<now(); end if;
  return n is not null and n<=p_limit;
end $$;

create or replace function public.wh_finalize_session(p_session_id uuid,p_version integer,p_result jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.wh_sessions
    set state=state||jsonb_build_object('status','finished','result',p_result),version=version+1
    where id=p_session_id and version=p_version and state->>'deletedAt' is null;
  if not found then return false; end if;
  insert into public.wh_results(id,result) values(p_session_id,p_result)
    on conflict(id) do update set result=excluded.result;
  return true;
end $$;

create or replace function public.wh_save_workspace_if_current(p_expected jsonb,p_data jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_expected is null then
    insert into public.wh_workspace(id,data) values('main',p_data) on conflict(id) do nothing;
  else
    update public.wh_workspace set data=p_data where id='main' and data=p_expected;
  end if;
  return found;
end $$;

revoke all on function public.wh_consume_security_budget(text,integer,integer), public.wh_finalize_session(uuid,integer,jsonb), public.wh_save_workspace_if_current(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.wh_consume_security_budget(text,integer,integer), public.wh_finalize_session(uuid,integer,jsonb), public.wh_save_workspace_if_current(jsonb,jsonb) to service_role;
create or replace function public.wh_room_board_changes(p_kind text,p_room text,p_versions jsonb)
returns jsonb language sql stable set search_path = public as $$
  with records as (
    select * from (
      select id::text as key, version::text as rev,
        jsonb_build_object('id',id,'name',state->>'name','status',state->>'status',
          'index',state->'index','total',state->'total','score',state->'score','solved',state->'solved',
          'first',state->'first','wrong',state->'wrongCount','attempts',state->'attempts',
          'seconds',state->'result'->'seconds') as body
      from wh_sessions where p_kind='word' and state->>'roomId'=p_room and state->>'deletedAt' is null
      order by state->'score' desc,id limit 250
    ) word_rows
    union all
    select id, data->>'revision', jsonb_build_object('id',id,'name',data->>'name','index',data->'index',
      'wrong',data->'wrong','score',data->'score','seconds',data->'seconds')
    from wh_workspace where p_kind='scan' and id like 'scan-player-'||p_room||'-%'
    union all
    select data->>'id',data->>'revision',data from wh_workspace where p_kind='reading'
      and id like 'reading-attempt-%' and data->>'roomId'=p_room and data->>'removedAt' is null
  )
  select jsonb_build_object(
    'versions',coalesce(jsonb_object_agg(key,coalesce(rev,'')),'{}'::jsonb),
    'changed',coalesce(jsonb_agg(body order by key) filter(where coalesce(rev,'') is distinct from p_versions->>key),'[]'::jsonb))
  from records;
$$;


revoke all on function public.wh_room_board_changes(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.wh_room_board_changes(text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
