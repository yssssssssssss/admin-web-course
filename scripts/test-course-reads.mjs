import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {load} from './support/load.mjs';

const require = createRequire(import.meta.url);
const {createClient} = require('@supabase/supabase-js');
const id='00000000-0000-4000-8000-000000000001';
const old='00000000-0000-4000-8000-000000000002';

// Use the actual Supabase client against a controlled HTTP transport.
function chapters({user='owner', app='demo', rejectTable}={}) {
  const events=[];
  const db=createClient('http://127.0.0.1:1','fixture',{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async input=>{
      const url=new URL(input);
      const table=url.pathname.split('/').at(-1);
      const key=url.searchParams.has('course_id')?'course_id':'id';
      const filter=url.searchParams.get(key);
      events.push([table,filter]);
      if(table==='courses'){
        const match=(key==='course_id' && filter==='eq.'+id) || (key==='id' && filter==='eq.'+old);
        return Response.json(match?[{id:old,course_id:id,user_id:user,app_id:app}]:[]);
      }
      if(table===rejectTable) return Response.json({message:'fixture error'},{status:400});
      if(table==='chapters_category'){
        await new Promise(resolve=>setImmediate(resolve));
        events.push(['category done']);
        return Response.json([{id:'group',chapters_sort:2,chapters_category:'Fixture group'}]);
      }
      assert.equal(table,'course_chapters');
      return Response.json([{id:'B',category_id:'group',chapter_number:2},{id:'A',category_id:'group',chapter_number:1}]);
    }},
  });
  const supabase={getSupabaseServiceClient:()=>db};
  const access=load('lib/course-access.ts',{
    './server-session':{getSessionUser:async()=>({userId:'owner',wechatAppId:'demo'})},
    './supabase':supabase,
  });
  const {GET}=load('app/api/courses/[courseId]/chapters/route.ts',{
    '@/lib/supabase':supabase,'@/lib/course-access':access,'@/lib/vod-access':{},'@/lib/vod-log':{},
  },{},{console:{error(){}}});
  const get=courseId=>GET(new Request('http://localhost/chapters'),{params:Promise.resolve({courseId})});
  return {get,events};
}

test('legacy course links resolve to the canonical course before the two independent reads start',async()=>{
  const {get,events}=chapters();
  const response=await get(old);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.chapters.map(row=>row.id),['A','B']);
  assert.equal(data.chapters[0].chapters_category,'Fixture group');
  assert.deepEqual(events.slice(0,2),[['courses','eq.'+old],['courses','eq.'+old]]);
  assert.deepEqual(events.slice(2,4).sort(),[['chapters_category','eq.'+id],['course_chapters','eq.'+id]]);
  assert.match(response.headers.get('cache-control')??'',/no-store/);
});

test('no chapter or category queries run if the owner or mini-app differs',async()=>{
  for(const mismatch of [{user:'someone-else'},{app:'other'}]) {
    const {get,events}=chapters(mismatch);
    assert.equal((await get(id)).status,404);
    assert.deepEqual(events,[['courses','eq.'+id]]);
  }
});

test('an unsuccessful parallel read does not return a partial catalog',async()=>{
  for(const rejectTable of ['course_chapters','chapters_category']){
    const {get}=chapters({rejectTable});
    const response=await get(id);
    assert.equal(response.status,500);
    assert.equal((await response.json()).chapters,undefined);
  }
});

function listCourses(read) {
  const db=createClient('http://127.0.0.1:1','fixture',{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async input=>read(new URL(input).searchParams)},
  });
  const {GET}=load('app/api/courses/route.ts',{
    '@/lib/server-session':{getSessionUser:async()=>({userId:'owner',wechatAppId:'demo'})},
    '@/lib/supabase':{getSupabaseServiceClient:()=>db},
  },{},{console:{error(){}}});
  return GET(new Request('http://localhost/api/courses'));
}

test('a fallback owner cannot expose a different canonical owner or mini-app',async()=>{
  const queries=[];
  const result=await listCourses(params=>{
    queries.push(params.get('user_id')||params.get('owner_id'));
    if(params.has('user_id')) return Response.json([]);
    return Response.json([
      {user_id:'other',owner_id:'owner',course_id:'conflict'},
      {owner_id:'owner',course_id:'hidden',app_id:'other'},
      {user_id:null,owner_id:'owner',course_id:id,id:old,app_id:'demo'},
    ]);
  });
  assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control')??'',/private, no-store/);
  assert.deepEqual((await result.json()).map(c=>[c.course_id,c.owner_id]),[[id,'owner']]);
  assert.deepEqual(queries,['eq.owner','eq.owner']);
});

test('missing owner columns fail closed without an unscoped course scan',async()=>{
  let calls=0;
  const response=await listCourses(params=>{
    calls++;
    assert(params.has('user_id')||params.has('owner_id'));
    return Response.json({code:'42703',message:'column does not exist'},{status:400});
  });
  assert.equal(calls,2);
  assert.equal(response.status,500);
});
