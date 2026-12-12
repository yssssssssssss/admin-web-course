import assert from 'node:assert/strict';
import {category,feedId} from '../support/feeds.mjs';

// Two real connections to the disposable cluster. Each transaction runs
// against the same category, without relying on a lock simulator.
export async function checkFeedConcurrency(db) {
  const a = await db.connect();
  const b = await db.connect();
  try {
    for (const client of [a,b]) {
      await client.query("set role service_role; set statement_timeout='5s'");
    }
    const snapshot = async () => (await a.query(
      "select read_feed_page('manual',$1,0,null)->>'version' as v",[category])).rows[0].v;
    const save = (client,version) => client.query(
      "select save_feed_order('teacher',$1,$2,$3,true,$4,null,false)",[category,feedId(1),feedId(3),version]);
    const version = await snapshot();
    const saves = await Promise.allSettled([save(a,version),save(b,version)]);
    assert.equal(saves.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(saves.find(r=>r.status==='rejected').reason.code,'P0409');
    for (const action of ['append','delete']) {
      const previous = await snapshot();
      await b.query('begin');
      await b.query(action === 'append'
        ? "select append_feed($1,null,'demo')" : 'delete from feeds where id=$1',
        [action === 'append' ? category : feedId(5)]);
      await Promise.all([assert.rejects(save(a,previous),{code:'P0409'}),b.query('commit')]);
    }
    const claim = client=>client.query("select claim_feed_analysis($1,(select id from feeds where img_url='demo')) as ok",[category]);
    const results = await Promise.all([claim(a),claim(b)]);
    assert.equal(results.filter(r=>r.rows[0].ok).length,1);
    return {staleMoveRejected:true,appendConflict:true,deleteConflict:true,claims:1};
  } finally {
    await Promise.all([a.end(),b.end()]);
  }
}
