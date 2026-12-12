import assert from 'node:assert/strict';
import test from 'node:test';
import {createClient} from '@supabase/supabase-js';
import {PGlite} from '@electric-sql/pglite';
import {fixture, course, owner} from './perf/fixture.mjs';
import {load} from './support/load.mjs';

const first = '00000000-0000-4000-8000-000000010001';
const other = '00000000-0000-4000-8000-000000099999';
const admin = '00000000-0000-4000-8000-000000099998';

async function progress(t, n) {
  const sql = new PGlite();
  const db = await fixture(process.cwd(),sql);
  t.after(() => db.close());
  await db.configure.progress(n);
  const client = createClient(db.url, 'fixture');
  let session = {userId:owner, wechatAppId:'demo'};
  const modules = {
    '@/lib/supabase':{getSupabaseServiceClient:()=>client},
    '@/lib/server-session':{getSessionUser:async()=>session},
  };
  modules['@/lib/course-access'] = load('lib/course-access.ts', {
    './supabase':modules['@/lib/supabase'],'./server-session':modules['@/lib/server-session'],
  });
  modules['@/lib/learning-progress-admin'] = load('lib/learning-progress-admin.ts',modules,
    {LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS:admin},{URLSearchParams});
  const overview = load('app/api/courses/[courseId]/learning-progress/route.ts', modules);
  const detail = load('app/api/courses/[courseId]/users/[userId]/learning-progress/route.ts', modules);
  const get = (q='', userId, courseId=course) => (userId === undefined ? overview : detail).GET(
    new Request('http://localhost/?'+q),{params:{courseId,userId}});
  const read = async (...args) => {
    const response = await get(...args);
    assert.equal(response.status,200);
    return response.json();
  };
  const picker = load('app/api/learning-progress/courses/route.ts',modules);
  const list = async () => (await picker.GET(new Request('http://localhost/'))).json();
  return {get,read,sql,list,as:user=>{session=user;}};
}

test('the progress API counts the whole course even with REST capped at 1000 rows', async t => {
  const {read} = await progress(t,100);
  const {stats,students,pagination} = await read('page=1');
  assert.deepEqual(stats,{totalVideos:100,totalStudents:100,startedStudents:100,
    completedVideos:5000,averagePercent:50});
  assert.equal(students.length,20);
  assert.deepEqual(pagination,{page:1,pageSize:20,total:100,totalPages:5});
});

test('overview and details both enforce teacher, app and configured administrator scope', async t => {
  const {get,read,sql,as} = await progress(t,2);
  await sql.query("update courses set owner_id=$1, app_id='demo'",[other]);
  for (const id of [undefined,first]) {
    as(null);
    assert.equal((await get('',id)).status,401);
    as({userId:other,wechatAppId:'demo'});
    assert.equal((await get('p_allow_all=true',id)).status,403);
    as({userId:owner,wechatAppId:'unrelated'});
    assert.equal((await get('',id)).status,403);
    as({userId:admin});
    await read('',id);
    assert.equal((await get('',id,other)).status,404);
    assert.equal((await get('',id,'invalid')).status,400);
  }
  await sql.exec('update courses set user_id=null');
  as({userId:other,wechatAppId:'demo'});
  assert.equal((await read()).stats.totalStudents,2);
  assert.equal((await read('',first)).student.userId,first);
  assert.equal((await get('',other)).status,403);
  assert.equal((await get('','invalid')).status,400);
});

test('search is literal, ignores case and preserves totals and deterministic page boundaries', async t => {
  const {read,sql} = await progress(t,101);
  await sql.query("update users set user_name='学生 A_%' where user_id=$1",[first]);
  const all = await read('pageSize=120');
  assert.equal(all.students.length,100);
  assert.equal(all.students[0].userId,first);
  const last = await read('page=2&pageSize=100');
  assert.deepEqual(last.students.map(s=>s.userName),['S-101']);
  const filtered = await read('q='+encodeURIComponent('  学生 a_%  '));
  assert.deepEqual(filtered.stats,all.stats);
  assert.deepEqual(filtered.students.map(s=>s.userId),[first]);
  assert.equal((await read('q=%25')).pagination.total,1);
  const none = await read('q=S-0');
  assert.equal(none.pagination.total,0);
  assert.deepEqual(none.stats,all.stats);
  assert.deepEqual(none.students,[]);
  const past = await read('page=60&q=S-1');
  assert.deepEqual(past.students,[]);
  assert.equal(past.pagination.total,12);
});

test('only current chapters count, with zero progress for unstarted students and a 95% threshold', async t => {
  const {read,sql} = await progress(t,2);
  await sql.exec("delete from course_chapters where chapter_number > 3; delete from course_learning_progress");
  for (const [number,pct] of [[1,94.99],[2,95],[2,25]]) {
    await sql.query('select upsert_course_learning_progress($1,$2,id,$3,5) from course_chapters where chapter_number=$4',
      [first,course,pct,number]);
  }
  const {stats,students} = await read();
  assert.deepEqual(stats,{totalVideos:3,totalStudents:2,startedStudents:1,completedVideos:1,averagePercent:31.67});
  assert.deepEqual(students.map(s=>[s.percent,s.started,s.completedVideos]),[[63.33,true,1],[0,false,0]]);
  const detail = await read('',first);
  assert.deepEqual(detail.videos.map(v=>[v.percent,v.completed]),[[94.99,false],[95,true],[0,false]]);
  await sql.query("insert into courses(course_id,user_id) values($1,$2)",[other,owner]);
  await sql.query('update course_chapters set course_id=$1 where chapter_number=2',[other]);
  assert.equal((await read()).stats.completedVideos,0);
  await sql.exec('delete from course_chapters');
  assert.deepEqual((await read()).stats,{totalVideos:0,totalStudents:2,startedStudents:0,completedVideos:0,averagePercent:0});
  assert.deepEqual((await read('',first)).videos,[]);
  await sql.query(`insert into course_chapters(id,course_id,chapter_number)
    select gen_random_uuid(),$1,i from generate_series(1,1001) i`,[course]);
  assert.equal((await read('',first)).videos.length,1001);
  assert.equal((await read()).stats.totalVideos,1001);
});

test('duplicate grants count once, UTC dates are inclusive and inactive students are excluded', async t => {
  const {read,sql,get} = await progress(t,4);
  await sql.exec(`set timezone to 'Pacific/Kiritimati';
    update course_authorizations set start_date=(now() at time zone 'UTC')::date,
      end_date=(now() at time zone 'UTC')::date;
    update course_authorizations set end_date='2000-01-01' where user_id=(select user_id from users where user_name='S-2');
    update course_authorizations set start_date='2099-01-01' where user_id=(select user_id from users where user_name='S-3');
    update course_authorizations set status='revoked' where user_id=(select user_id from users where user_name='S-4')`);
  await sql.query('insert into course_authorizations(course_id,user_id) values ($1,$2)',[course,first]);
  assert.deepEqual((await read()).stats,{totalVideos:100,totalStudents:1,startedStudents:1,
    completedVideos:50,averagePercent:50});
  await read('',first);
  await sql.query(`insert into course_authorizations(course_id,user_id,status,created_at)
    values ($1,$2,'revoked',now()+interval '1 hour')`,[course,first]);
  assert.equal((await get('',first)).status,403);
  assert.equal((await read()).stats.totalStudents,0);
  assert.deepEqual((await read('q=S-1')).students,[]);
  await sql.exec("update course_authorizations set status='expired'");
  assert.deepEqual((await read()).stats,{totalVideos:100,totalStudents:0,startedStudents:0,
    completedVideos:0,averagePercent:0});
});

test('no untrusted role can invoke the reporting RPC with a forged admin flag', async t => {
  const {sql,read} = await progress(t,1);
  for (const role of ['anon','authenticated']) {
    await sql.exec('set role '+role);
    await assert.rejects(sql.query("select course_learning_report($1,$2,null,true,1,20,'',null)",
      [course,owner]),{code:'42501'});
  }
  await sql.exec('set role service_role');
  assert.equal((await read()).stats.totalStudents,1);
});

test('the course picker shows only courses the same teacher can open', async t => {
  const {list,sql,as} = await progress(t,1);
  await sql.query("insert into courses(course_id,owner_id,app_id) values($1,$2,'unrelated')",[other,owner]);
  await sql.query('update courses set owner_id=$1 where course_id=$2',[other,course]);
  assert.deepEqual((await list()).courses.map(c=>c.course_id),[course]);
  as({userId:other,wechatAppId:'demo'});
  assert.deepEqual((await list()).courses,[]);
  as({userId:admin});
  assert.equal((await list()).courses.length,2);
});
