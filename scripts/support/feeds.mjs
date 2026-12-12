import {readFileSync,existsSync} from 'node:fs';

export const category = '00000000-0000-4000-8000-000000000003';
export const feedId = i => '00000000-0000-4000-8000-'+String(i+100).padStart(12,'0');

export async function installFeedTables(db, dir) {
  await db.exec(`
    create table feeds_category(id uuid primary key, feed_name text, sort_number smallint, scene_status boolean default true);
    create table feeds(id uuid primary key default gen_random_uuid(), category_id uuid references feeds_category,
      sort_number smallint, img_url text, feed_title text, feed_itme text, img_source text, character_style text,
      status boolean default true);
    grant select,insert,update,delete on feeds,feeds_category to service_role;
  `);
  await db.exec(readFileSync(dir+'/docs/feeds-ai-fields.sql','utf8'));
}

export async function installFeeds(db, dir) {
  await installFeedTables(db, dir);
  for (const name of ['006_feed_order','007_feed_pages']) {
    const path = dir+'/migration/sql/'+name+'.sql';
    if (existsSync(path)) await db.exec(readFileSync(path,'utf8'));
  }
}
export async function seedFeeds(db,n) {
  await db.exec('truncate feeds_category, feeds cascade');
  await db.query("insert into feeds_category(id,feed_name,sort_number) values ($1,'Fixture',1)",[category]);
  await db.query(`insert into feeds(id,category_id,sort_number,feed_title,prompt_top)
    select ('00000000-0000-4000-8000-' || lpad((100+i)::text,12,'0'))::uuid,
      $1,i,'F-'||i,repeat('x',128) from generate_series(1,$2::int) i`,[category,n]);
}
