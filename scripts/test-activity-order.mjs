import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {load} from './support/load.mjs';

const actor=randomUUID(), other=randomUUID();
const a=randomUUID(), b=randomUUID(), c=randomUUID(), outside=randomUUID();
const before={[a]:1,[b]:2,[c]:null};

test('activity order RPC checks the full snapshot, limits writes and rejects stale editors', async t=>{
  const db = new PGlite();
  t.after(()=>db.close());
  await db.exec(`
    create role service_role; create role anon; create role authenticated;
    create table activities(id uuid primary key, user_id uuid, sort_number integer);
    grant select, update on activities to service_role;
  `);
  const migration=readFileSync('migration/sql/004_activity_order.sql','utf8');
  await db.exec(migration);
  await db.exec(migration);
  await db.query('insert into activities values ($1,$4,1),($2,$4,2),($3,$4,null),($5,$6,4)',
    [a,b,c,actor,outside,other]);
  const move=async (ids, snapshot=before, as=actor) =>
    (await db.query('select save_activity_order($1,$2,$3) n',[as,ids,JSON.stringify(snapshot)])).rows[0].n;
  const read=async()=>Object.fromEntries((await db.query('select * from activities')).rows.map(r=>[r.id,r.sort_number]));
  await db.exec('set role anon');
  await assert.rejects(move([a,b,c]),{code:'42501'});
  await db.exec('set role service_role');
  await assert.rejects(move([a,b,c],before,other),{code:'P0409'});
  await assert.rejects(move([a,b,outside]),{code:'P0409'});
  await assert.rejects(move([a,b,b]),{code:'22023'});
  await assert.rejects(move([b,a],{[b]:2,[a]:1}),{code:'P0409'});
  assert.deepEqual(await read(),{...before,[outside]:4});
  assert.equal(await move([a,c,b]),2);
  await assert.rejects(move([b,c,a]),{code:'P0409'});
  const after={[a]:1,[b]:3,[c]:2};
  assert.equal(await move([a,c,b],after),0);
  assert.deepEqual(await read(),{...after,[outside]:4});
  await db.exec('reset role; create function fail_order() returns trigger language plpgsql as $$ begin raise exception \'fail\'; end $$; create trigger cancel_change after update on activities for each row execute function fail_order()');
  await assert.rejects(move([b,c,a],after),/fail/);
  assert.deepEqual(await read(),{...after,[outside]:4});
});

test('activity route takes actor from session and does one RPC with explicit conflict handling',async()=>{
  let user=null;
  const rpcCalls=[];
  let result={data:3};
  const db={rpc:async(...args)=>{rpcCalls.push(args);return result;}};
  const service=load('lib/services/community.ts',{'@/lib/supabase':{getSupabaseServiceClient:()=>db}});
  const {POST}=load('app/api/activity/sort/route.ts',{
    '@/lib/dashboard-api':{},'@/lib/services/community':service,'@/lib/course-access':{isUuid:id=>typeof id==='string' && id.length===36},
    '@/lib/server-session':{getSessionUser:async()=>user},
  });
  const ids=[c,a,b];
  const save=(data)=>POST(new Request('http://localhost/api/activity/sort',{method:'POST',body:JSON.stringify(data)}));
  assert.equal((await save({ids,expected:before})).status,401);
  user={userId:actor};
  for(const body of [{ids}, {ids,expected:{}}, {ids:[a,b,a],expected:before}, {ids:['bad'],expected:{bad:1}}]){
    assert.equal((await save(body)).status,400);
  }
  assert.equal(rpcCalls.length,0);
  const payload={ids,expected:before,user_id:other};
  assert.equal((await save(payload)).status,200);
  assert.deepEqual(JSON.parse(JSON.stringify(rpcCalls)),[
    ['save_activity_order',{p_actor:actor,p_ids:ids,p_expected:before}]]);
  result={error:{code:'P0409'}};
  assert.equal((await save(payload)).status,409);
  result={error:{code:'failure'}};
  assert.equal((await save(payload)).status,500);
});
