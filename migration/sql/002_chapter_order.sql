begin;
-- Each call holds the course lock until all changes commit or roll back.
create or replace function public.save_chapter_order(
  p_course uuid, p_actor uuid, p_kind text, p_rows jsonb,
  p_chapter uuid default null, p_category uuid default null
) returns integer language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  old_category uuid;
  next_number integer;
  affected integer;
  owner_record jsonb;
begin
  select to_jsonb(c) into strict owner_record from courses c where course_id=p_course for update;
  if coalesce(owner_record->>'user_id',owner_record->>'owner_id') is distinct from p_actor::text then
    raise exception 'course access denied';
  end if;
  if p_kind in ('delete','move') then
    select category_id into strict old_category from course_chapters where course_id=p_course and id=p_chapter for update;
    if p_kind='delete' then
      delete from course_chapters where id=p_chapter and course_id=p_course;
    else
      perform 1 from chapters_category where id=p_category and course_id=p_course;
      if not found then raise exception 'unknown category'; end if;
      select coalesce(max(chapter_number),0)+1 into next_number from course_chapters
        where course_id=p_course and category_id=p_category and id<>p_chapter;
      update course_chapters set category_id=p_category, chapter_number=next_number
        where id=p_chapter and course_id=p_course;
    end if;
    with ranked as (select id,row_number() over(order by chapter_number,id) n
      from course_chapters where course_id=p_course and category_id is not distinct from old_category)
    update course_chapters c set chapter_number=r.n from ranked r where c.id=r.id;
    return next_number;
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)=0 then raise exception 'invalid order'; end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(id uuid, n integer) where id is null or n is null or n<0) then
    raise exception 'invalid order row';
  end if;
  if (select count(distinct n) from jsonb_to_recordset(p_rows) as r(n integer))<>jsonb_array_length(p_rows) then
    raise exception 'duplicate position';
  end if;
  if p_kind='categories' then
    if (select count(*) from chapters_category where course_id=p_course)<>jsonb_array_length(p_rows) then
      raise exception 'category list has changed';
    end if;
    update chapters_category c set chapters_sort=r.n from jsonb_to_recordset(p_rows) as r(id uuid,n integer)
      where c.course_id=p_course and c.id=r.id;
  elsif p_kind='chapters' then
    if p_category is not null and not exists(select 1 from chapters_category where course_id=p_course and id=p_category) then
      raise exception 'invalid category';
    end if;
    if exists(select 1 from course_chapters c where c.course_id=p_course and c.category_id is not distinct from p_category
      and not exists(select 1 from jsonb_to_recordset(p_rows) as r(id uuid) where r.id=c.id)) then
      raise exception 'chapter list has changed';
    end if;
    update course_chapters c set chapter_number=r.n, category_id=p_category
      from jsonb_to_recordset(p_rows) as r(id uuid,n integer)
      where c.course_id=p_course and c.id=r.id and (c.category_id is null or c.category_id is not distinct from p_category);
  else
    raise exception 'unknown operation';
  end if;
  get diagnostics affected=row_count;
  if affected<>jsonb_array_length(p_rows) then raise exception 'invalid or stale order'; end if;
  return affected;
end $$;
revoke all on function public.save_chapter_order(uuid,uuid,text,jsonb,uuid,uuid) from public, anon, authenticated;
grant execute on function public.save_chapter_order(uuid,uuid,text,jsonb,uuid,uuid) to service_role;
commit;
