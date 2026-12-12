begin;

-- p_expected maps every visible activity UUID to its last persisted number.
-- A stale or truncated list must never renumber a subset of the user's rows.
create or replace function public.save_activity_order(
  p_actor uuid, p_ids uuid[], p_expected jsonb
) returns integer
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  current_order jsonb;
  changed integer;
begin
  if p_actor is null or coalesce(cardinality(p_ids), 0) = 0
      or jsonb_typeof(p_expected) is distinct from 'object'
      or (select count(distinct id) from unnest(p_ids) as ids(id)) <> cardinality(p_ids) then
    raise exception 'invalid activity order' using errcode = '22023';
  end if;

  -- Always lock in the same order, irrespective of the requested permutation.
  select jsonb_object_agg(a.id::text, a.sort_number) into current_order
    from (select id, sort_number from public.activities where user_id = p_actor
          order by id for update) a;
  if current_order is null or current_order is distinct from p_expected
      or (select count(*) from jsonb_object_keys(current_order)) <> cardinality(p_ids)
      or exists (select 1 from unnest(p_ids) as ids(id) where not (current_order ? id::text)) then
    raise exception 'activity list changed' using errcode = 'P0409';
  end if;

  update public.activities a set sort_number = desired.pos::integer
    from unnest(p_ids) with ordinality as desired(id, pos)
    where a.user_id = p_actor and a.id = desired.id
      and a.sort_number is distinct from desired.pos;
  get diagnostics changed = row_count;
  return changed;
end $$;

revoke all on function public.save_activity_order(uuid, uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.save_activity_order(uuid, uuid[], jsonb) to service_role;

commit;
