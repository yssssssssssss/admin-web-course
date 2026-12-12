// Integration and restore rehearsal. Accept only binary paths. Never read a
// project URI, .env file or token. Use generated roles and synthetic data.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {copyFileSync,readFileSync,renameSync} from 'node:fs';
import {createServer} from 'node:net';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';
import {owner,course} from './fixture.mjs';
import {localPostgres} from './postgres.mjs';
import {installProgress,seedProgress} from '../support/progress.mjs';
import {category,feedId,installFeedTables,seedFeeds} from '../support/feeds.mjs';
import {dashboardTables} from '../support/dashboard.mjs';
import {wechatFixture,listOf} from '../support/wechat-fixture.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
assert.equal(process.argv.length,4,'Usage: node scripts/perf/isolation.mjs PG_BIN POSTGREST_BINARY');
const [bin,rest]=process.argv.slice(2).map(p=>resolve(p));
const migrations=['004_activity_order','005_learning_progress','006_feed_order','007_feed_pages',
  '008_dashboard_lists','009_course_grants','010_home_versions','011_dashboard_indexes'];
const result={migrations};
const round=n=>Math.round(n*100)/100;

async function withRest(db,callback) {
  const listener=createServer().listen(0,'127.0.0.1');
  await once(listener,'listening');
  const {port}=listener.address();
  await new Promise(resolve=>listener.close(resolve));
  const base='http://127.0.0.1:'+port;
  const secret=randomBytes(32).toString('hex');
  const env={PATH:process.env.PATH,HOME:db.socket,DYLD_LIBRARY_PATH:resolve(bin,'../lib'),
    PGRST_DB_URI:'postgres://authenticator@/postgres?host='+encodeURIComponent(db.socket),
    PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_DB_POOL:'8',
    PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:String(port),PGRST_LOG_LEVEL:'error',
    PGRST_DB_MAX_ROWS:'1000',PGRST_JWT_SECRET:secret};
  result.postgrest=execFileSync(rest,['--version'],{env,encoding:'utf8'}).trim();
  const server=spawn(rest,[],{env,stdio:['ignore','ignore','inherit']});
  const exited=once(server,'exit');
  try {
    for(let i=0;;i++){
      assert(i<100 && server.exitCode===null,'PostgREST failed to start');
      if(await fetch(base+'/',{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false)) break;
      await delay(100);
    }
    const client=role=>{
      const token=jwt.sign({role},secret,{expiresIn:'10m'});
      return createClient(base,token,{
        auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
        global:{fetch:(input,options)=>{
          // Self-hosted PostgREST has no Supabase /rest/v1 gateway prefix.
          const url=new URL(input);
          assert.equal(url.origin,base);
          assert(url.pathname.startsWith('/rest/v1/'));
          url.pathname=url.pathname.slice('/rest/v1'.length);
          return fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
        }},
      });
    };
    await callback(client);
  } finally {
    if(server.exitCode===null) server.kill('SIGTERM');
    await exited;
  }
}

const report={p_course_id:course,p_actor:owner,p_app_id:'demo',p_allow_all:false,
  p_page:1,p_size:20,p_query:'',p_student_id:null};
const manual={p_view:'manual',p_category:category,p_offset:0,p_version:null};
const claim={p_category:category,p_id:feedId(1)};
const move={p_actor:owner,p_category:category,p_move:feedId(1),p_target:feedId(500),
  p_after:true,p_expected:null,p_updates:null,p_repair:false};
async function ok(query) {
  const {error,data}=await query;
  assert.ifError(error);
  return data;
}

async function timeReports(service,concurrency,count) {
  const times=[];
  const started=performance.now();
  for(let i=0;i<count;i+=concurrency){
    await Promise.all(Array.from({length:concurrency},async()=>{
      const start=performance.now();
      const data=await ok(service.rpc('course_learning_report',report));
      times.push(round(performance.now()-start));
      assert.deepEqual(data.stats,{totalStudents:10000,totalVideos:100,completedVideos:500000,
        startedStudents:10000,averagePercent:50});
      assert.equal(data.students.length,20);
      assert.equal(data.pagination.total,10000);
    }));
  }
  const duration=performance.now()-started;
  const sorted=times.toSorted((a,b)=>a-b);
  return {concurrency,times,errors:0,...(count>=20 ? {p95:sorted[Math.ceil(.95*count)-1],rps:round(1000*count/duration)}:{})};
}

async function exercise(db,client){
  const service=client('service_role');
  result.firstAfterRestart=await timeReports(service,1,1);
  result.repeated=[];
  for(const concurrency of [1,4,8]){
    result.repeated.push(await timeReports(service,concurrency,concurrency===1?20:40));
  }
  const {count,data,error}=await service.from('feeds').select('id',{count:'exact'}).range(0,1104);
  assert.ifError(error);
  assert.equal(count,1105);
  assert.equal(data.length,1000);
  result.limit={count,received:data.length};
  const page=await ok(service.rpc('read_feed_page',manual));
  assert.equal(page.data.length,30);
  assert.equal(page.total,1105);
  const change={...move,p_expected:page.version};
  result.denials={};
  for(const role of ['anon','authenticated']){
    const denied=client(role);
    for(const [name,args] of Object.entries({course_learning_report:report,read_feed_page:manual,
      save_feed_order:change,claim_feed_analysis:claim})){
      const {error,status}=await denied.rpc(name,args);
      assert(error && ['42501','PGRST202'].includes(error.code),role+' '+name);
      result.denials[role+' '+name]=[status,error.code];
    }
  }
  assert.equal((await ok(service.rpc('save_feed_order',change))).updated,500);
  const conflict=await service.rpc('save_feed_order',change);
  assert.equal(conflict.error?.code,'P0409');
  const ids=[];
  let version=null;
  do {
    const slice=await ok(service.rpc('read_feed_page',{...manual,p_version:version,p_offset:ids.length}));
    assert(slice.data.length);
    version=slice.version;
    ids.push(...slice.data.map(row=>row.id));
  } while(ids.length<1105);
  assert.deepEqual(ids,Array.from({length:1105},(_,i)=>feedId(i<499?i+2:i===499?1:i+1)));
  result.manualRows=ids.length;
  await db.query('update feeds set prompt_top=null where id=$1',[claim.p_id]);
  const targets=await ok(service.rpc('read_feed_page',{...manual,p_view:'targets'}));
  assert.deepEqual(targets.data,[claim.p_id]);
  const attempts=await Promise.all([1,2].map(()=>ok(service.rpc('claim_feed_analysis',claim))));
  assert.deepEqual(attempts.sort(),[false,true]);
  // Simulated reconciliation: no provider submission ever took place.
  assert.equal(await ok(service.rpc('claim_feed_analysis',claim)),false);
  await ok(service.from('feed_analysis_claims').delete().eq('feed_id',claim.p_id));
  assert.equal(await ok(service.rpc('claim_feed_analysis',claim)),true);
  result.claims={simultaneous:attempts,recovered:true};
  const student='00000000-0000-4000-8000-000000010001';
  const detail={...report,p_student_id:student};
  assert.equal((await ok(service.rpc('course_learning_report',detail))).videos.length,100);
  await db.query("insert into course_authorizations(course_id,user_id,status) values($1,$2,'revoked')",[course,student]);
  const revoked=await service.rpc('course_learning_report',detail);
  assert.equal(revoked.error?.code,'P0401');
  const updated=await ok(service.rpc('course_learning_report',report));
  assert.equal(updated.stats.totalStudents,9999);
  assert.equal(updated.stats.completedVideos,499950);
  result.revokedStudent={detail:revoked.error.code,students:updated.stats.totalStudents};
}

async function rehearseDatabase() {
  const db=await localPostgres(bin);
  const migrate=async()=>{
    for(const name of migrations) await db.exec(readFileSync(join(root,'migration/sql',name+'.sql'),'utf8'));
  };
  const indices=async()=> (await db.query("select indexname from pg_indexes where schemaname='public' order by 1")).rows.map(x=>x.indexname);
  const state=async()=> (await db.query(`select
    (select count(*)::int from course_learning_progress) as progress,
    (select count(*)::int from course_authorizations) as grants,
    (select count(*)::int from feeds) as feeds,
    (select sort_number from feeds where id=$1) as rank,
    to_regclass('public.feed_analysis_claims') is null as no_claims,
    (select count(*)::int from pg_proc where pronamespace='public'::regnamespace) as routines`,[feedId(1)])).rows[0];
  try {
    result.postgres=db.version;
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create role authenticator login noinherit; grant anon,authenticated,service_role to authenticator;`);
    await installProgress(db,root,false);
    await installFeedTables(db,root);
    await dashboardTables(db);
    await seedProgress(db,course,owner,10000);
    await seedFeeds(db,1105);
    result.before=await state();
    result.indices=await indices();
    result.sharedBuffers=(await db.query('show shared_buffers')).rows[0].shared_buffers;
    await db.snapshot();
    await migrate();
    const after=await indices();
    result.newIndices=after.filter(name=>!result.indices.includes(name));
    await db.restart();
    await withRest(db,client=>exercise(db,client));
    result.changed=await state();
    assert.equal(result.changed.rank,500);
    await db.restore();
    result.restored=await state();
    assert.deepEqual(result.restored,result.before);
    assert.deepEqual(await indices(),result.indices);
    await migrate();
    assert.deepEqual(await indices(),after);
    await withRest(db,async client=>{
      const service=client('service_role');
      assert.equal((await ok(service.rpc('read_feed_page',manual))).data[0].id,feedId(1));
      await timeReports(service,1,1);
    });
    result.reapplied=true;
  } finally {await db.close();}
}

async function rehearseWechat() {
  const fixture=await wechatFixture(listOf(501));
  try {
    await fixture.reset([{authorizerAppId:'prior',nickName:'saved'}]);
    const before=await fixture.read();
    const backup=join(fixture.dir,'backup.json');
    copyFileSync(fixture.file,backup);
    await fixture.api.syncAuthorizerList();
    const count=(await fixture.read()).authorizers.length;
    assert(count>=501);
    renameSync(backup,fixture.file);
    assert.deepEqual(await fixture.read(),before);
    result.wechat={afterSync:count,originalRestored:true};
  } finally {await fixture.close();}
}

await rehearseDatabase();
await rehearseWechat();
console.log(JSON.stringify(result,null,2));
