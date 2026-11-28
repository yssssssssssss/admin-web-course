--新用户
create table public.users (
  user_id uuid not null default gen_random_uuid (), -- 用户ID
  user_name character varying not null, -- 用户昵称
  user_code character varying null, -- 用户密码
  user_score integer null default 0, -- 用户积分
  create_time timestamp with time zone null default timezone ('utc'::text, now()), -- 创建时间
  phone text null, -- 手机号
  avatar_url text null, -- 用户头像URL
  constraint users_pkey primary key (user_id)
) TABLESPACE pg_default;

create index IF not exists idx_users_user_name on public.users using btree (user_name) TABLESPACE pg_default;


-- 专栏课表
create table public.courses (
  course_id uuid not null default extensions.uuid_generate_v4 (), -- 专栏课ID
  title text not null, -- 专栏课标题
  description text null, -- 专栏课描述
  cover_image text null, -- 专栏课封面图片
  created_at timestamp with time zone null, -- 创建时间
  owner_id uuid null, -- 专栏课所有者ID
  constraint courses_pkey primary key (course_id), -- 主键
) TABLESPACE pg_default;

-- 课程章节分类表
create table public.chapters_category (
  id uuid not null default gen_random_uuid (), -- 课程章节分类ID
  chapters_category text null, -- 课程章节分类名称
  created_at timestamp with time zone not null default now(), -- 创建时间
  course_id uuid null, -- 专栏课ID
  chapters_sort integer null default 0, -- 章节排序
  constraint chapters_category_pkey primary key (id), -- 主键
  constraint chapters_category_course_id_fkey foreign KEY (course_id) references courses (course_id) -- 外键约束，关联专栏课表
) TABLESPACE pg_default;

-- 课程视频表
create table public.course_chapters (
  id uuid not null default extensions.uuid_generate_v4 (), -- 课程章节ID
  title text not null, --视频标题
  description text null, --视频介绍
  cover_image_url text null, -- 封面图片URL
  video_url text null, -- 视频URL
  chapter_group text, -- 章节名称（不建外检但是要匹配chapters_category表chapters_category）
  chapter_number real not null, -- 视频排序
  created_at timestamp with time zone not null default now(), -- 创建时间
  updated_at timestamp with time zone not null default now(), -- 更新时间
  course_id uuid null, -- 专栏课ID
  category_id uuid null, -- 章节分类ID
  constraint course_chapters_pkey primary key (id), -- 主键
  constraint course_chapters_course_id_fkey foreign KEY (course_id) references courses (course_id) on delete CASCADE -- 外键约束，关联专栏课表
) TABLESPACE pg_default;

create trigger update_course_chapters_updated_at BEFORE
update on course_chapters for EACH row
execute FUNCTION update_updated_at_column ();


-- 授权表
create table public.course_authorizations (
  id uuid not null default gen_random_uuid (), -- 授权记录唯一标识，主键
  user_id uuid not null, -- 被授权用户ID，外键关联users表
  course_id uuid not null, -- 授权课程ID，外键关联courses表
  start_date date null, -- 授权开始日期，可为空
  end_date date null, -- 授权结束日期，可为空
  status character varying(20) not null default 'active'::character varying, -- 授权状态，可选值：active、expired、revoked
  created_at timestamp with time zone not null default timezone ('utc'::text, now()), -- 授权记录创建时间
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()), -- 授权记录更新时间
  constraint course_authorizations_pkey primary key (id),
  constraint course_authorizations_course_id_fkey foreign KEY (course_id) references courses (course_id) on delete CASCADE,
  constraint course_authorizations_user_id_fkey foreign KEY (user_id) references users (user_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_course_authorizations_user_id on public.course_authorizations using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_course_authorizations_course_id on public.course_authorizations using btree (course_id) TABLESPACE pg_default;

create index IF not exists idx_course_authorizations_status on public.course_authorizations using btree (status) TABLESPACE pg_default;

create index IF not exists idx_course_authorizations_end_date on public.course_authorizations using btree (end_date) TABLESPACE pg_default;

课程学习进度摘要表（执行前请在测试环境验证）：
-- 完整建表、索引和原子 UPSERT 函数见 docs/learning-progress.sql
create table public.course_learning_progress (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  course_id uuid not null,
  video_id uuid not null,
  max_progress_percent numeric(5,2) not null default 0,
  last_position_seconds numeric(10,2) not null default 0,
  completed boolean not null default false,
  last_viewed_at timestamp with time zone null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint course_learning_progress_pkey primary key (id),
  constraint course_learning_progress_unique unique (user_id, course_id, video_id),
  constraint course_learning_progress_user_fkey foreign key (user_id) references users (user_id) on delete cascade,
  constraint course_learning_progress_course_fkey foreign key (course_id) references courses (course_id) on delete cascade,
  constraint course_learning_progress_video_fkey foreign key (video_id) references course_chapters (id) on delete cascade
) TABLESPACE pg_default;

场景类别表：
create table public.feeds_category (
  id uuid not null default gen_random_uuid (),
  feed_name text not null, --场景类别名称
  sort_number smallint null, -- 排序号
  scene_status boolean null default true, -- 上架状态
  constraint feeds_category_pkey primary key (id)
) TABLESPACE pg_default;

feed详情表:
create table public.feeds (
  id uuid not null default gen_random_uuid (),
  img_url text null, -- 商品图片URL
  feed_title text null, -- feed标题
  feed_itme text null, -- feed单品
  category_id uuid null default gen_random_uuid (), -- 场景类别ID
  character_style text null, -- 人物风格
  status boolean null default true, -- 上架状态
  sort_number smallint null, -- 排序号
  img_source text null, --图片来源
  constraint feeds_pkey primary key (id), -- 主键
  constraint feeds_category_id_fkey foreign KEY (category_id) references feeds_category (id) -- 外键约束，关联场景类别表
) TABLESPACE pg_default;

