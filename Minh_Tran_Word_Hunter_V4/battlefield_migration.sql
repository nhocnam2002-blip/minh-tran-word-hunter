-- Matchmaking is serialized and the room, map and both queue records are committed together.
create or replace function public.wh_battle_match(p_user text,p_name text,p_map jsonb,p_room_id text,p_now bigint)
returns jsonb language plpgsql set search_path=public as $$
declare own jsonb; opponent record; room jsonb;
begin
  perform pg_advisory_xact_lock(731823);
  select data into own from wh_workspace where id='battle-queue-'||p_user;
  if own->>'roomId' is not null and exists(select 1 from wh_workspace where id='battle-room-'||(own->>'roomId') and data->>'status'='active' and (data->>'deadline')::bigint>p_now) then
    return jsonb_build_object('roomId',own->>'roomId');
  end if;
  select id,data into opponent from wh_workspace where id like 'battle-queue-%' and id<>'battle-queue-'||p_user
    and data->>'roomId' is null and (data->>'expiresAt')::bigint>p_now order by (data->>'queuedAt')::bigint,id limit 1;
  if found and p_map is not null then
    room=jsonb_build_object('id',p_room_id,'revision',p_room_id,'code',upper(left(p_room_id,8)),'kind','Tournament',
      'mode','duel','status','active','host',p_user,'helps',false,'map',p_map-'questions'-'passage',
      'createdAt',p_now,'startedAt',p_now+5000,'deadline',p_now+605000,
      'players',jsonb_build_array(
        jsonb_build_object('id',opponent.data->>'userId','name',opponent.data->>'name','team',1,'index',0,'score',0,'wrong',0),
        jsonb_build_object('id',p_user,'name',p_name,'team',2,'index',0,'score',0,'wrong',0)));
    insert into wh_workspace(id,data) values('battle-room-'||p_room_id,room),('battle-map-'||p_room_id,p_map);
    update wh_workspace set data=data||jsonb_build_object('roomId',p_room_id) where id=opponent.id;
    insert into wh_workspace(id,data) values('battle-queue-'||p_user,jsonb_build_object('userId',p_user,'name',p_name,'roomId',p_room_id))
      on conflict(id) do update set data=excluded.data;
    return jsonb_build_object('roomId',p_room_id);
  end if;
  insert into wh_workspace(id,data) values('battle-queue-'||p_user,jsonb_build_object('userId',p_user,'name',p_name,
    'queuedAt',coalesce((own->>'queuedAt')::bigint,p_now),'expiresAt',p_now+25000))
    on conflict(id) do update set data=excluded.data;
  return jsonb_build_object('waiting',true);
end $$;

create or replace function public.wh_battle_cancel(p_user text)
returns boolean language plpgsql set search_path=public as $$
begin
  perform pg_advisory_xact_lock(731823);
  delete from wh_workspace where id='battle-queue-'||p_user and data->>'roomId' is null;
  return found;
end $$;

create or replace function public.wh_battle_rankings()
returns jsonb language sql stable set search_path=public as $$
  with eligible as (
    select data,coalesce((data->>'winner')::integer,case when scores.blue=scores.red then 0 when scores.blue>scores.red then 1 else 2 end) as winner
    from wh_workspace cross join lateral (
      select coalesce(sum((p->>'score')::integer) filter(where p->>'team'='1'),0) as blue,
        coalesce(sum((p->>'score')::integer) filter(where p->>'team'='2'),0) as red
      from jsonb_array_elements(case when jsonb_typeof(data->'players')='array' then data->'players' else '[]'::jsonb end) p
    ) scores
    where id like 'battle-room-%' and data->>'kind'='Tournament' and
      (data->>'status'='finished' or data->>'status'='active' and (data->>'deadline')::bigint<=extract(epoch from now())*1000)
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.points desc,r.wins desc,r.user_id),'[]'::jsonb) from (
    select p->>'id' as user_id,max(p->>'name') as name,
      count(*) filter(where (p->>'team')::integer=winner) as wins,
      count(*) filter(where winner<>0 and (p->>'team')::integer<>winner) as losses,
      sum(case when winner=0 then 0 when (p->>'team')::integer=winner then 100 else -50 end) as points
    from eligible cross join lateral jsonb_array_elements(data->'players') p
    group by p->>'id'
  ) r;
$$;
revoke all on function public.wh_battle_match(text,text,jsonb,text,bigint),public.wh_battle_cancel(text),public.wh_battle_rankings() from public,anon,authenticated;
grant execute on function public.wh_battle_match(text,text,jsonb,text,bigint),public.wh_battle_cancel(text),public.wh_battle_rankings() to service_role;
notify pgrst,'reload schema';
