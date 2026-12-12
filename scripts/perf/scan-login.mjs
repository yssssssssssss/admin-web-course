import assert from 'node:assert/strict';

export function configure(env,file,owner) {
  env.PERF_SCAN_FILE=file;
  env.PERF_SCAN_USER=owner;
  for(let i=1;i<=5;i++){
    env['WECHAT_APPID_'+i]=i===1 ? 'demo' : 'demo'+i;
    env['WECHAT_SECRET_'+i]='fixture';
    env['MINIAPP_API_URL_'+i]='https://scan.invalid';
    env['MINIAPP_NAME_'+i]='Fixture '+i;
  }
}

export function checkUpstream(report,all,baseline){
  const counts=all.api;
  assert.equal(all.errors,0);
  if(!baseline){
    assert.equal(all.checks-counts.checks,2);
    assert.equal(all.codes-counts.codes,2);
    assert.deepEqual(all.tokens,counts.tokens);
  }
  const total=report.coldConcurrency+report.warmMs.length+report.mixedConcurrency;
  assert.equal(counts.errors,0);
  assert.equal(counts.scenes,total);
  assert.equal(counts.codes,total);
  assert.equal(counts.checks,2);
  assert.equal(Object.keys(counts.tokens).length,5);
  assert.equal(Object.values(counts.tokens).reduce((a,b)=>a+b,0),baseline ? total : 5);
  report.upstream=counts;
}

export async function measure({browser,base,samples,baseline}){
  const scenes=new Set();
  const qr=async appId=>{
    const res=await fetch(base+'/api/auth/wechat/qrcode?appId='+appId);
    const data=await res.json();
    assert.equal(res.status,200,data.error);
    assert.match(data.qrCodeImage,/^data:image\/png;base64,/);
    assert(!scenes.has(data.scene));
    scenes.add(data.scene);
    return data.scene;
  };
  const coldConcurrency=20,mixedConcurrency=20;
  const first=await Promise.all(Array.from({length:coldConcurrency},()=>qr('app1')));
  const warmMs=[];
  for(let i=0;i<samples;i++){
    const start=performance.now();
    await qr('app1');
    warmMs.push(Number((performance.now()-start).toFixed(2)));
  }
  const mixed=await Promise.all(Array.from({length:mixedConcurrency},(_,i)=>qr('app'+(1+i%5))));
  for(const [appId,scene,status] of [['app1',first[0],200],['app2',mixed[1],403]]){
    const res=await fetch(base+'/api/auth/wechat/status?'+new URLSearchParams({appId,scene}));
    assert.equal(res.status,status);
    assert.equal(res.headers.has('set-cookie'),status===200);
    if(status===200) {
      const data=await res.json();
      assert.equal(data.status,'success');
      assert.equal(data.user.username,'Test owner');
      assert.match(res.headers.get('set-cookie'),/admin_jwt=.*HttpOnly/);
    }
  }
  const ui=await checkPage(browser,base,baseline);
  if(!baseline) ui.session=await checkSession(browser,base);
  return {coldConcurrency,warmMs,mixedConcurrency,validatedSession:true,wrongAppRejected:true,ui};
}

// Use real browser requests, status route, database double and session cookie.
async function checkSession(browser,base){
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(7000);
  try{
    const status=[];
    page.on('response',response=>{
      if(new URL(response.url()).pathname==='/api/auth/wechat/status') status.push(response.status());
    });
    await page.goto(base+'/login');
    const selector=page.getByRole('combobox');
    await selector.selectOption('app2');
    await page.getByAltText('小程序码').evaluate(image=>image.decode());
    await page.getByText('用户所属小程序不匹配').waitFor();
    assert(!(await page.context().cookies()).some(c=>c.name==='admin_jwt'));
    await selector.selectOption('app1');
    await page.waitForURL(base+'/home');
    await page.getByRole('heading',{name:'官网参数配置'}).waitFor();
    assert((await page.context().cookies()).some(c=>c.name==='admin_jwt' && c.httpOnly));
    assert.deepEqual(status,[403,200]);
    return {status,redirected:true,httpOnly:true};
  }finally{await page.close();}
}

// Control upstream response time and document visibility independently of real
// wall-clock time. Only intercept the two login requests in this browser.
function installScanFixture(){
  const original=window.fetch;
  const state=window.scanFixture={pending:[],requests:[],issued:0,hidden:false,ttl:30,cancelledCodes:0};
  Object.defineProperties(document,{
    hidden:{get:()=>state.hidden},
    visibilityState:{get:()=>state.hidden?'hidden':'visible'},
  });
  state.hide=hidden=>{
    state.hidden=hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  state.answer=(body,status=200)=>{
    const entry=state.pending.shift();
    if(!entry) throw Error('No outstanding poll');
    entry.resolve(Response.json(body,{status}));
  };
  window.fetch=async (input,options)=>{
    const url=new URL(input.url??input,location.href);
    if(url.origin!==location.origin) throw Error('unexpected origin');
    const appId=url.searchParams.get('appId');
    if(url.pathname==='/api/auth/wechat/qrcode'){
      const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const scene='mock+'+(++state.issued)+'&code';
      if(state.holdCode){
        state.holdCode=false;
        await new Promise((resolve,reject)=>{
          state.releaseCode=resolve;
          options?.signal?.addEventListener('abort',()=>{
            state.cancelledCodes++;
            reject(new DOMException('Aborted','AbortError'));
          },{once:true});
        });
      }
      return Response.json({success:true,scene,expiresIn:state.ttl,appId,appName:appId,qrCodeImage:'data:image/png;base64,'+png});
    }
    if(url.pathname!=='/api/auth/wechat/status') return original(input,options);
    state.requests.push({appId,scene:url.searchParams.get('scene')});
    return new Promise((resolve,reject)=>{
      const entry={resolve};
      state.pending.push(entry);
      options?.signal?.addEventListener('abort',()=>{
        state.pending=state.pending.filter(item=>item!==entry);
        reject(new DOMException('Aborted','AbortError'));
      },{once:true});
    });
  };
}

async function checkPage(browser,base,baseline){
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  try{
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(installScanFixture);
    const start=Date.UTC(2026,0,1);
    await page.clock.install({time:start});
    await page.clock.pauseAt(start+1000);
    await page.goto(base+'/login');
    const selector=page.getByRole('combobox');
    await selector.selectOption('app1');
    await page.getByAltText('小程序码').waitFor();
    const run=ms=>page.clock.runFor(ms);
    const count=()=>page.evaluate(()=>window.scanFixture.requests.length);
    await run(8500);
    const slowPolls=await count();
    console.error('Requests with first poll held through 8.5s',slowPolls);
    assert.equal(slowPolls,baseline?4:1);
    await page.reload();
    await selector.selectOption('app2');
    await page.getByAltText('小程序码').waitFor();
    const hide=value=>page.evaluate(v=>window.scanFixture.hide(v),value);
    const answer=(body,status)=>page.evaluate(([b,s])=>window.scanFixture.answer(b,s),[body,status]);
    await hide(true);
    await run(12500);
    const hiddenPolls=await count();
    console.error('Requests during 12.5s hidden',hiddenPolls);
    assert.equal(hiddenPolls,baseline?6:0);
    await hide(false);
    await run(20);
    const resumePolls=await count()-hiddenPolls;
    assert.equal(resumePolls,baseline?0:1);
    const result={slowPolls,hiddenPolls,resumePolls};
    if(!baseline){
      await answer({status:'scanned'});
      await page.getByText('已扫码，请在手机上确认').waitFor();
      await hide(true);
      // A throttled tab may skip timer ticks entirely.
      await page.clock.fastForward(20000);
      await hide(false);
      await run(100);
      await page.getByText('二维码已过期').waitFor();
      assert.equal(await count(),1,'never poll a scene that expired while hidden');
      await page.getByRole('button',{name:'刷新二维码'}).click();
      const image=page.getByAltText('小程序码');
      await image.waitFor();
      await run(2100);
      await hide(true);
      await hide(false);
      await run(2200);
      assert.equal(await count(),2,'resume cannot duplicate a pending request');
      await answer({status:'expired'});
      await page.getByText('二维码已过期').waitFor();
      await run(5000);
      assert.equal(await count(),2,'a server-expired scene stops polling');
      result.hiddenExpiry=result.serverExpiry=result.refresh=true;

      await page.evaluate(()=>{window.scanFixture.holdCode=true;});
      await selector.selectOption('app3');
      await page.getByText('正在加载...',{exact:true}).waitFor();
      await selector.selectOption('app4');
      await image.waitFor();
      await page.evaluate(()=>window.scanFixture.releaseCode());
      assert.equal(await page.evaluate(()=>window.scanFixture.cancelledCodes),1,'cancel stale QR work');
      await run(2100);
      await selector.selectOption('app5');
      await image.waitFor();
      assert.equal(await page.evaluate(()=>window.scanFixture.pending.length),0,'abort previous app status');
      await run(2100);
      assert.deepEqual(await page.evaluate(()=>window.scanFixture.requests.slice(-2)),[
        {appId:'app4',scene:'mock+4&code'},{appId:'app5',scene:'mock+5&code'},
      ]);
      await page.getByRole('button',{name:'密码'}).click();
      await run(5000);
      assert.equal(await page.evaluate(()=>window.scanFixture.pending.length),0);
      assert.equal(await count(),4);
      result.appSwitch=result.passwordSwitch=result.sceneEncoding=true;
    }
    assert.deepEqual(errors,[]);
    return result;
  }finally{await page.close();}
}
