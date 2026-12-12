-- Requires docs/feeds-ai-fields.sql and 006_feed_order.sql.
begin;

create or replace function public.feed_is_analyzed(f public.feeds)
returns boolean language sql immutable security invoker set search_path=pg_catalog as $$
  select f.ai_analyzed_at is not null or coalesce(nullif(f.prompt_top,''),nullif(f.prompt_top1,''),
    nullif(f.prompt_top2,''),nullif(f.prompt_bottom,''),nullif(f.prompt_shoes,''),
    nullif(f.prompt_accessories,''),nullif(f.prompt_scene,'')) is not null
$$;

create or replace function public.read_feed_page(
  p_view text, p_category uuid, p_offset integer, p_version text
) returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  ids uuid[];
  version text;
  items jsonb;
begin
  if p_view = 'summary' then
    select jsonb_agg(jsonb_build_object(
      'id',c.id,'feed_name',c.feed_name,'sort_number',c.sort_number,'scene_status',c.scene_status,
      'total',coalesce(a.total,0),'sort_issue',coalesce(a.issue,false)
    ) order by c.sort_number,c.id) into items
    from public.feeds_category c left join (
      select category_id,count(*) total,
        count(distinct sort_number) <> count(*) or min(sort_number) <> 1 or max(sort_number) <> count(*) as issue
      from public.feeds group by category_id
    ) a on a.category_id=c.id;
    return jsonb_build_object('data',coalesce(items,'[]'::jsonb));
  end if;
  if not exists (select from public.feeds_category where id=p_category) then
    raise sqlstate 'P0404' using message = 'unknown category';
  end if;
  if p_view = 'targets' then
    select jsonb_agg(f.id order by f.id) into items from public.feeds f
    where f.category_id=p_category and not public.feed_is_analyzed(f);
    return jsonb_build_object('data',coalesce(items,'[]'::jsonb));
  end if;
  if p_view not in ('manual','recent') or p_offset not between 0 and 2147483617 then
    raise sqlstate '22023' using message = 'invalid page';
  end if;

  -- Versions cover the complete order, including unloaded rows. Offset pages
  -- cannot silently skip or duplicate an item after an insert or a new analysis.
  select coalesce(array_agg(id order by case when p_view='recent' then ai_analyzed_at end desc nulls last,
      sort_number,id),'{}'::uuid[]) into ids
  from public.feeds where category_id=p_category;
  version := md5(ids::text);
  if (p_version is not null or p_offset > 0) and p_version is distinct from version then
    raise sqlstate 'P0409' using message = 'feed page changed';
  end if;
  select jsonb_agg(jsonb_build_object(
    'id',f.id,'category_id',f.category_id,'sort_number',f.sort_number,'img_url',f.img_url,
    'feed_title',f.feed_title,'feed_itme',f.feed_itme,'img_source',f.img_source,'status',f.status,
    'character_style',f.character_style,'ai_analyzed_at',f.ai_analyzed_at,
    'is_analyzed',public.feed_is_analyzed(f)
  ) order by page.ord) into items
  from unnest(ids[p_offset+1:p_offset+30]) with ordinality page(id,ord)
  join public.feeds f using (id);
  return jsonb_build_object('data',coalesce(items,'[]'::jsonb),'total',cardinality(ids),'version',version);
end;
$$;

revoke all on function public.feed_is_analyzed(public.feeds) from public, anon, authenticated;
grant execute on function public.feed_is_analyzed(public.feeds) to service_role;
revoke all on function public.read_feed_page(text,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.read_feed_page(text,uuid,integer,text) to service_role;

-- Serialize appends with moves and other uploads. The first loaded page
-- cannot be used to determine the end of the category.
create or replace function public.append_feed(p_category uuid, p_feed_id uuid, p_img_url text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  next_rank integer;
  item public.feeds;
begin
  perform 1 from public.feeds_category where id=p_category for update;
  if not found then raise sqlstate 'P0409' using message='unknown category'; end if;
  select greatest(coalesce(max(sort_number),0),0)+1 into next_rank from public.feeds where category_id=p_category;
  if p_feed_id is null then
    if nullif(p_img_url,'') is null then raise sqlstate '22023' using message='missing image'; end if;
    insert into public.feeds(category_id,img_url,sort_number,status)
    values(p_category,p_img_url,next_rank,true) returning * into item;
  else
    update public.feeds set category_id=p_category,sort_number=next_rank
    where id=p_feed_id and category_id is distinct from p_category returning * into item;
    if not found then raise sqlstate 'P0409' using message='item changed'; end if;
  end if;
  return to_jsonb(item);
end;
$$;
revoke all on function public.append_feed(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.append_feed(uuid,uuid,text) to service_role;

-- A unique claim prevents two workers from submitting the same batch item.
-- Keep an unresolved claim if the provider may have accepted a request.
create table if not exists public.feed_analysis_claims(
  feed_id uuid primary key references public.feeds(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.feed_analysis_claims enable row level security;
revoke all on table public.feed_analysis_claims from public,anon,authenticated;
grant select,insert,delete on public.feed_analysis_claims to service_role;

create or replace function public.claim_feed_analysis(p_category uuid,p_id uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
begin
  perform 1 from public.feeds f where f.id=p_id and f.category_id=p_category
    and not public.feed_is_analyzed(f) for update;
  if not found then return false; end if;
  insert into public.feed_analysis_claims(feed_id) values(p_id) on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.claim_feed_analysis(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_feed_analysis(uuid,uuid) to service_role;
commit;
