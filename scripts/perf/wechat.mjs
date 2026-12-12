// Compare trusted revisions with the same fixtures and no external requests.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {wechatFixture,listOf} from '../support/wechat-fixture.mjs';

const ref=process.argv[2] || 'HEAD';
const commit=execFileSync('git',['rev-parse','--verify','--end-of-options',ref+'^{commit}'],{encoding:'utf8'}).trim();
const fixture=await wechatFixture(listOf(500),commit);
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
  console.log(JSON.stringify({commit,samples:20,p50Ms:times[9],p95Ms:times[18],...fixture.counts,times}));
} finally {
  await fixture.close();
}
