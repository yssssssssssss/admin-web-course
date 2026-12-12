import {existsSync, readFileSync} from 'node:fs';

// Extend only the isolated application schema used by tests and the benchmark.
export async function dashboardTables(db) {
  await db.exec(`
    create table cases(id uuid primary key default gen_random_uuid(), target_user_id uuid not null,
      user_id uuid, title text, content text, content_html text, tags jsonb, images jsonb,
      related_products jsonb, user_name text, user_avatar text, status text, is_pinned boolean,
      pinned_at timestamptz, updated_at timestamptz,created_at timestamptz default now());
    create table if not exists activities(id uuid primary key,user_id uuid,sort_number int,title text,created_at timestamptz default now());
    alter table activities alter column id set default gen_random_uuid(),
      add column status text default 'draft',add column cover_url text,add column start_at date,
      add column end_at date,add column location text,add column jump_url text;
    create table community(activite_id uuid references activities(id),html text);
    alter table users add column phone text,add column app_id text,add column create_time timestamptz default now();
    alter table course_authorizations add column updated_at timestamptz default now();
    create table home_configs(id uuid primary key default gen_random_uuid(),user_id uuid not null,name text,current_version uuid);
    create table home_config_versions(id uuid primary key default gen_random_uuid(),config_id uuid references home_configs,
      user_id uuid not null, created_at timestamptz not null default now(),remark text,hero jsonb,brands jsonb,
      students jsonb,curators jsonb,photo_wall jsonb,break_cycle jsonb,designed_for jsonb,published boolean,
      data jsonb,config jsonb);
    alter table home_configs add foreign key(current_version) references home_config_versions;
    grant select,insert,update,delete on cases,activities,community,course_authorizations,home_configs,home_config_versions to service_role;
    grant select,update on users,courses to service_role;
  `);
}

export async function installDashboard(db,dir) {
  await dashboardTables(db);
  for (const name of ['008_dashboard_lists','009_course_grants','010_home_versions','011_dashboard_indexes']) {
    const path=dir+'/migration/sql/'+name+'.sql';
    if (existsSync(path)) await db.exec(readFileSync(path,'utf8'));
  }
}
