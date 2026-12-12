import assert from 'node:assert/strict';

export async function checkProgressUI(page, base, course) {
  page.setDefaultTimeout(8000);
  await page.goto(base+'/learning-progress');
  await page.getByText('共 100 名学生').waitFor();
  await page.getByRole('button',{name:'下一页'}).click();
  await page.getByText('S-21',{exact:true}).waitFor();

  const searches = [];
  page.on('request', req=>{
    const url = new URL(req.url());
    if (url.pathname === '/api/courses/'+course+'/learning-progress') {
      searches.push([url.searchParams.get('q'),url.searchParams.get('page')]);
    }
  });
  const input = page.getByPlaceholder('搜索学生');
  await input.pressSequentially('S-9',{delay:40});
  await page.getByText('共 11 名学生').waitFor();
  assert.deepEqual(searches,[['S-9','1']]);
  assert.equal(await page.locator('tbody tr').count(),11);
  await page.getByText('50.00%',{exact:true}).first().waitFor();

  // Hold the first detail response while a different student is selected.
  const buttons = page.getByRole('button',{name:'查看明细'});
  const details = '**/api/courses/*/users/*/learning-progress';
  const held = page.waitForRequest(details);
  const release = Promise.withResolvers();
  await page.route(details, async route=>{
    await release.promise;
    await route.fulfill({json:{videos:[{title:'Stale video',videoId:'stale',percent:0}]}});
  }, {times:1});
  try {
    await buttons.first().click();
    await held;
    const cancelled = page.waitForEvent('requestfailed',{predicate:req=>req.url().includes('/users/')});
    await buttons.nth(1).click();
    await Promise.all([cancelled,page.getByText('Chapter 100',{exact:true}).waitFor()]);
  } finally {
    release.resolve();
  }
  await page.unrouteAll({behavior:'wait'});
  await page.getByText('S-90的视频进度').waitFor();
  assert.equal(await page.getByText('Stale video').count(),0);
  return {searches,detailCancelled:true};
}
