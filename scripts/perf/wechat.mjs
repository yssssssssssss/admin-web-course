// Run in the desired checkout. No production state files or network access.
import assert from 'node:assert/strict';
import {wechatFixture,listOf} from '../support/wechat-fixture.mjs';

const fixture=await wechatFixture(listOf(500));
try {
  const times=[];
  for (let i=0;i<21;i++) {
    await fixture.reset();
    const start=performance.now();
    const result=await fixture.api.syncAuthorizerList();
    if (i>0) times.push(performance.now()-start);
    assert.equal(result.syncedCount,500);
    assert.equal((await fixture.read()).authorizers.length,500);
  }
  times.sort((a,b)=>a-b);
  console.log(JSON.stringify({samples:20,p50Ms:times[9],p95Ms:times[18],...fixture.counts}));
} finally {
  await fixture.close();
}
