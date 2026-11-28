begin;
-- Compare-and-swap also protects a password reset concurrent with login.
create or replace function public.upgrade_admin_password(p_user uuid,p_current text,p_hash text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_hash !~ '^scrypt-v1\$[0-9a-f]{32}\$[0-9a-f]{128}$' then raise exception 'invalid credential format'; end if;
  update users set user_code=p_hash where user_id=p_user and user_code=p_current;
  return found;
end $$;
revoke all on function public.upgrade_admin_password(uuid,text,text) from public,anon,authenticated;
grant execute on function public.upgrade_admin_password(uuid,text,text) to service_role;
commit;
