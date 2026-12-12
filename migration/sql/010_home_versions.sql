-- Requires the structured home_configs and home_config_versions tables.
begin;
create or replace function public.dashboard_home_versions(p_actor uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object('data',coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id,'note',v.remark,'created_at',v.created_at
  ) order by v.created_at desc nulls last,v.id desc),'[]'::jsonb))
  from public.home_config_versions v join public.home_configs c on c.id=v.config_id
  where v.user_id=p_actor and c.user_id=p_actor
$$;

create or replace function public.read_home_version(p_actor uuid,p_id uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  cfg public.home_configs;
  ver public.home_config_versions;
  doc jsonb;
  raw jsonb;
begin
  select * into cfg from public.home_configs where user_id=p_actor order by id limit 1;
  select * into ver from public.home_config_versions v
    where v.config_id=cfg.id and v.user_id=p_actor
      and (coalesce(p_id,cfg.current_version) is null or v.id=coalesce(p_id,cfg.current_version))
    order by v.created_at desc nulls last,v.id desc limit 1;
  if not found then
    if p_id is not null or cfg.current_version is not null then
      raise sqlstate 'P0404' using message='version unavailable';
    end if;
    -- Compatibility with an unversioned home on first use.
    raw := to_jsonb(cfg);
    if cfg.id is null and to_regclass('public.home_config') is not null then
      execute 'select to_jsonb(h) from public.home_config h where user_id=$1 order by updated_at desc limit 1'
        into raw using p_actor;
    end if;
    doc := coalesce(nullif(raw->'data','null'),nullif(raw->'config','null'),nullif(raw->'payload','null'));
    return jsonb_build_object('data',doc-'versionId');
  end if;

  raw := to_jsonb(ver);
  doc := coalesce(nullif(raw->'data','null'),nullif(raw->'config','null'),nullif(raw->'payload','null'));
  if doc is null then
    doc := jsonb_build_object('hero',ver.hero,'photoWall',ver.photo_wall,'brands',ver.brands,
      'curators',ver.curators,'students',ver.students,'breakCycle',ver.break_cycle,'designedFor',ver.designed_for);
  end if;
  return jsonb_build_object('data',doc || jsonb_build_object('versionId',ver.id,'created_at',ver.created_at));
end;
$$;

create or replace function public.write_home_version(
  p_actor uuid,p_action text,p_id uuid,p_config jsonb,p_note text,p_check boolean,p_expected uuid
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  cfg public.home_configs;
  current_id uuid;
  target uuid;
  created timestamptz;
  result jsonb;
begin
  if p_actor is null or p_action is null or p_action not in ('save','apply','delete') then
    raise sqlstate '22023' using message='invalid action';
  end if;
  -- Also serialize first save where there is no parent row to lock yet.
  perform pg_advisory_xact_lock(hashtextextended('home:'||p_actor,0));
  select * into cfg from public.home_configs where user_id=p_actor order by id limit 1 for update;
  if not found then
    if p_action<>'save' then raise sqlstate 'P0404' using message='home unavailable'; end if;
    insert into public.home_configs(user_id,name) values(p_actor,'default') returning * into cfg;
  end if;
  current_id := cfg.current_version;
  if current_id is null then
    select id into current_id from public.home_config_versions where config_id=cfg.id and user_id=p_actor
      order by created_at desc nulls last,id desc limit 1;
  end if;
  if p_check and current_id is distinct from p_expected then
    raise sqlstate 'P0409' using message='home changed';
  end if;

  if p_action='save' then
    if p_config is null or jsonb_typeof(p_config)<>'object' or jsonb_typeof(p_config->'hero') is distinct from 'object' then
      raise sqlstate '22023' using message='invalid config';
    end if;
    -- Even two saves in the same clock tick must prune in commit order.
    select greatest(clock_timestamp(),max(created_at)+interval '1 microsecond') into created
      from public.home_config_versions where config_id=cfg.id and user_id=p_actor;
    insert into public.home_config_versions(config_id,user_id,remark,hero,photo_wall,brands,
      students,curators,break_cycle,designed_for,published,created_at)
      values(cfg.id,p_actor,nullif(btrim(p_note),''),p_config->'hero',p_config->'photoWall',p_config->'brands',
        p_config->'students',p_config->'curators',p_config->'breakCycle',p_config->'designedFor',true,created)
      returning id,created_at into target,created;
  else
    select id,created_at into target,created from public.home_config_versions
      where id=p_id and config_id=cfg.id and user_id=p_actor for update;
    if not found then raise sqlstate 'P0404' using message='version unavailable'; end if;
  end if;

  if p_action='delete' then
    if target=current_id then raise sqlstate 'P0409' using message='cannot delete current version'; end if;
    delete from public.home_config_versions where id=target and config_id=cfg.id and user_id=p_actor;
    target := current_id;
  else
    update public.home_configs set current_version=target where id=cfg.id and user_id=p_actor;
    if p_action='save' then
      delete from public.home_config_versions where id in (
        select id from public.home_config_versions where config_id=cfg.id and user_id=p_actor and id<>target
        order by created_at desc nulls last,id desc offset 2
      );
    end if;
  end if;
  result := jsonb_build_object('success',true,'id',cfg.id,'versionId',target,
    'versions',public.dashboard_home_versions(p_actor)->'data');
  if p_action='apply' then return result || public.read_home_version(p_actor,target); end if;
  if p_action='save' then return result || jsonb_build_object('data',jsonb_build_object('id',target,'created_at',created)); end if;
  return result;
end;
$$;
revoke all on function public.dashboard_home_versions(uuid),public.read_home_version(uuid,uuid),
  public.write_home_version(uuid,text,uuid,jsonb,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.dashboard_home_versions(uuid),public.read_home_version(uuid,uuid),
  public.write_home_version(uuid,text,uuid,jsonb,text,boolean,uuid) to service_role;
commit;
