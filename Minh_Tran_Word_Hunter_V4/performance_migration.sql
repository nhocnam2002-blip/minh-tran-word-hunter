-- Small reads for gameplay and version-checked incremental writes.
-- Only the backend service role may execute these functions.
create or replace function public.wh_game_lookup(p_game_id text)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'catalogVersion', data->>'knowledgeCatalogVersion',
    'game', (select g from jsonb_array_elements(coalesce(data->'games','[]'::jsonb)) g where g->>'id'=p_game_id limit 1)
  ) from wh_workspace where id='main';
$$;

create or replace function public.wh_game_cards()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('catalogVersion', data->>'knowledgeCatalogVersion',
    'games', coalesce((
      select jsonb_agg((g - 'questions') ||
        case when g ? 'questions' then jsonb_build_object(
          'count', jsonb_array_length(g->'questions'),
          'typeCounts', (select jsonb_build_object(
            'synonym',count(*) filter(where q->>'type'='synonym'),
            'antonym',count(*) filter(where q->>'type'='antonym'),
            'paraphrase',count(*) filter(where q->>'type'='paraphrase'))
            from jsonb_array_elements(g->'questions') q)) else '{}'::jsonb end order by ord)
      from jsonb_array_elements(coalesce(data->'games','[]'::jsonb)) with ordinality as items(g,ord)
      where g->>'published'='true' and g->>'studentLibrary'='true'
    ),'[]'::jsonb)) from wh_workspace where id='main';
$$;

create or replace function public.wh_session_turn(p_session_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id',id,'version',version,
    'state',state-'questions'-'review'-'result',
    'question',state->'questions'->((state->>'index')::integer),
    'nextQuestion',state->'questions'->((state->>'index')::integer+1))
  from wh_sessions where id=p_session_id;
$$;

create or replace function public.wh_patch_session(p_session_id uuid,p_version integer,p_changes jsonb,p_review_append jsonb)
returns boolean language plpgsql set search_path = public as $$
begin
  update wh_sessions
  set state = case when jsonb_array_length(p_review_append)>0 then
    jsonb_set(state || (p_changes-'questions'-'review'), '{review}', coalesce(state->'review','[]'::jsonb) || p_review_append)
    else state || (p_changes-'questions'-'review') end,
    version=version+1
  where id=p_session_id and version=p_version;
  return found;
end;
$$;

-- Indexes used by the online dashboards, completion badges and historical results.
create index if not exists wh_sessions_room_lookup_idx on public.wh_sessions ((state->>'roomId')) where state->>'deletedAt' is null;
create index if not exists wh_results_user_game_idx on public.wh_results ((result->>'userId'), (result->>'gameId'));
create index if not exists wh_workspace_reading_room_idx on public.wh_workspace ((data->>'roomId')) where id like 'reading-attempt-%';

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
      order by state->'score' desc,id limit 200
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

revoke all on function public.wh_game_lookup(text), public.wh_game_cards(), public.wh_session_turn(uuid),
  public.wh_patch_session(uuid,integer,jsonb,jsonb), public.wh_room_board_changes(text,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.wh_game_lookup(text), public.wh_game_cards(), public.wh_session_turn(uuid),
  public.wh_patch_session(uuid,integer,jsonb,jsonb), public.wh_room_board_changes(text,text,jsonb)
  to service_role;
notify pgrst,'reload schema';
