begin;
create or replace function public.wh_set_game_protection(p_game_id text, p_protected boolean)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with updated as (
    update public.wh_workspace as workspace
    set data = pg_catalog.jsonb_set(workspace.data, '{games}', (
      select pg_catalog.jsonb_agg(
        case when game.value->>'id' = p_game_id
          then pg_catalog.jsonb_set(game.value, '{adminOwned}', pg_catalog.to_jsonb(p_protected))
          else game.value end
        order by game.position)
      from pg_catalog.jsonb_array_elements(workspace.data->'games') with ordinality as game(value, position)
    ))
    where workspace.id = 'main'
      and workspace.data->'games' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id', p_game_id))
    returning 1
  )
  select exists (select 1 from updated);
$$;
revoke all on function public.wh_set_game_protection(text, boolean) from public, anon, authenticated;
grant execute on function public.wh_set_game_protection(text, boolean) to service_role;
commit;
