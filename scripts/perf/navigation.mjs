import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {owner,course} from './fixture.mjs';
import {extra} from './dashboard.mjs';

const waitMs=20;
const legacy='00000000-0000-4000-8000-000000000004';
const round=ms=>Math.round(ms*100)/100;

function catalog(){
  const items=[{id:legacy,course_id:course,user_id:owner,app_id:'demo',title:'Alpha',sort_number:1},
    {course_id:extra,user_id:owner,app_id:'demo',title:'Beta',sort_number:2}];
  const requests=[];
  return {
    requests,items,version:1,
    async before(table,res){
      const entry={table,start:performance.now()};
      requests.push(entry);
      res.once('finish',()=>{entry.end=performance.now();});
      await delay(waitMs);
    },
    read(table,eq){
      if(table==='courses') return items.filter(row=>['user_id','owner_id','id','course_id'].every(k=>!eq(k)||eq(k)===row[k]));
      const id=eq('course_id');
      const item=items.find(row=>row.course_id===id);
      if(!item) throw Error('unknown course');
      if(table==='chapters_category') return [{id:'group',course_id:id,chapters_sort:1,chapters_category:'Group'}];
      return Array.from({length:20},(_,i)=>({id:id+'-'+i,course_id:id,title:item.title+' v'+this.version+' lesson '+(i+1),
        category_id:'group',chapter_number:i+1}));
    },
  };
}

// Store real resource timings and a paint opportunity after the first data
// becomes usable. Event Timing only reports interactions above its floor.
function observe(){
  performance.setResourceTimingBufferSize(3000);
  window.interactions=[];
  new PerformanceObserver(list=>{
    for(const entry of list.getEntries()) if(entry.interactionId) window.interactions.push([entry.startTime,entry.duration]);
  }).observe({type:'event',durationThreshold:16,buffered:true});
  window.longTasks=[];
  new PerformanceObserver(list=>{
    for(const entry of list.getEntries()) window.longTasks.push([entry.startTime,entry.duration]);
  }).observe({type:'longtask',buffered:true});
  document.addEventListener('click',event=>{
    if(!event.target.closest('nav a')) return;
    const start=window.clickedAt=performance.now();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{window.paintAt=performance.now()-start;}));
  },true);
}

async function visit(page,profile,target,baseline){
  profile.requests.length=0;
  const catalog=target==='course-catalog';
  await page.locator('nav a[href="/'+target+'"]').click();
  await page.waitForFunction(catalog=>{
    if(catalog) return document.body.innerText.includes('Alpha v1 lesson 1');
    const input=[...document.querySelectorAll('textarea')].some(el=>el.value.startsWith('HHHH'));
    return input && performance.getEntriesByType('resource').some(r=>r.startTime>=window.clickedAt&&r.name.includes('/api/courses?onshow=true'));
  },catalog);
  const record=await page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const start=window.clickedAt;
    const ready=performance.now()-start;
    await new Promise(resolve=>setTimeout(resolve,55));
    const network=performance.getEntriesByType('resource')
      .filter(r=>r.startTime>=start&&new URL(r.name).pathname.startsWith('/api/'))
      .map(r=>[new URL(r.name).pathname.split('/').at(-1),Math.round(r.startTime-start),Math.round(r.responseEnd-start)]);
    return {ready:Math.round(ready),paint:Math.round(window.paintAt),network,
      event:Math.max(0,...window.interactions.filter(([at])=>at>=start-20).map(([,ms])=>ms)),
      long:window.longTasks.filter(([at])=>at>=start).map(([,ms])=>ms)};
  });
  const first=profile.requests[0].start;
  record.database=profile.requests.map(e=>[e.table,round(e.start-first),round(e.end-first)]);
  const paths=record.network.map(r=>r[0]);
  const expected=catalog?['courses','chapters']:['config','versions','courses'];
  if(baseline) expected.push('me');
  assert.deepEqual(paths.sort(),expected.sort());
  const categories=profile.requests.find(r=>r.table==='chapters_category');
  const chapters=profile.requests.find(r=>r.table==='course_chapters');
  if(catalog) assert.equal(chapters.start<categories.end,!baseline);
  return record;
}

export async function measure({browser,base,token,db,samples,baseline,other,otherApp}){
  const profile=catalog();
  await db.configure.navigation(profile);
  const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
  const setAccount=value=>context.addCookies([{name:'admin_jwt',value,url:base}]);
  await setAccount(token);
  await context.addInitScript(observe);
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try{
    await page.goto(base+'/settings');
    const rounds=[];
    for(let i=0;i<=samples;i++){
      const catalog=await visit(page,profile,'course-catalog',baseline);
      const home=await visit(page,profile,'home',baseline);
      if(!i) console.error('First navigation',catalog,home);
      rounds.push({catalog,home});
    }
    const checks=baseline?undefined:await checkSwitches(page,base,profile,setAccount,{token,other,otherApp},db);
    if(checks) {
      await db.configure.navigation(null);
      await db.configure.progress(20);
      await page.goto(base+'/learning-progress');
      const student=page.getByRole('row').filter({has:page.getByText('S-1',{exact:true})});
      await student.getByRole('button',{name:'查看明细'}).click();
      await page.getByText('Chapter 100',{exact:true}).waitFor();
      await db.configure.externalProgress();
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await page.getByText('共 19 名学生').waitFor();
      assert.equal(await student.count(),0);
      assert.equal(await page.getByText('Chapter 100',{exact:true}).count(),0);
      await page.getByText('51.00%',{exact:true}).first().waitFor();
      await Promise.all([page.waitForResponse(base+'/api/learning-progress/courses'),
        page.getByRole('button',{name:'刷新进度'}).click()]);
      await page.getByText('共 19 名学生').waitFor();
      checks.revocation=checks.externalProgress=true;
      await checkLists(page,base,db);
      checks.reloadedLists=true;
    }
    assert.deepEqual(errors,[]);
    return {waitMs,first:rounds.shift(),rounds,checks};
  }catch(error){
    console.error(await page.evaluate(()=>({text:document.body.innerText.slice(0,440),
      urls:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).slice(-9).map(r=>new URL(r.name).pathname)})),errors);
    throw error;
  }finally{await context.close();}
}

async function checkSwitches(page,base,profile,setAccount,{token,other,otherApp},db){
  const select=name=>page.locator('main li').getByText(name,{exact:true}).click();
  const text=value=>page.getByText(value,{exact:true});
  const focus=()=>page.evaluate(()=>{
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
  const calls=[];
  page.on('request',r=>{if(r.url().includes('/api/')) calls.push(new URL(r.url()).pathname);});
  const draft=page.getByPlaceholder('描述',{exact:true});
  await draft.fill('unsaved edit');
  await db.configure.externalHome();
  await Promise.all([page.waitForResponse(base+'/api/home/config'),page.waitForResponse(base+'/api/home/versions'),focus()]);
  await page.getByRole('alert').filter({hasText:'首页已有新版本'}).waitFor();
  assert.equal(await draft.inputValue(),'unsaved edit');
  await page.goto(base+'/course-catalog');
  await text('Alpha v1 lesson 1').waitFor();
  await Promise.all([page.waitForResponse(base+'/api/courses/'+course+'/chapters'),
    page.getByRole('button',{name:'刷新课程'}).click()]);
  await text('Alpha v1 lesson 1').waitFor();
  await select('Beta');
  await text('Beta v1 lesson 1').waitFor();
  profile.version=2;
  const held=Promise.withResolvers(),release=Promise.withResolvers();
  await page.route('**/api/courses/'+course+'/chapters',async route=>{
    held.resolve();
    await release.promise;
    await route.continue();
  },{times:1});
  try{
    await select('Alpha');
    await held.promise;
    assert.equal(await text('Alpha v1 lesson 1').count(),0,'never redisplay stale chapters while checking access');
    await select('Beta');
    await text('Beta v2 lesson 1').waitFor();
  }finally{release.resolve();}
  await page.unrouteAll({behavior:'wait'});
  assert.equal(await text('Alpha v2 lesson 1').count(),0);
  await page.route('**/api/auth/me?scope=1',route=>route.fulfill({status:503,json:{}}),{times:1});
  await focus();
  await page.getByRole('alert').filter({hasText:'登录状态核验失败'}).waitFor();
  assert.equal(await text('Beta v2 lesson 1').isVisible(),false);
  profile.version=3;
  calls.length=0;
  await focus();
  await text('Beta v3 lesson 1').waitFor();
  assert.equal(calls.filter(s=>s==='/api/auth/me').length,1);
  assert.equal(calls.filter(s=>s.endsWith('/chapters')).length,1);
  profile.items[1].user_id='other';
  await focus();
  await text('Alpha v3 lesson 1').waitFor();
  assert.equal(await text('Beta v3 lesson 1').count(),0);
  for(const value of [other,otherApp]){
    await setAccount(value);
    await Promise.all([page.waitForEvent('load'),focus()]);
    await text('暂无课程').waitFor();
    assert.equal(await text('Alpha v3 lesson 1').count(),0);
  }
  await setAccount(token);
  await page.goto(base+'/course-catalog');
  await text('Alpha v3 lesson 1').waitFor();
  await page.context().clearCookies();
  await focus();
  await page.waitForURL(base+'/login');
  await setAccount(token);
  return {failedScopeHidden:true,draftRetained:true,manualRefresh:true,noStaleChapters:true,scopeCoalesced:true,changedOwner:true,changedAccount:true,changedApp:true,logout:true};
}

async function checkLists(page,base,db){
  const focus=()=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  const button=name=>page.getByRole('button',{name,exact:true});
  await db.configure.dashboard(41);
  await page.goto(base+'/course-authorization');
  const query=page.getByPlaceholder('搜索姓名或手机号');
  await query.fill('王小');
  await button('授予权限').waitFor();
  const calls=[];
  const collect=r=>calls.push(new URL(r.url()).pathname);
  page.on('request',collect);
  await Promise.all([page.waitForResponse(r=>r.url().includes('/users?q=')),focus()]);
  await button('授予权限').waitFor();
  page.off('request',collect);
  assert.equal(await query.inputValue(),'王小');
  assert.equal(calls.filter(p=>p==='/api/courses').length,1);
  assert.equal(calls.filter(p=>p.endsWith('/users')).length,1);

  await page.goto(base+'/cases');
  await button('下一页').click();
  await page.getByText(/第 2 \/ 5 页/).waitFor();
  await db.configure.dashboard(31);
  await focus();
  await page.getByText(/第 2 \/ 4 页/).waitFor();

  await db.configure.feeds(60);
  await page.goto(base+'/feeds');
  await page.getByRole('heading',{name:'Fixture',exact:true}).click();
  await button('手动排序').click();
  const rows=page.locator('[data-type=feed][draggable=true]');
  await rows.nth(29).waitFor();
  await db.configure.feeds(7);
  await focus();
  await page.getByText('7 张图片').waitFor();
  await rows.nth(6).waitFor();
  assert.equal(await rows.count(),7);
}
