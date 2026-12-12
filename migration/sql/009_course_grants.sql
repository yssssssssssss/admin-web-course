-- Requires 005 and 008. Only the server can supply the actor and mini-app.
begin;
create or replace function public.grant_version(a public.course_authorizations)
returns text language sql stable strict security invoker set search_path=pg_catalog as $$
  select md5(jsonb_build_array(a.id,a.status,a.start_date,a.end_date,a.created_at,to_jsonb(a)->'updated_at')::text)
$$;

create or replace function public.dashboard_grants(
  p_actor uuid,p_app text,p_course uuid,p_page int,p_size int,p_query text
) returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  result jsonb;
  today date := (now() at time zone 'UTC')::date;
  term text := lower(btrim(coalesce(p_query,'')));
begin
  if not exists(select 1 from public.courses c where c.course_id=p_course
    and public.learning_course_visible(to_jsonb(c),p_actor::text,p_app,false)) then
    raise sqlstate 'P0404' using message='course unavailable';
  end if;
  -- Apply the same tie breaker as active_learning_students. Management also
  -- needs revoked and future grants so that they can be changed.
  with latest as (
    select distinct on (a.user_id) a.id,a.user_id,a.created_at
    from public.course_authorizations a where a.course_id=p_course
    order by a.user_id,a.created_at desc nulls last,a.id desc
  ), matches as materialized (
    select l.* from latest l join public.users u on u.user_id=l.user_id
    where u.app_id=nullif(p_app,'') and (term='' or strpos(lower(u.user_name),term)>0 or strpos(u.phone::text,term)>0)
  ), paging as materialized (
    select public.dashboard_page(p_page,p_size,count(*)) as meta from matches
  ), batch as (
    select * from matches order by created_at desc nulls last,id desc
    limit p_size offset (select ((meta->>'page')::bigint-1)*p_size from paging)
  ), details as (
    select u.user_id,coalesce(u.user_name,'') as user_name,u.phone,u.avatar_url,u.create_time,
      a.id,a.created_at,a.start_date,a.end_date,public.grant_version(a) as version,
      case when a.status is distinct from 'active' then coalesce(a.status::text,'revoked')
           when a.end_date<today then 'expired' when a.start_date>today then 'scheduled'
           else 'active' end as state
    from batch b join public.users u using(user_id) join public.course_authorizations a on a.id=b.id
  )
  select jsonb_build_object('pagination',(select meta from paging),
    'data',coalesce(jsonb_agg(jsonb_build_object(
      'user_id',d.user_id,'user_name',d.user_name,'phone',d.phone,'avatar_url',d.avatar_url,'create_time',d.create_time,
      'version',d.version,'hasPermission',d.state='active',
      'authorizationInfo',jsonb_build_object('status',d.state,'start_date',d.start_date,'end_date',d.end_date)
    ) order by d.created_at desc nulls last,d.id desc),'[]'::jsonb))
  into result from details d;
  return result;
end;
$$;

create or replace function public.grant_snapshot(p_actor uuid,p_app text,p_course uuid,p_student uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  versions jsonb;
begin
  if not exists(select 1 from public.users where user_id=p_student and app_id=nullif(p_app,'')) then
    raise sqlstate 'P0403' using message='student unavailable';
  end if;
  select jsonb_object_agg(latest.course_id,public.grant_version(latest)) into versions from (
    select distinct on (a.course_id) a.* from public.course_authorizations a
    join public.courses c on c.course_id=a.course_id
    where a.user_id=p_student and public.learning_course_visible(to_jsonb(c),p_actor::text,p_app,false)
    order by a.course_id,a.created_at desc nulls last,a.id desc
  ) latest;
  if versions->>p_course::text is null then
    raise sqlstate 'P0404' using message='grant unavailable';
  end if;
  return jsonb_build_object('versions',versions);
end;
$$;

create or replace function public.change_grants(
  p_actor uuid,p_app text,p_course uuid,p_student uuid,p_courses uuid[],p_action text,
  p_start date,p_end date,p_expected jsonb
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  n int := cardinality(p_courses);
  matched int;
  latest_ids uuid[];
  conflict boolean;
begin
  if p_action is null or p_action not in ('add','delete','active','revoked','expired')
     or n is null or n=0 or p_course is null or array_position(p_courses,p_course) is null
     or n<>(select count(distinct id) from unnest(p_courses) t(id))
     or (n>1 and (p_action<>'active' or p_expected is null))
     or (p_expected is not null and jsonb_typeof(p_expected)<>'object') or p_start>p_end then
    raise sqlstate '22023' using message='invalid grant request';
  end if;

  -- Lock courses in a stable order even for missing grants. Recheck permissions
  -- after a concurrent ownership change, before writing anything.
  perform 1 from public.courses c where c.course_id=any(p_courses)
    and public.learning_course_visible(to_jsonb(c),p_actor::text,p_app,false) order by c.course_id for update;
  get diagnostics matched = row_count;
  if matched<>n then raise sqlstate 'P0403' using message='course unavailable'; end if;
  perform 1 from public.users where user_id=p_student and app_id=nullif(p_app,'') for share;
  if not found then raise sqlstate 'P0403' using message='student unavailable'; end if;
  perform 1 from public.course_authorizations where user_id=p_student and course_id=any(p_courses)
    order by course_id,id for update;

  with latest as (
    select distinct on (a.course_id) a.* from public.course_authorizations a
    where a.user_id=p_student and a.course_id=any(p_courses)
    order by a.course_id,a.created_at desc nulls last,a.id desc
  )
  select array_agg(l.id) filter(where l.id is not null),
    bool_or(case when p_action='add' then l.id is not null
      when t.id=p_course and l.id is null then true
      when p_expected is not null then (p_expected->>t.id::text) is distinct from
        (case when l.id is not null then public.grant_version(l) end)
      else false end)
    into latest_ids,conflict from unnest(p_courses) t(id) left join latest l on l.course_id=t.id;
  if conflict then raise sqlstate 'P0409' using message='grant changed'; end if;

  if p_action='delete' then
    -- Explicit removal must not reveal an older active record.
    delete from public.course_authorizations where course_id=p_course and user_id=p_student;
  elsif p_action='add' then
    insert into public.course_authorizations(course_id,user_id,status,start_date,end_date)
    values(p_course,p_student,'revoked',null,null);
  else
    update public.course_authorizations set status=p_action,
      start_date=case when p_action='active' then p_start else start_date end,
      end_date=case when p_action='active' then p_end else end_date end
      where id=any(latest_ids);
    insert into public.course_authorizations(course_id,user_id,status,start_date,end_date)
      select t.id,p_student,'active',p_start,p_end from unnest(p_courses) t(id)
      where not exists(select 1 from public.course_authorizations a where a.user_id=p_student and a.course_id=t.id);
  end if;
  return jsonb_build_object('success',true,'count',n);
end;
$$;

revoke all on function public.grant_version(public.course_authorizations),
  public.dashboard_grants(uuid,text,uuid,int,int,text),public.grant_snapshot(uuid,text,uuid,uuid),
  public.change_grants(uuid,text,uuid,uuid,uuid[],text,date,date,jsonb) from public,anon,authenticated;
grant execute on function public.grant_version(public.course_authorizations),
  public.dashboard_grants(uuid,text,uuid,int,int,text),public.grant_snapshot(uuid,text,uuid,uuid),
  public.change_grants(uuid,text,uuid,uuid,uuid[],text,date,date,jsonb) to service_role;
commit;
