begin;

-- Feeds are shared by signed-in dashboard users. Only the server can call
-- this RPC. Never infer a different category for individual items in a batch.
create or replace function public.save_feed_order(
  p_actor text, p_category uuid, p_move uuid, p_target uuid, p_after boolean,
  p_expected text, p_updates jsonb, p_repair boolean
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog
as $$
declare
  cat uuid := p_category;
  ids uuid[];
  pos integer;
  changed integer;
  n integer;
begin
  if nullif(p_actor,'') is null or num_nonnulls(p_move,p_updates,nullif(p_repair,false)) <> 1 then
    raise sqlstate '22023' using message = 'invalid operation';
  end if;
  -- Compatibility with a single-category PATCH {updates:[{id,sort_number}]}.
  if p_updates is not null then
    if jsonb_typeof(p_updates) <> 'array' or jsonb_array_length(p_updates) not between 1 and 32767 then
      raise sqlstate '22023' using message = 'invalid list';
    end if;
    if cat is null then
      select category_id into cat from public.feeds where id = (p_updates->0->>'id')::uuid;
    end if;
  end if;

  perform 1 from public.feeds_category where id=cat for update;
  if not found then raise sqlstate 'P0409' using message = 'unknown category'; end if;
  select coalesce(array_agg(f.id order by f.sort_number, f.id),'{}'::uuid[]) into ids
    from (select id, sort_number from public.feeds where category_id=cat order by id for update) f;
  n := cardinality(ids);
  if n > 32767 then raise sqlstate '22003' using message = 'sort_number exceeds smallint'; end if;
  if (p_expected is not null or p_move is not null) and p_expected is distinct from md5(ids::text) then
    raise sqlstate 'P0409' using message = 'feed order changed';
  end if;

  if p_move is not null then
    if p_target is null or p_target=p_move or p_after is null then
      raise sqlstate '22023' using message = 'invalid target';
    end if;
    if not (p_move = any(ids) and p_target = any(ids)) then
      raise sqlstate 'P0409' using message = 'unknown item';
    end if;
    ids := array_remove(ids,p_move);
    pos := array_position(ids,p_target) - (case when p_after then 0 else 1 end);
    ids := ids[1:pos] || array[p_move] || ids[pos+1:n];
  elsif p_updates is not null then
    -- Validate the complete set first, then fill the remaining positions in
    -- their previous relative order. A bad item rolls back the entire batch.
    if not (select count(*) = count(distinct u.id) and count(*) = count(distinct u.sort_number)
        and count(*) = count(f.id) and bool_and(u.sort_number between 1 and n)
      from jsonb_to_recordset(p_updates) u(id uuid,sort_number integer)
      left join public.feeds f on f.id=u.id and f.category_id=cat) then
      raise sqlstate '22023' using message = 'invalid category or rank';
    end if;
    with requested as (
      select * from jsonb_to_recordset(p_updates) u(id uuid,sort_number integer)
    ), remaining as (
      select i.id, row_number() over(order by i.ord) as rn
      from unnest(ids) with ordinality i(id,ord)
      where not exists (select from requested r where r.id=i.id)
    ), slots as (
      select i, row_number() over(order by i) as rn from generate_series(1,n) i
      where not exists (select from requested r where r.sort_number=i)
    )
    select array_agg(d.id order by d.sort_number) into ids from (
      select id,sort_number from requested union all
      select remaining.id,slots.i from remaining join slots using(rn)
    ) d;
  end if;

  update public.feeds f set sort_number=d.rank
  from unnest(ids) with ordinality d(id,rank)
  where f.id=d.id and f.category_id=cat and f.sort_number is distinct from d.rank;
  get diagnostics changed = row_count;
  return jsonb_build_object('success',true,'updated',changed,'version',md5(ids::text));
end;
$$;
revoke all on function public.save_feed_order(text,uuid,uuid,uuid,boolean,text,jsonb,boolean)
  from public,anon,authenticated;
grant execute on function public.save_feed_order(text,uuid,uuid,uuid,boolean,text,jsonb,boolean)
  to service_role;
commit;
