import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir, arch, platform} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import jwt from 'jsonwebtoken';
import {build} from './build.mjs';
import {checkActivityEditor,checkDashboardConcurrency,checkDashboardUI} from './dashboard.mjs';
import {checkFeedConcurrency} from './feed-concurrency.mjs';
import {checkFeedUI,measureFeedSave} from './feed-ui.mjs';
import {category,feedId} from '../support/feeds.mjs';
import {checkProgressUI} from './progress-ui.mjs';
import {localPostgres} from './postgres.mjs';
import {fixture, owner, course} from './fixture.mjs';

const {values} = parseArgs({options:{
  'postgres-bin':{type:'string'}, ref:{type:'string',default:'HEAD'}, samples:{type:'string',default:'20'},
  'image-baseline':{type:'boolean'}, 'scan-baseline':{type:'boolean'}, 'navigation-baseline':{type:'boolean'}, output:{type:'string'}, only:{type:'string',default:'all'},
}});
const samples = Number(values.samples);
assert(Number.isInteger(samples) && samples >= 1 && samples <= 1000);
assert(['all','build','read','feed','feed-save','activity','progress','dashboard','images','scan-login','navigation'].includes(values.only));
if (values.output && existsSync(values.output)) throw Error('choose a new output path');
const enabled = name => values.only === 'all' || values.only === name;
const host = '127.0.0.1';
const dir = mkdtempSync(join(tmpdir(),'admin-perf-'));
const source = join(dir, 'source');
const release = join(dir, 'release');
mkdirSync(source);
const secret = randomBytes(32).toString('hex');
const token = jwt.sign({userId:owner, username:'fixture', wechatAppId:'demo'},secret,{expiresIn:'1h'});
const env = {
  PATH:process.env.PATH, HOME:dir, TMPDIR:dir, NEXT_TELEMETRY_DISABLED:'1',
  COPYFILE_DISABLE:'1', NODE_ENV:'production', JWT_SECRET:secret,
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:1',
  NEXT_PUBLIC_SUPABASE_ANON_KEY:'test', SUPABASE_SERVICE_ROLE_KEY:'test',
  WECHAT_COMPONENT_STATE_FILE:join(dir, 'wechat.json'),
};
let app, browser, db, postgres;
const report = {platform:platform()+'-'+arch(), samples, concurrency:1, scenarios:{}};
const round = v => Math.round(v*100)/100;

async function measure(name, setup, run) {
  const results = [];
  // First request in this scenario is separate from the repeated samples.
  for (let i=0; i<=samples; i++) {
    await setup();
    const before = {...db.counters};
    const data = await run();
    assert.equal(db.counters.errors,0);
    results.push({...data, restCalls:db.counters.requests-before.requests,
      restBytes:db.counters.bytes-before.bytes});
  }
  const first = results.shift();
  const times = results.map(r => r.ms).sort((a,b) => a-b);
  const percentile = p => times[Math.ceil(times.length*p)-1];
  const valid = [first,...results].every(r=>r.correct !== false);
  const summary = {firstMs:first.ms, p50:percentile(.5),valid,
    ...(samples >= 20 ? {p95:percentile(.95)} : {}),
    ...(samples >= 100 ? {p99:percentile(.99)} : {}),
    restCalls:first.restCalls,restBytes:first.restBytes};
  if (first.uiMs !== undefined && samples>=20) {
    const uiTimes=results.map(r => r.uiMs).sort((a,b) => a-b);
    summary.uiP95=uiTimes[Math.ceil(uiTimes.length*.95)-1];
  }
  assert(results.every(r => r.restCalls === first.restCalls && r.httpCalls === first.httpCalls),
    'inconsistent request count for '+name);
  report.scenarios[name] = {summary, first, samples:results};
  console.error(name, summary);
}

async function drive(base) {
  const api = async (path, data) => {
    const start = performance.now();
    const res = await fetch(base+'/api/'+path, {
      headers:{cookie:'admin_jwt='+token,'content-type':'application/json'},
      method:data ? 'PATCH' : 'GET',body:data ? JSON.stringify(data) : undefined,
      signal:AbortSignal.timeout(60000),
    });
    const buf = await res.arrayBuffer();
    const ms = round(performance.now()-start);
    assert.equal(res.status,200,path+' returned '+res.status);
    return {ms,bytes:buf.byteLength,json:JSON.parse(Buffer.from(buf))};
  };
  if (enabled('read')) {
    await db.configure.feeds(10000);
    if (db.dashboard) await db.configure.dashboard(1000);
    else await db.configure.activities(500);
    for (const path of ['courses','courses/'+course+'/chapters','courses/'+course+'/users',
      'feeds?category=true','feeds?limit=1000','cases/list','activity/list',
      'users/search?keyword=S-','home/config','home/versions']) {
      await measure(path,()=>{},async () => {
        const {ms,bytes,json} = await api(path);
        assert(json && !json.error);
        const list = json.data ?? json.chapters ?? json;
        return {ms,bytes,rows:Array.isArray(list) ? list.length : undefined};
      });
    }
  }
  if (enabled('read') || values.only === 'progress') {
    // Before P07 the three larger workloads are intentionally truncated by the simulated REST cap.
    for (const n of [20,100,1000,10000]) {
      await db.configure.progress(n);
      await measure('progress-'+n,()=>{},async () => {
        const {ms,bytes,json} = await api('courses/'+course+'/learning-progress?page=1');
        const expected = {totalVideos:100,totalStudents:n,startedStudents:n,
          completedVideos:n*50,averagePercent:50};
        const correct = Object.entries(expected).every(([k,v])=>json.stats[k]===v)
          && json.students.length===20 && json.students.every(s=>s.percent===50);
        if (n===20 || db.progressSQL) assert(correct && json.pagination.total===n,'progress totals failed');
        return {ms,bytes,correct,expected,observed:json.stats};
      });
      if (n === 10000 && db.progressSQL) {
        const {json} = await api('courses/'+course+'/learning-progress?q=S-10000');
        assert.deepEqual(json.stats,report.scenarios['progress-10000'].first.expected);
        assert.equal(json.pagination.total,1);
        assert.deepEqual(json.students.map(s=>s.userName),['S-10000']);
        report.progressSearch = true;
      }
    }
  }
  if (enabled('feed')) {
    let feeds;
    await measure('feed-patch-500',async ()=>{feeds=await db.configure.feeds(500);},async () => {
      const updates = feeds.map(({id},i)=>({id,sort_number:i===0 ? 500 : i}));
      const {ms,bytes,json} = await api('feeds',{updates});
      assert(json.success);
      assert.deepEqual((await db.feedOrder()).map(f=>f.sort_number),updates.map(u=>u.sort_number));
      return {ms,bytes};
    });
  }
  if (enabled('feed') && db.feedPages) {
    const anonymous = await fetch(base+'/api/feeds?view=summary');
    assert.equal(anonymous.status,401);
    for (const flag of ['toggleStatus','fixDuplicates']) {
      const get = await fetch(base+'/api/feeds?'+flag+'=true',{headers:{cookie:'admin_jwt='+token}});
      assert.equal(get.status,405);
    }
    await db.configure.feeds(1005);
    for (const view of ['summary','recent']) {
      await measure('feed-'+view,()=>{},async ()=>{
        const {ms,bytes,json} = await api('feeds?view='+view+'&categoryId='+category);
        if (view==='summary') assert.equal(json.data[0].total,1005);
        else {
          assert.equal(json.data.length,30);
          assert(!('prompt_top' in json.data[0]));
        }
        return {ms,bytes};
      });
    }
    let version;
    await measure('feed-move-500',async ()=>{
      await db.configure.feeds(500);
      version = (await api('feeds?view=manual&categoryId='+category)).json.version;
    },async ()=>{
      const {ms,bytes,json} = await api('feeds',{action:'move',categoryId:category,
        id:feedId(1),targetId:feedId(500),after:true,version});
      assert.equal(json.updated,500);
      assert((await db.feedOrder()).every((f,i)=>f.sort_number===(i || 500)));
      return {ms,bytes};
    });
  }
  const checkDashboard=enabled('dashboard') && db.dashboard;
  if (checkDashboard || values.only==='dashboard') {
    assert(db.progressSQL,'use a P07 or later reference for dashboard comparisons');
    if(checkDashboard){
      for(const path of ['cases/list','activity/list','courses/'+course+'/users','home/versions','home/config']){
        const anonymous=await fetch(base+'/api/'+path);
        assert.equal(anonymous.status,401,path+' must require a session');
        await anonymous.arrayBuffer();
      }
    }
    await db.configure.dashboard(1000);
    for(const [path,total,size] of [['cases/list',1000,10],['activity/list',500,20],
      ['courses/'+course+'/users',1000,20],['home/versions',3,3]]){
      await measure('dashboard-'+path,()=>{},async()=>{
        const {ms,bytes,json}=await api(path);
        const data=json.data??json;
        assert.equal(data.length,db.dashboard ? size : total);
        if (db.dashboard && path!=='home/versions') assert.equal(json.pagination.total,total);
        if (path==='cases/list') {
          assert.equal(data[0].title,'Case 1000');
          assert.equal('content_html' in data[0],!db.dashboard);
        }
        if (path==='home/versions') assert.equal('payload' in data[0],!db.dashboard);
        return {ms,bytes,rows:data.length};
      });
    }
    if(checkDashboard){
      await db.configure.dashboard(10005);
      for(const [path,rows,total] of [['cases/list?page=1001',5,10005],['activity/list?published=1&page=13',10,250],
        ['courses/'+course+'/users?page=501',5,10005],['courses/'+course+'/users?q=王',1,1],
        ['courses/'+course+'/users?q=00000001',1,1]]){
        await measure('dashboard-'+path,()=>{},async()=>{
          const {ms,bytes,json}=await api(path);
          assert.equal(json.data.length,rows);
          assert.equal(json.pagination.total,total);
          if (total===1) assert.equal(json.data[0].user_name,'王小明');
          return {ms,bytes,rows};
        });
      }
    }
  }
  const checkFeed = enabled('feed') && db.feedPages;
  const checkUI = db.progressSQL && (enabled('progress') || enabled('read'));
  if (enabled('activity') || enabled('feed-save') || checkUI || checkFeed || checkDashboard) {
    browser = await chromium.launch({channel:'chrome',headless:true});
    report.chrome = browser.version();
    const context = await browser.newContext({serviceWorkers:'block'});
    await context.addCookies([{name:'admin_jwt',value:token,url:base}]);
    await context.route('**/*', route => new URL(route.request().url()).origin === base
      ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on('pageerror', err => console.error(err.message));
    if (checkUI) {
      await db.configure.progress(100);
      report.progressUI = await checkProgressUI(page,base,course);
    }
    if (checkFeed) {
      if (postgres) report.feedConcurrency = await checkFeedConcurrency(postgres);
      await db.configure.feeds(1005);
      report.feedUI = await checkFeedUI(page,base);
    }
    if (enabled('feed-save')) await measureFeedSave(page,base,db,measure);
    if(checkDashboard){
      await db.configure.dashboard(1005);
      report.dashboardUI=await checkDashboardUI(page,base,course);
      if(postgres) {
        await db.configure.dashboard(1005);
        report.dashboardConcurrency=await checkDashboardConcurrency(postgres,owner,course);
      }
    }
    page.setDefaultTimeout(30000);
    const sizes = enabled('activity') ? [20,100,500] : [];
    for (const n of sizes) {
      const crossPage=db.dashboard && n>20;
      const cards = page.locator('[draggable=true]').filter({has:page.locator('[title="排序序号"]')});
      const setup = async () => {
        await db.configure.activities(n);
        await page.goto(base+'/community');
        await cards.nth(crossPage ? 19 : n-1).waitFor({state:'attached'});
        assert.equal(await cards.first().locator('h4').textContent(),'A-1');
      };
      await measure((crossPage ? 'activity-rank-' : 'activity-drag-')+n,setup,async () => {
        const responses = [];
        const collect = r => {if (r.url().startsWith(base+'/api/activity/')) responses.push(r);};
        page.on('response',collect);
        if(crossPage) await cards.first().locator('input').fill(String(n));
        else await cards.first().dispatchEvent('dragstart');
        const done = page.waitForResponse(r =>
          ['/api/activity/list','/api/activity/sort'].includes(new URL(r.url()).pathname),
          {timeout:90000});
        const start = performance.now();
        if(crossPage) await cards.first().locator('input').press('Enter');
        else await cards.last().dispatchEvent('drop');
        const response = await done;
        await response.finished();
        const ms = round(performance.now()-start);
        page.off('response',collect);
        assert(responses.every(r => r.ok()), 'failed activity request');
        await page.waitForFunction(first=>
          document.querySelector('[draggable=true] h4')?.textContent===first,crossPage ? 'A-'+(n-18) : 'A-2');
        if(db.dashboard) await page.getByText('排序已保存',{exact:true}).waitFor();
        // Older versions had no toast. Time through successful response
        // and verified on-screen order, plus the toast where available.
        assert.equal(await cards.last().locator('h4').textContent(),'A-1');
        const uiMs=round(performance.now()-start);
        const saved = await db.order();
        assert.deepEqual(saved.map(a=>a.title),Array.from({length:n},(_,i)=>'A-'+((i+1)%n+1)));
        assert(saved.every((a,i)=>a.sort_number===i+1));
        const domNodes = await page.locator('*').count();
        return {ms,uiMs,domNodes,httpCalls:responses.length,writes:responses.filter(r=>r.request().method()==='POST').length};
      });
      if (n === 20 && report.scenarios['activity-drag-20'].first.httpCalls === 1) {
        // Simulate another editor committing before the server handles our drop.
        await setup();
        await page.route('**/api/activity/sort',route=>route.fulfill({
          status:409,json:{error:'活动列表已变化'},
        }), {times:1});
        const reload = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/activity/list');
        await cards.first().dispatchEvent('dragstart');
        await cards.last().dispatchEvent('drop');
        assert.equal((await reload).status(),200);
        await page.waitForFunction(() =>
          document.querySelector('[draggable=true] h4')?.textContent==='A-1' &&
          document.body.textContent.includes('活动列表已变化'));
        report.conflictRollback = true;
      }
    }
    // The virtual clock used by this regression check must run after timed samples.
    if (checkDashboard && existsSync(join(source,'src/app/(dashboard)/community/useActivityEditor.ts'))) {
      await db.configure.activities(20);
      report.dashboardUI.activityEditor = await checkActivityEditor(page,base);
    }
  }
}

try {
  const navigation=values.only==='navigation' ? await import('./navigation.mjs') : null;
  if(values['navigation-baseline']) assert(navigation,'--navigation-baseline requires --only navigation');
  const scan=values.only==='scan-login' ? await import('./scan-login.mjs') : null;
  if(values['scan-baseline']) assert(scan,'--scan-baseline requires --only scan-login');
  if(scan) scan.configure(env,join(dir,'scan.json'),owner);
  const images=values.only==='images' ? await import('./images.mjs') : null;
  if(values['image-baseline']) assert(images,'--image-baseline requires --only images');
  const {root,metrics} = build(source,values.ref,env,images?.useLocalSources);
  report.build = metrics;
  console.error(metrics);
  renameSync(root,release); // no fallback to dependencies in the source directory
  if (values['postgres-bin']) postgres = await localPostgres(values['postgres-bin']);
  report.database = postgres?.version ?? 'PGlite';
  db = await fixture(source,postgres);
  const portProbe = createServer().listen(0,host);
  await once(portProbe,'listening');
  const port = portProbe.address().port;
  await new Promise(resolve=>portProbe.close(resolve));
  const base = 'http://'+host+':'+port;
  const imageSources=await images?.createImages(release);
  const observer = fileURLToPath(new URL('./observe.mjs',import.meta.url));
  const usage = join(dir,'resource.json');
  const preloads=['--import',observer];
  if(scan) preloads.push('--import',fileURLToPath(new URL('./scan-upstream.mjs',import.meta.url)));
  app = spawn(process.execPath,[...preloads,'server.js'],{cwd:release,stdio:['ignore',2,2],
    env:{...env,HOSTNAME:host,PORT:String(port),NEXT_PUBLIC_SUPABASE_URL:db.url,PERF_USAGE_FILE:usage}});
  for(let attempt=0;attempt<100;attempt++) {
    assert(app.exitCode===null && attempt<99,'isolated server failed to start');
    if (await fetch(base+'/login').then(r=>r.ok).catch(()=>false)) break;
    await delay(100);
  }
  // Loading these routes also exercises traced server dependencies. Credentials
  // are intentionally absent. No external upload, callback or VOD request.
  for (const [route,method,status] of [
    ['/KEWAY.png','GET',200],
    ['/api/wechat/component/status','GET',401],
    ['/api/uploads/cos','POST',401],
    ['/api/tencent/media-info','GET',401],
    ['/api/tencent/callback','POST',503],
  ]) {
    const res = await fetch(base+route, {method});
    await res.arrayBuffer();
    assert.equal(res.status,status,route);
  }
  if(scan || images || navigation){
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    report.chrome=browser.version();
    if(navigation) report.navigation=await navigation.measure({browser,base,db,token,samples,baseline:values['navigation-baseline'],
      other:jwt.sign({userId:course,username:'other',wechatAppId:'demo'},secret,{expiresIn:'1h'}),
      otherApp:jwt.sign({userId:owner,username:'second',wechatAppId:'other'},secret,{expiresIn:'1h'})});
    else if(scan) report.scanLogin=await scan.measure({browser,base,samples,baseline:values['scan-baseline']});
    else report.images=await images.measureImages({browser,db,base,token,samples,release,sources:imageSources,baseline:values['image-baseline']});
  }else await drive(base);
  app.kill('SIGTERM');
  await once(app,'exit');
  app = null;
  if(scan) scan.checkUpstream(report.scanLogin,JSON.parse(readFileSync(env.PERF_SCAN_FILE,'utf8')),values['scan-baseline']);
  report.nodeServer = JSON.parse(readFileSync(usage,'utf8'));
  report.fixtureErrors = db.counters.errors;
  assert.equal(report.fixtureErrors,0,'unexpected fixture request during UI checks');
  const json = JSON.stringify(report,null,2)+'\n';
  if (values.output) writeFileSync(values.output,json,{flag:'wx'});
  else process.stdout.write(json);
} finally {
  await browser?.close();
  if (app && app.exitCode===null) {
    app.kill('SIGTERM');
    await once(app,'exit');
  }
  if (db) await db.close();
  else await postgres?.close();
  rmSync(dir,{recursive:true,force:true});
}
