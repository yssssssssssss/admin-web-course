import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {dashboardTables} from './support/dashboard.mjs';
import {installFeedTables} from './support/feeds.mjs';
import {installProgressTables} from './support/progress.mjs';

test('migrations, course-scoped atomic sorting, password upgrades and upload limits', async () => {
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;
create table users(user_id uuid primary key,user_code text,user_name text,avatar_url text);
create table courses(course_id uuid primary key,user_id uuid not null);
create table chapters_category(id uuid primary key,course_id uuid,chapters_sort int);
create table course_chapters(id uuid primary key,course_id uuid,category_id uuid,chapter_number real,transcoding_task_id text);`);
// Start with the same prerequisite tables as the application and exercise
// the complete migration directory twice, including reporting and Feed RPCs.
await installProgressTables(db,'.');
await installFeedTables(db,'.');
await dashboardTables(db);
let [course,owner,other,cat,chap1,chap2]=Array.from({length:6},randomUUID.bind(null,{}));
await db.query('insert into courses values($1,$2)',[course,owner]);
await db.query('insert into chapters_category values($1,$2,1)',[cat,course]);
await db.query('insert into course_chapters values($1,$2,$3,1,\'123\'),($4,$2,$3,2,null)',[chap1,course,cat,chap2]);
for(let n=0;n<2;n++)for(const f of fs.readdirSync('migration/sql').sort())await db.exec(fs.readFileSync('migration/sql/'+f,'utf8'));
assert.equal((await db.query('select vod_file_id from course_chapters where id=$1',[chap1])).rows[0].vod_file_id,'123');
const order=(kind,rows,actor=owner,chapter=null)=>db.query('select save_chapter_order($1,$2,$3,$4,$5,$6)',[course,actor,kind,JSON.stringify(rows),chapter,cat]);
const num=async id=>(await db.query('select chapter_number from course_chapters where id=$1',[id])).rows[0]?.chapter_number;
await assert.rejects(order('chapters',[{id:chap1,n:4}],other));
await assert.rejects(order('chapters',[{id:chap1,n:4},{id:other,n:1}]));
assert.equal(await num(chap1),1);
await order('chapters',[{id:chap1,n:2},{id:chap2,n:1}]);
assert.equal(await num(chap1),2);
await order('delete',[],owner,chap2);
assert.equal(await num(chap1),1);
await db.exec('set role anon');
await assert.rejects(db.query('select * from vod_uploads'));
await assert.rejects(order('delete',[],owner,chap1));
await db.exec('reset role');
await db.query('insert into vod_uploads(id,course_id,user_id) select gen_random_uuid(),$1,$2 from generate_series(1,30)',[course,owner]);
await assert.rejects(db.query('insert into vod_uploads(id,course_id,user_id) values(gen_random_uuid(),$1,$2)',[course,owner]),{code:'P0429'});
await db.query('insert into users values($1,$2)',[owner,'fixture-password']);
const hash='scrypt-v1$'+'a'.repeat(32)+'$'+'b'.repeat(128);
assert.equal((await db.query('select upgrade_admin_password($1,$2,$3) as changed',[owner,'fixture-password',hash])).rows[0].changed,true);
assert.equal((await db.query('select upgrade_admin_password($1,$2,$3) as changed',[owner,'fixture-password',hash])).rows[0].changed,false);
await db.close();
});
