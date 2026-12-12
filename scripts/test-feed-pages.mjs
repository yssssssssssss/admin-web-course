import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {category, feedId, installFeeds, seedFeeds} from './support/feeds.mjs';

async function setup(t, n=1005) {
  const db = new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls');
  await installFeeds(db,'.');
  await seedFeeds(db,n);
  await db.exec('set role service_role');
  const call = async (sql,params) => (await db.query('select '+sql+' as result',params)).rows[0].result;
  const move = (from,to,after,version) => call("save_feed_order('teacher',$1,$2,$3,$4,$5,null,false)",
    [category,feedId(from),feedId(to),after,version]);
  const order = async () => (await db.query('select id,sort_number from feeds where category_id=$1 order by sort_number,id',[category])).rows;
  const version = async () => (await db.query('select md5(array_agg(id order by sort_number,id)::text) as v from feeds where category_id=$1',[category])).rows[0].v;
  return {db,call,move,order,version};
}

test('one move applies to the entire category, rejects stale pages, and never crosses categories', async t=>{
  const {db,move,order,version} = await setup(t);
  const snapshot = await version();
  const result = await move(1,1001,true,snapshot);
  const rows = await order();
  assert.equal(rows[1000].id,feedId(1));
  assert.equal(rows[1001].id,feedId(1002));
  assert.equal(result.updated,1001);
  assert.equal(result.version,await version());
  await assert.rejects(move(1,2,false,snapshot),{code:'P0409'});
  const outside = randomUUID();
  await db.query("insert into feeds_category(id) values ($1)",[outside]);
  await db.query('insert into feeds(id,category_id) values($1,$2)',[feedId(1006),outside]);
  await assert.rejects(move(1,1006,false,result.version),{code:'P0409'});
  assert.deepEqual(await order(),rows);
  await db.query('delete from feeds where id=$1',[feedId(1004)]);
  await assert.rejects(move(1,2,false,result.version),{code:'P0409'});
  await db.exec('set role authenticated');
  await assert.rejects(move(1,2,false,result.version),{code:'42501'});
});

test('legacy batches enforce valid IDs and positions, repair handles gaps and ties', async t=>{
  const {db,call,order} = await setup(t,4);
  const patch = rows=>call("save_feed_order('teacher',null,null,null,null,null,$1,false)",[JSON.stringify(rows)]);
  const row = (id,rank) => ({id:feedId(id),sort_number:rank});
  await patch([row(1,4),row(4,1)]);
  const before = [row(4,1),row(2,2),row(3,3),row(1,4)];
  assert.deepEqual(await order(),before);
  for (const batch of [[row(1,1),row(20,2)],[row(1,1),row(2,1)],[row(2,1),row(2,2)],[row(1,5)]]) {
    await assert.rejects(patch(batch),{code:'22023'});
    assert.deepEqual(await order(),before);
  }
  await db.exec('update feeds set sort_number=null');
  await call("save_feed_order('teacher',$1,null,null,null,null,null,true)",[category]);
  assert.deepEqual(await order(),[row(1,1),row(2,2),row(3,3),row(4,4)]);
});

test('summary and both sort modes cover more than 1000 items without returning prompts', async t=>{
  const {db,call,move} = await setup(t);
  const read = (view,offset=0,version=null)=>call('read_feed_page($1,$2,$3,$4)',[view,category,offset,version]);
  await db.query("update feeds set prompt_top=null, ai_analyzed_at='2026-01-01' where id=$1",[feedId(1004)]);
  await db.query("update feeds set prompt_top=null, img_url='example' where id=$1",[feedId(1005)]);
  const summary = await read('summary');
  assert.equal(summary.data[0].total,1005);
  const recent = await read('recent');
  assert.equal(recent.data[0].id,feedId(1004));
  assert.equal(recent.data.length,30);
  assert.equal(recent.data[1].is_analyzed,true);
  assert(!('prompt_top' in recent.data[1]));
  const ids = [];
  const manual = await read('manual');
  for(let i=0;i<1005;i+=30) {
    ids.push(...(await read('manual',i,manual.version)).data.map(f=>f.id));
  }
  assert.deepEqual(ids,Array.from({length:1005},(_,i)=>feedId(i+1)));
  assert.deepEqual((await read('targets')).data,[feedId(1005)]);
  const saved = await move(1,40,true,manual.version);
  await assert.rejects(read('manual',30,manual.version),{code:'P0409'});
  assert.equal((await read('recent')).data[0].id,feedId(1004));
  assert.equal((await read('manual',30,saved.version)).data[9].id,feedId(1));
});

test('uploads append after unloaded pages, batch analysis claims are exclusive and skip historical prompts', async t=>{
  const {db,call} = await setup(t);
  const added = await call("append_feed($1,null,'image')",[category]);
  assert.equal(added.sort_number,1006);
  const claim = id=>call("claim_feed_analysis($1,$2)",[category,id]);
  assert.equal(await claim(feedId(999)),false);
  assert.equal(await claim(added.id),true);
  assert.equal(await claim(added.id),false);
  await db.query("update feeds set ai_analyzed_at=now() where id=$1",[added.id]);
  await db.query('delete from feed_analysis_claims where feed_id=$1',[added.id]);
  assert.equal(await claim(added.id),false);
});
