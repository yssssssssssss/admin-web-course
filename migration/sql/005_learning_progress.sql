-- Requires docs/learning-progress.sql. Called only by the authenticated server.
begin;

-- Older installations may have only owner_id. Apply the same predicate to
-- the course selector, report and detail, including the mini-app boundary.
create or replace function public.learning_course_visible(
  c jsonb, actor text, app text, allow_all boolean
) returns boolean
language sql immutable security invoker set search_path = pg_catalog
as $$
  select nullif(actor, '') is not null and (
    allow_all is true or (
      coalesce(c->>'user_id', c->>'owner_id') is not distinct from actor
      and (nullif(c->>'app_id', '') is null or c->>'app_id' is not distinct from app)
    )
  )
$$;
revoke all on function public.learning_course_visible(jsonb,text,text,boolean) from public, anon, authenticated;
grant execute on function public.learning_course_visible(jsonb,text,text,boolean) to service_role;

-- Rank all grants before filtering. An old active row cannot bypass a later revocation.
create or replace function public.active_learning_students(p_course_id uuid, p_student_id uuid)
returns table(user_id uuid)
language sql stable security invoker set search_path = pg_catalog
as $$
  select latest.user_id
  from (
    select distinct on (a.user_id) a.user_id, a.status, a.start_date, a.end_date
    from public.course_authorizations a
    where a.course_id = p_course_id and (p_student_id is null or a.user_id = p_student_id)
    order by a.user_id, a.created_at desc nulls last, a.id desc
  ) latest
  where latest.status = 'active'
    and (latest.start_date is null or latest.start_date <= (now() at time zone 'UTC')::date)
    and (latest.end_date is null or latest.end_date >= (now() at time zone 'UTC')::date)
$$;
revoke all on function public.active_learning_students(uuid,uuid) from public, anon, authenticated;
grant execute on function public.active_learning_students(uuid,uuid) to service_role;

create or replace function public.course_learning_report(
  p_course_id uuid, p_actor text, p_app_id text, p_allow_all boolean,
  p_page integer, p_size integer, p_query text, p_student_id uuid
) returns jsonb
language plpgsql stable security invoker set search_path = pg_catalog
as $$
declare
  course jsonb;
  video_count int;
  result jsonb;
begin
  if p_course_id is null and p_student_id is null then
    select jsonb_build_object('courses', coalesce(jsonb_agg(jsonb_build_object(
      'course_id', c.course_id, 'title', c.title,
      'created_at', c.created_at, 'sort_number', to_jsonb(c)->'sort_number'
    ) order by (to_jsonb(c)->>'sort_number')::int nulls last, c.created_at desc, c.course_id), '[]'::jsonb))
    into result from public.courses c
    where public.learning_course_visible(to_jsonb(c),p_actor,p_app_id,p_allow_all);
    return result;
  end if;

  select to_jsonb(c) into course from public.courses c where c.course_id = p_course_id;
  if not found then
    raise sqlstate 'P0404' using message = 'course not found';
  end if;
  if not public.learning_course_visible(course,p_actor,p_app_id,p_allow_all) then
    raise sqlstate 'P0403' using message = 'course access denied';
  end if;
  if p_page is null or p_page < 1 or p_size is null or p_size not between 1 and 100 then
    raise sqlstate '22023' using message = 'invalid page';
  end if;

  if p_student_id is not null then
    if not exists (select from public.active_learning_students(p_course_id,p_student_id)) then
      raise sqlstate 'P0401' using message = 'inactive student';
    end if;

    select jsonb_build_object(
      'student', jsonb_build_object('userId', u.user_id, 'userName',
        coalesce(nullif(u.user_name, ''), '未命名用户'), 'avatarUrl', nullif(u.avatar_url, '')),
      'videos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'videoId', v.id, 'title', coalesce(nullif(v.title, ''), '未命名视频'),
          'chapterGroup', nullif(v.chapter_group, ''), 'chapterNumber', v.chapter_number,
          'percent', coalesce(p.max_progress_percent, 0), 'completed', coalesce(p.completed, false),
          'lastPositionSeconds', coalesce(p.last_position_seconds, 0), 'lastViewedAt', p.last_viewed_at
        ) order by v.chapter_number, v.id)
        from public.course_chapters v
        left join public.course_learning_progress p on p.video_id = v.id
          and p.course_id = p_course_id and p.user_id = p_student_id
        where v.course_id = p_course_id
      ), '[]'::jsonb)
    ) into result from public.users u where u.user_id = p_student_id;
    if not found then
      raise sqlstate 'P0402' using message = 'student not found';
    end if;
    return result;
  end if;

  select count(*) into video_count from public.course_chapters where course_id = p_course_id;

  with progress as (
    select p.user_id, max(p.last_viewed_at) as viewed,
      count(*) filter (where p.completed) as completed,
      round(sum(p.max_progress_percent) / nullif(video_count, 0), 2) as percent
    from public.course_learning_progress p
    join public.course_chapters v on v.id = p.video_id and v.course_id = p_course_id
    where p.course_id = p_course_id
    group by p.user_id
  ), students as materialized (
    select u.user_id, coalesce(nullif(u.user_name, ''), '未命名用户') as name,
      nullif(u.avatar_url, '') as avatar, p.viewed, p.user_id is not null as started,
      coalesce(p.completed, 0) as completed, coalesce(p.percent, 0) as percent
    from public.active_learning_students(p_course_id,null) a join public.users u using (user_id)
    left join progress p using (user_id)
  ), matches as (
    select * from students
    where coalesce(p_query, '') = '' or strpos(lower(name), lower(p_query)) > 0
  ), page_rows as (
    select * from matches
    order by viewed desc nulls last, percent desc, user_id
    limit p_size offset (p_page::bigint - 1) * p_size
  ), totals as (
    select count(*) as hits from matches
  )
  select jsonb_build_object(
    'course', jsonb_build_object('id', p_course_id, 'title', coalesce(nullif(course->>'title',''), '未命名课程')),
    'stats', (select jsonb_build_object(
      'totalVideos', video_count, 'totalStudents', count(*),
      'startedStudents', count(*) filter (where started),
      'completedVideos', coalesce(sum(completed), 0),
      'averagePercent', coalesce(round(avg(percent), 2), 0)
    ) from students),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
      'userId', user_id, 'userName', name, 'avatarUrl', avatar,
      'percent', percent, 'completedVideos', completed, 'totalVideos', video_count,
      'started', started, 'lastViewedAt', viewed
    ) order by viewed desc nulls last, percent desc, user_id) from page_rows), '[]'::jsonb),
    'pagination', jsonb_build_object('page', p_page, 'pageSize', p_size,
      'total', hits, 'totalPages', (hits + p_size - 1) / p_size)
  ) into result from totals;
  return result;
end;
$$;

revoke all on function public.course_learning_report(uuid,text,text,boolean,integer,integer,text,uuid)
  from public, anon, authenticated;
grant execute on function public.course_learning_report(uuid,text,text,boolean,integer,integer,text,uuid)
  to service_role;
commit;
