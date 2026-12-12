begin;

-- Clamp to the last real page if the last item on a page was just removed.
create or replace function public.dashboard_page(p_page int,p_size int,p_total bigint)
returns jsonb language plpgsql immutable security invoker set search_path=pg_catalog as $$
declare
  pages bigint;
begin
  if p_page is null or p_page < 1 or p_size is null or p_size not between 1 and 50 then
    raise sqlstate '22023' using message='invalid pagination';
  end if;
  pages := (p_total+p_size-1)/p_size;
  return jsonb_build_object('page',greatest(1,least(p_page,pages)), 'pageSize',p_size,
    'total',p_total, 'totalPages',pages);
end;
$$;

create or replace function public.dashboard_cases(p_actor uuid,p_page int,p_size int)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  paging jsonb;
  rows_json jsonb;
  page_ids uuid[];
begin
  select public.dashboard_page(p_page,p_size,count(*)) into paging
    from public.cases where target_user_id=p_actor;
  -- Offset only over keys. Do not detoast bodies or slice tags for skipped rows.
  page_ids := array(
    select id from public.cases where target_user_id=p_actor
    order by case when is_pinned then 0 when status='draft' then 1 else 2 end,
      coalesce(pinned_at,created_at) desc nulls last, created_at desc nulls last,id
    limit p_size offset ((paging->>'page')::bigint-1)*p_size
  );
  select jsonb_agg(jsonb_build_object(
    'id',c.id,'title',c.title,'content',left(c.content,160),'user_name',c.user_name,
    'user_avatar',c.user_avatar,'created_at',c.created_at,'status',c.status,'is_pinned',c.is_pinned,
    'tags',jsonb_path_query_array(to_jsonb(c.tags),'$[0 to 1]')
  ) order by array_position(page_ids,c.id)) into rows_json
  from public.cases c where c.id=any(page_ids) and c.target_user_id=p_actor;
  return jsonb_build_object('pagination',paging,'data',coalesce(rows_json,'[]'::jsonb));
end;
$$;

revoke all on function public.dashboard_page(int,int,bigint),public.dashboard_cases(uuid,int,int)
  from public,anon,authenticated;
grant execute on function public.dashboard_page(int,int,bigint),public.dashboard_cases(uuid,int,int)
  to service_role;

-- The version is the complete owner-scoped order, not the page. All new
-- membership changes use the same transaction lock. Legacy sort locks by id.
create or replace function public.activity_order_ids(p_actor uuid)
returns uuid[] language sql stable security invoker set search_path=pg_catalog as $$
  select coalesce(array_agg(id order by sort_number nulls last,created_at desc,id),'{}'::uuid[])
  from public.activities where user_id=p_actor
$$;

create or replace function public.dashboard_activities(p_actor uuid,p_page int,p_size int,p_published boolean)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  paging jsonb;
  ids uuid[];
  items jsonb;
  first_index int;
begin
  if p_published then
    select coalesce(array_agg(id order by sort_number nulls last,created_at desc,id),'{}'::uuid[]) into ids
      from public.activities where user_id=p_actor and status='published';
  else
    ids := public.activity_order_ids(p_actor);
  end if;
  paging := public.dashboard_page(p_page,p_size,cardinality(ids));
  first_index := ((paging->>'page')::int-1)*p_size+1;
  select jsonb_agg(jsonb_build_object(
    'id',a.id,'title',a.title,'cover_url',a.cover_url,'start_at',a.start_at,'end_at',a.end_at,
    'location',a.location,'jump_url',a.jump_url,'status',a.status,'sort_number',a.sort_number
  ) order by page.ord) into items
  from unnest(ids[first_index:first_index+p_size-1]) with ordinality page(id,ord)
  join public.activities a on a.id=page.id and a.user_id=p_actor;
  return jsonb_build_object('data',coalesce(items,'[]'::jsonb),'pagination',paging,'version',md5(ids::text));
end;
$$;

create or replace function public.move_activity(p_actor uuid,p_id uuid,p_rank int,p_expected text,p_size int)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  ids uuid[];
  changed int;
begin
  perform pg_advisory_xact_lock(hashtextextended('activities:'||p_actor,0));
  perform 1 from public.activities where user_id=p_actor order by id for update;
  ids := public.activity_order_ids(p_actor);
  if p_id is null or not (p_id=any(ids)) or p_expected is distinct from md5(ids::text) then
    raise sqlstate 'P0409' using message='activity list changed';
  end if;
  if p_rank is null or p_rank not between 1 and cardinality(ids) or p_size is null or p_size not between 1 and 50 then
    raise sqlstate '22023' using message='invalid rank';
  end if;
  ids := array_remove(ids,p_id);
  ids := ids[1:p_rank-1] || array[p_id] || ids[p_rank:cardinality(ids)];
  update public.activities a set sort_number=d.rank
    from unnest(ids) with ordinality d(id,rank)
    where a.user_id=p_actor and a.id=d.id and a.sort_number is distinct from d.rank;
  get diagnostics changed = row_count;
  return public.dashboard_activities(p_actor,1+(p_rank-1)/p_size,p_size,false)
    || jsonb_build_object('success',true,'changed',changed);
end;
$$;

create or replace function public.append_activity(p_actor uuid,p_item jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  entry public.activities;
  created public.activities;
  last_rank int;
begin
  if p_actor is null or nullif(btrim(p_item->>'title'),'') is null then
    raise sqlstate '22023' using message='invalid activity';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('activities:'||p_actor,0));
  perform 1 from public.activities where user_id=p_actor order by id for update;
  -- Older data can contain nulls or ties. Preserve its display order on append.
  with ranked as (
    select id,row_number() over(order by sort_number nulls last,created_at desc,id) as n
    from public.activities where user_id=p_actor
  )
  update public.activities a set sort_number=r.n from ranked r
    where a.id=r.id and a.user_id=p_actor and a.sort_number is distinct from r.n;
  select count(*) into last_rank from public.activities where user_id=p_actor;
  entry := jsonb_populate_record(null::public.activities,p_item - 'user_id' - 'id' - 'sort_number');
  insert into public.activities(user_id,title,cover_url,start_at,end_at,location,jump_url,status,sort_number)
    values(p_actor,entry.title,entry.cover_url,entry.start_at,entry.end_at,entry.location,entry.jump_url,
      coalesce(entry.status,'draft'),last_rank+1) returning * into created;
  return to_jsonb(created);
end;
$$;

create or replace function public.remove_activity(p_actor uuid,p_id uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('activities:'||p_actor,0));
  perform 1 from public.activities where id=p_id and user_id=p_actor for update;
  if not found then return false; end if;
  delete from public.community where activite_id=p_id;
  delete from public.activities where id=p_id and user_id=p_actor;
  return found;
end;
$$;
revoke all on function public.dashboard_activities(uuid,int,int,boolean),public.activity_order_ids(uuid),
  public.move_activity(uuid,uuid,int,text,int),public.append_activity(uuid,jsonb),public.remove_activity(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.dashboard_activities(uuid,int,int,boolean),public.activity_order_ids(uuid),
  public.move_activity(uuid,uuid,int,text,int),public.append_activity(uuid,jsonb),public.remove_activity(uuid,uuid)
  to service_role;
commit;
