import {readFileSync} from 'node:fs';

// Called only on a fresh database created by the local benchmark or test.
export async function installProgress(db, dir, migrate = true) {
  await db.exec(`
    create table courses(course_id uuid primary key, user_id uuid, owner_id uuid, app_id text, title text, created_at timestamptz, sort_number int);
    create table users(user_id uuid primary key, user_name text, avatar_url text);
    create table course_chapters(id uuid primary key, course_id uuid references courses,
      title text, chapter_number real, chapter_group text);
  `);
  await installProgressTables(db,dir);
  if (migrate) await db.exec(readFileSync(dir+'/migration/sql/005_learning_progress.sql', 'utf8'));
}

export async function installProgressTables(db, dir) {
  await db.exec(`
    create table course_authorizations(id uuid primary key default gen_random_uuid(), course_id uuid references courses,
      user_id uuid references users, status text default 'active', start_date date, end_date date,
      created_at timestamptz default now());
    create index on course_authorizations(course_id);
    create index on course_authorizations(user_id);
    create index on course_authorizations(status);
    create index on course_authorizations(end_date);
  `);
  await db.exec(readFileSync(dir+'/docs/learning-progress.sql', 'utf8'));
  await db.exec('grant select on courses, users, course_chapters, course_authorizations, course_learning_progress to service_role');
}

export async function seedProgress(db, course, owner, n) {
  await db.exec('truncate course_learning_progress, course_authorizations, course_chapters, users, courses');
  await db.query("insert into courses(course_id, user_id, title) values($1, $2, 'Fixture')", [course, owner]);
  await db.query(`insert into course_chapters(id, course_id, title, chapter_number)
    select ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid, $1, 'Chapter '||i, i
    from generate_series(1,100) i`,[course]);
  await db.query(`insert into users(user_id, user_name)
    select ('00000000-0000-4000-8000-' || lpad((10000+i)::text,12,'0'))::uuid, 'S-'||i
    from generate_series(1,$1::int) i`,[n]);
  await db.query('insert into course_authorizations(course_id,user_id) select $1,user_id from users',[course]);
  // Bound foreign-key checks and memory during setup. All 50 rows per user
  // really exist here, including those beyond a client's 1000-row REST cap.
  for (let start=0;start<n;start+=500) {
    await db.query(`insert into course_learning_progress
      (user_id,course_id,video_id,max_progress_percent,completed,last_viewed_at)
      select u.user_id, $1, v.id, 100, true, '2026-01-01T00:00:00Z'
      from (select user_id from users order by user_id limit 500 offset $2) u
      cross join course_chapters v where v.chapter_number <= 50`,[course,start]);
  }
  await db.exec('analyze course_learning_progress; analyze course_authorizations; analyze users; analyze course_chapters');
}
