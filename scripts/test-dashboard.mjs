import {PGlite} from '@electric-sql/pglite';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {installProgress} from './support/progress.mjs';
import {installDashboard} from './support/dashboard.mjs';

const owner=randomUUID(), other=randomUUID();
async function setup(t) {
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls');
  await installProgress(db,'.');
  await installDashboard(db,'.');
  const call=async (sql,args=[]) => (await db.query('select '+sql+' as result',args)).rows[0].result;
  return {db,call};
}

test('case list sorts pins first, then drafts, returns only the requested summaries and owner detail',async t=>{
  const {db,call}=await setup(t);
  await db.query(`insert into cases(target_user_id,title,status,created_at,is_pinned,pinned_at,content,content_html,tags)
    values ($1,'old pin','published','2020-01-01',true,'2024-01-01',repeat('文',5000),'full','["a","b","c"]'),
      ($1,'fallback','draft','2023-04-01',true,null,'','',null),
      ($1,'new','published','2025-12-01',false,null,'','',null),
      ($1,'review','draft','2022-01-01',null,null,'','',null),
      ($2,'foreign','published','2026-01-01',true,null,'','',null)`,[owner,other]);
  const page=n=>call('dashboard_cases($1,$2,2)',[owner,n]);
  await db.exec('set role anon');
  await assert.rejects(page(1),{code:'42501'});
  await db.exec('set role service_role');
  const first=await page(1);
  assert.deepEqual(first.data.map(r=>r.title),['old pin','fallback']);
  assert.deepEqual(first.pagination,{page:1,pageSize:2,total:4,totalPages:2});
  assert.deepEqual(first.data[0].tags,['a','b']);
  assert(!('content_html' in first.data[0]));
  assert.equal(first.data[0].content.length,160);
  assert.deepEqual((await page(20)).data.map(r=>r.title),['review','new']);
  await db.query('delete from cases where target_user_id=$1',[owner]);
  assert.deepEqual((await page(2)).data,[]);
});

test('activities move by absolute rank across pages, while other owners, stale snapshots and invalid ranks are protected',async t=>{
  const {db,call}=await setup(t);
  await db.query(`insert into activities(user_id,title,sort_number,status)
    select $1,'A-'||i,i,case when i=1001 then 'published' else 'draft' end from generate_series(1,1001) i`,[owner]);
  const append=(actor,title)=>call('append_activity($1,$2)',[actor,JSON.stringify({title,user_id:other,sort_number:1,status:'draft'})]);
  const list=(page=1,published=false)=>call('dashboard_activities($1,$2,20,$3)',[owner,page,published]);
  const move=(id,rank,v)=>call('move_activity($1,$2,$3,$4,20)',[owner,id,rank,v]);
  await db.exec('set role service_role');
  const outside=await append(other,'foreign');
  const page=await list();
  const first=page.data[0].id;
  assert.equal(page.data.length,20);
  assert.equal(page.pagination.total,1001);
  assert.deepEqual((await list(1,true)).data.map(a=>a.title),['A-1001']);
  await assert.rejects(move(outside.id,2,page.version),{code:'P0409'});
  await assert.rejects(move(first,1002,page.version),{code:'22023'});
  const result=await move(first,1001,page.version);
  assert.equal(result.pagination.page,51);
  assert.equal(result.data[0].id,first);
  assert.equal((await list()).data[0].title,'A-2');
  await assert.rejects(move(first,1,page.version),{code:'P0409'});
  const item=await append(owner,'new');
  assert.equal(item.sort_number,1002);
  assert.equal(item.user_id,owner);
  await assert.rejects(move(first,2,result.version),{code:'P0409'});
  await db.query('insert into community(activite_id) values($1),($2)',[outside.id,item.id]);
  assert.equal(await call('remove_activity($1,$2)',[owner,outside.id]),false);
  assert.equal(await call('remove_activity($1,$2)',[owner,item.id]),true);
  assert.equal((await db.query('select activite_id from community')).rows[0].activite_id,outside.id);
});

test('course grants page deduplicates before search, checks dates, locks targets and never revives an older grant',async t=>{
  const {db,call}=await setup(t);
  const [course,second,foreign,student,wrong]=Array.from({length:5},()=>randomUUID());
  await db.query("insert into courses(course_id,user_id,app_id) values($1,$4,'demo'),($2,$4,null),($3,$5,'demo')",
    [course,second,foreign,owner,other]);
  await db.query("insert into users(user_id,user_name,phone,app_id) values($1,'王小明%','13700001234','demo'),($2,'王二','13700001234','other')",[student,wrong]);
  await db.query(`insert into users(user_id,user_name,app_id)
    select gen_random_uuid(),'学生'||i,'demo' from generate_series(1,24) i`);
  await db.query(`insert into course_authorizations(course_id,user_id,created_at) select $1,user_id,'2025-01-01' from users`,[course]);
  await db.query(`insert into course_authorizations(course_id,user_id,created_at,status) values($1,$2,'2025-02-01','revoked')`,[course,student]);
  await db.exec('set role service_role');
  const page=(q='',p=1)=>call("dashboard_grants($1,'demo',$2,$3,20,$4)",[owner,course,p,q]);
  const snapshot=async()=> (await call("grant_snapshot($1,'demo',$2,$3)",[owner,course,student])).versions;
  const write=(courses,expected,action='active',user=student,start=null,end=null)=>
    call("change_grants($1,'demo',$2,$3,$4,$5,$6,$7,$8)",[owner,course,user,courses,action,start,end,expected ? JSON.stringify(expected) : null]);
  assert.equal((await page()).pagination.total,25);
  assert.equal((await page('',2)).data.length,5);
  for (const term of ['王','小明','01234','%']) {
    const {data}=await page(term);
    assert.equal(data.length,1);
    assert.equal(data[0].hasPermission,false);
    assert.equal(data[0].authorizationInfo.status,'revoked');
  }
  assert.equal((await page('学生')).pagination.total,24);
  const versions=await snapshot();
  assert.deepEqual(versions,{[course]:(await page('王')).data[0].version});
  await assert.rejects(write([course,foreign],versions),{code:'P0403'});
  await assert.rejects(write([course],versions,'active',wrong),{code:'P0403'});
  await assert.rejects(write([course],versions,'active',student,'2026-04-02','2026-04-01'),{code:'22023'});
  await assert.rejects(write([course,second],null),{code:'22023'});
  await assert.rejects(write([course],null,'add'),{code:'P0409'});
  assert.deepEqual(await snapshot(),versions);
  await write([course,second],versions,'active',student,'2099-01-01');
  assert.equal((await page('王')).data[0].authorizationInfo.status,'scheduled');
  const fresh=await snapshot();
  assert.ok(fresh[second]);
  await assert.rejects(write([course,second],{...fresh,[second]:null}),{code:'P0409'});
  assert.deepEqual(await snapshot(),fresh);
  await write([course],fresh);
  assert.equal((await page('王')).data[0].hasPermission,true);
  await write([course],await snapshot(),'revoked');
  assert.equal(await call('(select count(*)::int from active_learning_students($1,$2))',[course,student]),0);
  assert.equal(await call("(select count(*)::int from course_authorizations where course_id=$1 and user_id=$2 and status='active')",[course,student]),1);
  await write([course],await snapshot(),'delete');
  assert.equal((await page('王')).data.length,0);
  await write([course],null,'add');
  assert.equal((await page('王')).data[0].hasPermission,false);
});

test('home summaries omit payloads, preview and apply respect ownership, save and retention roll back together',async t=>{
  const {db,call}=await setup(t);
  const read=(id=null,actor=owner)=>call('read_home_version($1,$2)',[actor,id]);
  const list=async()=> (await call('dashboard_home_versions($1)',[owner])).data;
  const write=(action,target,expected,label='',actor=owner)=>call(
    'write_home_version($1,$2,$3,$4,$5,true,$6)',[actor,action,target,
    label ? JSON.stringify({hero:{titles:[label]},photoWall:{slides:[{title:label}]}}) : null,label,expected]);
  assert.equal((await read()).data,null);
  await db.exec('set role service_role');
  const one=(await write('save',null,null,'one')).versionId;
  const two=(await write('save',null,one,'two')).versionId;
  const three=(await write('save',null,two,'three')).versionId;
  assert.equal((await read(one)).data.hero.titles[0],'one');
  assert.equal((await read()).data.versionId,three);
  const before=await list();
  assert.deepEqual(before.map(r=>r.note),['three','two','one']);
  assert.deepEqual(Object.keys(before[0]).sort(),['created_at','id','note']);
  await assert.rejects(read(one,other),{code:'P0404'});
  await assert.rejects(write('apply',one,null,'',other),{code:'P0404'});
  await assert.rejects(write('delete',three,three),{code:'P0409'});
  await assert.rejects(write('save',null,two,'lost'),{code:'P0409'});
  assert.equal((await write('apply',one,three)).data.photoWall.slides[0].title,'one');
  assert.equal((await read()).data.versionId,one);
  await db.exec(`reset role;
    create function fail_prune() returns trigger language plpgsql as $$
    begin raise exception 'failed pruning'; end; $$;
    create trigger fail_save before delete on home_config_versions for each row execute function fail_prune()`);
  await assert.rejects(write('save',null,one,'broken'),/failed pruning/);
  assert.deepEqual(await list(),before);
  assert.equal((await read()).data.versionId,one);
  await db.exec('drop trigger fail_save on home_config_versions');
  const four=(await write('save',null,one,'four')).versionId;
  assert.deepEqual((await list()).map(r=>r.id),[four,three,two]);
  await write('delete',two,four);
  await assert.rejects(read(two),{code:'P0404'});
  await db.query(`update home_config_versions set hero=null, photo_wall=null, data='{"hero":{"titles":["legacy"]}}' where id=$1`,[three]);
  assert.equal((await read(three)).data.hero.titles[0],'legacy');
  await db.query('update home_config_versions set user_id=$1 where id=$2',[other,three]);
  await assert.rejects(read(three),{code:'P0404'});
  await assert.rejects(read(three,other),{code:'P0404'});
});
