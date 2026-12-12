import assert from 'node:assert/strict';
import {category as categoryId,feedId} from '../support/feeds.mjs';

export async function checkFeedUI(page,base) {
  page.setDefaultTimeout(10000);
  const reads = [];
  const observe = req => {
    const url = new URL(req.url());
    if (req.method()==='GET' && url.pathname==='/api/feeds') reads.push(url.searchParams.get('view'));
  };
  page.on('request',observe);
  const category = page.getByRole('heading',{name:'Fixture',exact:true});
  const items = page.locator('[data-type=feed]');
  await page.goto(base+'/feeds');
  await category.waitFor();
  assert.deepEqual(reads,['summary']);
  await category.click();
  await items.nth(29).waitFor();
  assert.equal(await items.count(),30);
  assert.equal(await page.locator('[data-type=feed][draggable=true]').count(),0);
  await page.getByRole('button',{name:'手动排序',exact:true}).click();
  await page.locator('[data-type=feed][draggable=true]').nth(29).waitFor();
  await page.getByRole('button',{name:/加载更多/}).click();
  await items.nth(59).waitFor();
  assert.equal(await items.count(),60);
  await items.first().getByRole('button',{name:'提示词',exact:true}).click();
  await page.locator('textarea').first().waitFor();
  assert.equal(await page.locator('textarea').first().inputValue(),'x'.repeat(128));
  await page.keyboard.press('Escape');
  const drag = async () => {
    const transfer = await page.evaluateHandle(()=>new DataTransfer());
    try {
      await items.first().dispatchEvent('dragstart',{dataTransfer:transfer});
      const saving = page.waitForResponse(res=>res.url()===base+'/api/feeds' && res.request().method()==='PATCH');
      await items.nth(39).dispatchEvent('drop',{dataTransfer:transfer,clientY:100000});
      return (await saving).status();
    } finally { await transfer.dispose(); }
  };
  assert.equal(await drag(),200);
  await page.locator('[data-type=feed][draggable=true]').first().waitFor();
  assert.equal(await items.nth(39).getAttribute('data-id'),feedId(1));
  await page.reload();
  await category.click();
  await page.getByRole('button',{name:'手动排序',exact:true}).click();
  await page.locator('[data-type=feed][draggable=true]').nth(29).waitFor();
  assert.equal(await items.first().getAttribute('data-id'),feedId(2));
  await page.getByRole('button',{name:/加载更多/}).click();
  await items.nth(59).waitFor();
  assert.equal(await items.nth(39).getAttribute('data-id'),feedId(1));

  await page.route('**/api/feeds',route=>route.fulfill({status:409,json:{error:'分类内容已变化'}}),{times:1});
  const reloaded = page.waitForResponse(res=>res.url().includes('view=manual'));
  assert.equal(await drag(),409);
  await reloaded;
  await page.locator('[data-type=feed][draggable=true]').nth(29).waitFor();
  assert.equal(await items.first().getAttribute('data-id'),feedId(2));
  // Simulate COS and AI responses. The new row is outside every loaded page.
  let uploadAttempts = 0;
  await page.route('**/api/uploads/cos',route=>route.fulfill(++uploadAttempts === 1
    ? {status:503,json:{error:'unavailable'}} : {json:{url:'fixture-image'}}));
  await page.getByRole('button',{name:'上传图片',exact:true}).click();
  await page.getByRole('button',{name:'请选择场景分类'}).click();
  await page.getByRole('button',{name:'Fixture',exact:true}).click();
  await page.locator('input[type=file]').setInputFiles({
    name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('fixture'),
  });
  await page.getByRole('button',{name:'确定',exact:true}).click();
  await page.getByRole('button',{name:'重试所有失败'}).waitFor();
  const inserted = page.waitForResponse(res=>res.url()===base+'/api/feeds' && res.request().method()==='POST');
  await page.getByRole('button',{name:'重试所有失败'}).click();
  const {data: newFeed} = await (await inserted).json();
  assert.equal(uploadAttempts,2);
  assert.equal(newFeed.sort_number,1006);
  await page.getByText('1006 张图片').waitFor();
  await page.getByRole('heading',{name:'上传图片'}).waitFor({state:'hidden'});
  const submitted = [];
  await page.route('**/api/feeds/analyze',route=>{
    submitted.push(route.request().postDataJSON());
    return route.fulfill({json:{data:{...newFeed,ai_analyzed_at:'2026-01-01'}}});
  });
  await page.getByRole('button',{name:'批量AI分析',exact:true}).click();
  await page.getByRole('button',{name:'开始',exact:true}).click();
  await page.getByRole('button',{name:'完成',exact:true}).waitFor();
  assert.deepEqual(submitted,[{feedId:newFeed.id,force:false,batchCategory:categoryId}]);
  page.off('request',observe);
  return {reads,manualDrag:true,conflictRollback:true,uploadAttempts,appendedAt:1006,batchTargets:submitted.length};
}
