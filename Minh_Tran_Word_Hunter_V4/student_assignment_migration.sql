begin;
create or replace function public.wh_set_student_assignment(p_game_id text, p_assigned boolean, p_allow_protected boolean)
returns boolean language sql security invoker set search_path = '' as $$
  with updated as (
    update public.wh_workspace as workspace
    set data = pg_catalog.jsonb_set(workspace.data, '{games}', (
      select pg_catalog.jsonb_agg(
        case when game.value->>'id' = p_game_id
          and (p_allow_protected or game.value->'adminOwned' is distinct from 'true'::jsonb)
        then game.value || pg_catalog.jsonb_build_object(
          'studentLibrary', p_assigned,
          'published', case when p_assigned then 'true'::jsonb else coalesce(game.value->'published','false'::jsonb) end
        )
        else game.value end order by game.position)
      from pg_catalog.jsonb_array_elements(workspace.data->'games') with ordinality as game(value, position)
    ))
    where workspace.id = 'main'
      and exists (
        select 1 from pg_catalog.jsonb_array_elements(workspace.data->'games') as game(value)
        where game.value->>'id' = p_game_id
          and (p_allow_protected or game.value->'adminOwned' is distinct from 'true'::jsonb)
      )
    returning 1
  )
  select exists (select 1 from updated);
$$;
revoke all on function public.wh_set_student_assignment(text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.wh_set_student_assignment(text, boolean, boolean) to service_role;
commit;
