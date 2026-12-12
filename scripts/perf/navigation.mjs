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
    assert.deepEqual(errors,[]);
    return {waitMs,first:rounds.shift(),rounds};
  }catch(error){
    console.error(await page.evaluate(()=>({text:document.body.innerText.slice(0,440),
      urls:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).slice(-9).map(r=>new URL(r.name).pathname)})),errors);
    throw error;
  }finally{await context.close();}
}
