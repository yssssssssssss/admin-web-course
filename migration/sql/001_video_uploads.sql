begin;
alter table public.course_chapters add column if not exists vod_file_id text;
create index if not exists course_chapters_vod_file on public.course_chapters(vod_file_id);
-- Historical numeric identifiers were FileIds. Keep the original field for old clients.
update public.course_chapters set vod_file_id = transcoding_task_id
where vod_file_id is null and transcoding_task_id ~ '^[0-9]+$';
create table if not exists public.vod_uploads (
  id uuid primary key, course_id uuid not null, user_id uuid not null,
  replacement_id uuid, draft jsonb not null default '{}',
  session_hash text unique, file_id text unique, task_id text, media_url text,
  created_at timestamptz not null default now(), saved boolean not null default false
);
alter table public.vod_uploads enable row level security;
revoke all on public.vod_uploads from public, anon, authenticated;
grant select, insert, update, delete on public.vod_uploads to service_role;
create index if not exists vod_uploads_pending on public.vod_uploads (course_id,user_id,created_at) where not saved;
create index if not exists vod_uploads_recent on public.vod_uploads(user_id,created_at);
create or replace function public.limit_vod_uploads() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if (select count(*) from vod_uploads where user_id=new.user_id and created_at>now()-interval '1 minute')>=30 then
    raise exception using errcode='P0429',message='Too many uploads';
  end if;
  return new;
end $$;
drop trigger if exists vod_upload_limit on public.vod_uploads;
create trigger vod_upload_limit before insert on public.vod_uploads for each row execute function public.limit_vod_uploads();
commit;
