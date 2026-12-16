begin;
create or replace function public.wh_delete_games(p_ids text[], p_allow_protected boolean)
returns text[] language sql security invoker set search_path = '' as $$
  update public.wh_workspace as workspace
  set data = pg_catalog.jsonb_set(workspace.data, '{games}', (
    select coalesce(pg_catalog.jsonb_agg(game.value order by game.position), '[]'::jsonb)
    from pg_catalog.jsonb_array_elements(workspace.data->'games')
      with ordinality as game(value, position)
    where not (
      coalesce(game.value->>'id' = any(p_ids), false)
      and (p_allow_protected or game.value->'adminOwned' is distinct from 'true'::jsonb)
    )
  ))
  where workspace.id = 'main'
  returning array(
    select selected.id from pg_catalog.unnest(p_ids) as selected(id)
    where not exists (
      select 1 from pg_catalog.jsonb_array_elements(workspace.data->'games') as remaining(value)
      where remaining.value->>'id' = selected.id
    )
  );
$$;
revoke all on function public.wh_delete_games(text[], boolean) from public, anon, authenticated;
grant execute on function public.wh_delete_games(text[], boolean) to service_role;
commit;
