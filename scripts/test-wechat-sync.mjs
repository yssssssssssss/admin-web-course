import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {wechatFixture,listOf} from './support/wechat-fixture.mjs';

for (const n of [0,1,500,501,1100]) {
  test('sync '+n+' authorizers with at most one state write', async t=>{
    const fixture=await wechatFixture(listOf(n));
    t.after(fixture.close);
    const {api,counts,read}=fixture;
    const result=await api.syncAuthorizerList();
    assert.equal(result.totalCount,n);
    assert.equal(result.syncedCount,n);
    assert.equal(counts.pages,Math.max(1,Math.ceil(n/500)));
    assert.equal(counts.writes,n ? 1 : 0);
    await api.syncAuthorizerList();
    const {authorizers}=await read();
    assert.equal(authorizers.length,n);
    assert.equal(new Set(authorizers.map(row=>row.authorizerAppId)).size,n);
    if(n) {
      assert.equal(authorizers[0].authorizerAppId,'app'+(n-1));
      assert.equal(authorizers.at(-1).authorizerRefreshToken,'fixture0');
      assert.equal((await fs.stat(fixture.file)).mode & 0o077,0);
    }
  });
}

test('partial, duplicate or inconsistent remote snapshots never replace the local list',async t=>{
  const page=listOf(501);
  let second;
  const fixture=await wechatFixture(params=>params.offset ? second : page(params));
  t.after(fixture.close);
  const original=await fixture.read();
  for (second of [
    {total_count:501,list:[]},
    {total_count:501,list:[{authorizer_appid:'app0'}]},
    {total_count:499,list:[]},
    {errcode:1,errmsg:'failed'},
  ]) {
    await assert.rejects(fixture.api.syncAuthorizerList());
    assert.deepEqual(await fixture.read(),original);
    assert.equal(fixture.counts.writes,0);
  }
});

test('revocations, credentials and audit history survive updates from different route bundles',async t=>{
  const page=listOf(501);
  const fixture=await wechatFixture(async params=>{
    if (params.offset) {
      const second=fixture.createStore();
      await Promise.all([
        second.saveVerifyTicket('ticket2'),
        fixture.store.markAuthorizerUnauthorized('app0'),
        second.markAuthorizerUnauthorized('app500'),
        fixture.store.saveAuthorizer({authorizerAppId:'app1',authorizerRefreshToken:'newToken'}),
        second.saveAuthorizerAudit('app2',{status:1}),
      ]);
    }
    return page(params);
  });
  t.after(fixture.close);
  await fixture.reset([0,1,2,900].map(i=>({
    authorizerAppId:'app'+i,status:'authorized',authorizedAt:'2025-01-01',
    latestRelease:{releasedAt:'2026-01-01'},authorizerAccessToken:'old',
  })));
  const result=await fixture.api.syncAuthorizerList();
  assert.equal(result.syncedCount,498);
  const state=await fixture.read();
  const row=id=>state.authorizers.find(a=>a.authorizerAppId==='app'+id);
  assert.equal(state.componentVerifyTicket,'ticket2');
  assert.equal(row(0).status,'unauthorized');
  assert.equal(row(500).status,'unauthorized');
  assert.equal(row(1).authorizerRefreshToken,'newToken');
  assert.equal(row(2).latestAudit.status,1);
  assert.equal(row(2).latestRelease.releasedAt,'2026-01-01');
  assert.equal(row(2).authorizerAccessToken,'old');
  assert.equal(row(900).status,'authorized');
});

test('atomic rename failure leaves original JSON intact and does not block future writes',async t=>{
  const f=await wechatFixture(listOf(1));
  t.after(f.close);
  const old=await f.read();
  const rename=f.storage.rename;
  f.storage.rename=async()=>{throw new Error('fixture: failed rename');};
  await assert.rejects(f.api.syncAuthorizerList(),/failed rename/);
  assert.deepEqual(await f.read(),old);
  assert.deepEqual(await fs.readdir(f.dir),['state.json']);
  f.storage.rename=rename;
  await f.store.saveVerifyTicket('ok');
  assert.equal((await f.read()).componentVerifyTicket,'ok');
});
