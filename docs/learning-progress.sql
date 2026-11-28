-- 课程学习进度摘要表及原子写入函数。
-- 先在测试环境执行并验证，再应用到生产环境。

begin;

create table if not exists public.course_learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(user_id) on delete cascade,
  course_id uuid not null references public.courses(course_id) on delete cascade,
  video_id uuid not null references public.course_chapters(id) on delete cascade,
  max_progress_percent numeric(5, 2) not null default 0,
  last_position_seconds numeric(10, 2) not null default 0,
  completed boolean not null default false,
  last_viewed_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  constraint course_learning_progress_unique unique (user_id, course_id, video_id),
  constraint course_learning_progress_percent_check check (max_progress_percent between 0 and 100),
  constraint course_learning_progress_position_check check (last_position_seconds >= 0)
);

create index if not exists idx_learning_progress_course_user
  on public.course_learning_progress (course_id, user_id);
create index if not exists idx_learning_progress_course_video
  on public.course_learning_progress (course_id, video_id);
create index if not exists idx_learning_progress_last_viewed
  on public.course_learning_progress (course_id, last_viewed_at desc);

alter table public.course_learning_progress enable row level security;

create or replace function public.upsert_course_learning_progress(
  p_user_id uuid,
  p_course_id uuid,
  p_video_id uuid,
  p_progress_percent numeric,
  p_last_position_seconds numeric
)
returns public.course_learning_progress
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.course_learning_progress;
begin
  insert into public.course_learning_progress (
    user_id,
    course_id,
    video_id,
    max_progress_percent,
    last_position_seconds,
    completed,
    last_viewed_at
  ) values (
    p_user_id,
    p_course_id,
    p_video_id,
    least(greatest(p_progress_percent, 0), 100),
    greatest(p_last_position_seconds, 0),
    p_progress_percent >= 95,
    timezone('utc'::text, now())
  )
  on conflict (user_id, course_id, video_id) do update set
    max_progress_percent = greatest(
      public.course_learning_progress.max_progress_percent,
      excluded.max_progress_percent
    ),
    last_position_seconds = excluded.last_position_seconds,
    completed = public.course_learning_progress.completed or excluded.completed,
    last_viewed_at = excluded.last_viewed_at,
    updated_at = timezone('utc'::text, now())
  returning * into result;

  return result;
end;
$$;

revoke all on function public.upsert_course_learning_progress(uuid, uuid, uuid, numeric, numeric) from public;
grant execute on function public.upsert_course_learning_progress(uuid, uuid, uuid, numeric, numeric) to service_role;

commit;
