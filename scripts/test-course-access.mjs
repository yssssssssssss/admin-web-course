import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, stubs, env = {}) {
  const source = readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions: {
    esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }});
  const module = {exports: {}};
  vm.runInNewContext(outputText, {module, exports:module.exports, URL, Buffer, console,
    process:{env}, require: id => stubs[id] ?? require(id)});
  return module.exports;
}

test('server session accepts only a current signed JWT', async () => {
  const jwt = load('lib/jwt.ts', {}, {JWT_SECRET: 'isolated-test-only'});
  const jar = new Map([['admin_session', {value:'old-session'}]]);
  const {getSessionUser} = load('lib/server-session.ts', {
    './jwt':jwt, 'next/headers':{cookies:async () => jar},
  });
  assert.equal(await getSessionUser(), null);
  const account = {userId: randomUUID(), username:'fixture'};
  jar.set('admin_jwt',{value:jwt.generateJwt(account)});
  assert.equal((await getSessionUser()).userId,account.userId);
  jar.set('admin_jwt',{value:require('jsonwebtoken').sign(account,'isolated-test-only',{expiresIn:-1})});
  assert.equal(await getSessionUser(),null);
});

test('owner and mini-app checks apply to directly addressed chapters', async () => {
  const course = {course_id:randomUUID(),user_id:randomUUID(),app_id:'app1'};
  const chapter = {id:randomUUID(),course_id:course.course_id};
  let session;
  const {courseAccess} = load('lib/course-access.ts',{
    './server-session':{getSessionUser: async () => session},
    './supabase':{getSupabaseServiceClient:() => ({
      from: table => ({select: () => ({eq: (field, value) => ({maybeSingle: async () => {
        const row = table === 'course_chapters' ? chapter : course;
        return {data:row[field] === value ? row : null};
      }})})}),
    })},
  });
  assert.equal((await courseAccess(chapter.id,true)).error.status,401);
  session = {userId:randomUUID(),wechatAppId:'app1'};
  assert.equal((await courseAccess(chapter.id,true)).error.status,404);
  session.userId=course.user_id;
  session.wechatAppId='app2';
  assert.equal((await courseAccess(chapter.id,true)).error.status,404);
  session.wechatAppId='app1';
  assert.equal((await courseAccess(chapter.id,true)).courseId,course.course_id);
});

test('callback discards expired events and late notifications from previous tasks', async () => {
  const key='fixture-key';
  const row={vod_file_id:'123',transcoding_task_id:'retry-2',transcoding_status:'PROCESSING'};
  let dbCalls=0;
  const db={from(){dbCalls++;return {update: patch => {
    let ok=true;
    const query={eq(field,value){ok &&= row[field]===value;return query;},
      or(filters){if(ok && filters.split(',').includes('transcoding_task_id.eq.'+row.transcoding_task_id))Object.assign(row,patch);return {};}};
    return query;
  }};}};
  const {POST}=load('app/api/tencent/callback/route.ts',{
    '@/lib/course-access':{isUuid:()=>false},
    '@/lib/vod-log':{logVodEvent:()=>{}},
    '@/lib/supabase':{getSupabaseServiceClient:()=>db},
    '@/lib/tencent-transcode-task':{readTranscodeTask:({Status})=>Status==='FINISH'?
      {status:'FINISH',videoUrl:'fixture.mp4'}:{status:'PROCESSING'}},
  },{TENCENT_VOD_CALLBACK_SIGN_KEY:key});
  const call=(task,status,offset=60)=>{
    const T=Math.floor(Date.now()/1000)+offset;
    return POST(new Request('http://localhost/callback',{method:'POST',body:JSON.stringify({
      T,Sign:createHash('md5').update(key+T).digest('hex'),
      ProcedureStateChangeEvent:{TaskId:task,FileId:'123',Status:status},
    })}));
  };
  assert.equal((await call('retry-2','FINISH',-10)).status,403);
  assert.equal(dbCalls,0);
  await call('retry-1','FINISH');
  assert.equal(row.transcoding_status,'PROCESSING');
  await call('retry-2','FINISH');
  await call('retry-2','PROCESSING');
  await call('retry-2','FINISH');
  assert.equal(row.transcoding_status,'FINISH');
  assert.equal(row.video_url,'fixture.mp4');
});

test('salted password migration preserves credentials and uses a fresh salt',async()=>{
  const password=load('lib/password.ts',{});
  const first=await password.hashPassword('测试密码');
  assert.ok(password.isHashedPassword(first));
  assert.notEqual(first,await password.hashPassword('测试密码'));
  assert.ok(await password.matchesPassword('测试密码',first));
  assert.equal(await password.matchesPassword('wrong',first),false);
  assert.equal(await password.matchesPassword(first,first),false);
});
