import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import sharp from 'sharp';

const prefix='/images/p10/';

// Replace only the landing page's hard-coded content in the exported Git tree.
// Both versions request the same local files through a real standalone server.
export function useLocalSources(dir){
  let hero=0,avatar=0,product=0;
  for(const file of ['page.tsx','page.module.css']){
    const path=join(dir,'src/app',file);
    const code=readFileSync(path,'utf8')
      .replace(/https:\/\/2\.z\.wiki\/[^"']+\.jpg/g,()=>prefix+'hero-'+(++hero)+'.jpg')
      .replace(/https:\/\/classroom-1312406422\.cos\.ap-guangzhou\.myqcloud\.com\/avatars\/[^"']+\.jpg/g,
        ()=>prefix+'avatar-'+(++avatar)+'.jpg')
      .replace(/https:\/\/classroom-1312406422\.cos\.ap-guangzhou\.myqcloud\.com\/home\/slides\/[^"']+\.png/g,
        ()=>prefix+'product-'+(++product)+'.jpg');
    writeFileSync(path,code);
  }
  assert.deepEqual([hero,avatar,product],[1,6,4]);
}

// Reproducible resolution target. Texture and fine lines make quality loss
// visible. Use unique paths so one image cannot satisfy the whole page.
export async function createImages(release){
  const dir=join(release,'public',prefix);
  mkdirSync(dir,{recursive:true});
  const sizes={hero:[1280,1920,1],avatar:[800,800,6],product:[1200,1500,4],feed:[1120,1600,30]};
  const result={};
  for(const [type,[width,height,count]] of Object.entries(sizes)){
    const raw=Buffer.alloc(width*height*3);
    let seed=457;
    for(let y=0,i=0;y<height;y++){
      for(let x=0;x<width;x++){
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        const grain=(seed>>>27)-16;
        const stripe=((x>>5)+(y>>5))%2 ? 38 : 0;
        raw[i++]=55+Math.floor(x*100/width)+grain+stripe;
        raw[i++]=45+Math.floor(y*130/height)+grain+stripe;
        raw[i++]=110+Math.floor(38*Math.sin((x+y)/15))+grain+stripe;
      }
    }
    const bytes=await sharp(raw,{raw:{width,height,channels:3}}).jpeg({quality:86}).toBuffer();
    result[type]={width,height,bytes:bytes.length,count};
    for(let i=1;i<=count;i++) writeFileSync(join(dir,type+'-'+i+'.jpg'),bytes);
  }
  return result;
}

// Count off-DOM Image.src assignments separately from network transfers.
// Chrome's Resource Timing transferSize is zero for a reused browser response.
function observe(){
  performance.setResourceTimingBufferSize(2000);
  const state=window.imageMetrics={helpers:0,lcp:0,cls:0};
  let opened;
  document.addEventListener('click',event=>{
    if(event.target.closest('h1,h2,h3,h4,h5,h6')?.textContent.trim()==='Fixture') opened=performance.now();
  },true);
  document.addEventListener('load',event=>{
    const img=event.target;
    if(!opened || !(img instanceof HTMLImageElement) || !img.closest('[data-type=feed]')) return;
    if(img.getBoundingClientRect().top>=innerHeight) return;
    state.firstRowImageMs ??= Math.round(performance.now()-opened);
  },true);
  const source=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  const helpers=new WeakSet();
  window.Image=new Proxy(window.Image,{construct(target,args){
    const image=Reflect.construct(target,args);
    helpers.add(image);
    return image;
  }});
  Object.defineProperty(HTMLImageElement.prototype,'src',{...source,set(value){
    if(helpers.has(this) && value.includes('/images/p10/')) state.helpers++;
    source.set.call(this,value);
  }});
  new PerformanceObserver(list=>{
    for(const e of list.getEntries()){
      state.lcp=e.startTime;
      state.heroLcp=!!e.url?.includes('/images/p10/hero-');
    }
  }).observe({type:'largest-contentful-paint',buffered:true});
  let start=-Infinity,last=-Infinity,score=0;
  new PerformanceObserver(list=>{
    for(const e of list.getEntries()){
      if(e.hadRecentInput) continue;
      if(e.startTime-last>=1000 || e.startTime-start>=5000){start=e.startTime;score=0;}
      last=e.startTime;
      score+=e.value;
      state.cls=Math.max(state.cls,score);
    }
  }).observe({type:'layout-shift',buffered:true});
}

async function snapshot(page){
  // Allow IntersectionObserver and the next paint to run before looking for
  // quiet time. Avoid networkidle, which includes unrelated app requests.
  await page.evaluate(async()=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame(); await frame();
  });
  await page.waitForFunction(()=>{
    const images=performance.getEntriesByType('resource').filter(e=>decodeURIComponent(e.name).includes('/images/p10/'));
    const last=images.reduce((v,e)=>Math.max(v,e.responseEnd),0);
    return performance.now()-last>100 && [...document.images].every(img=>{
      const rect=img.getBoundingClientRect();
      if(img.loading!=='lazy') return img.complete;
      return rect.bottom<=0 || rect.top>=innerHeight || rect.left>=innerWidth || img.complete;
    });
  });
  return page.evaluate(()=>{
    const entries=performance.getEntriesByType('resource').filter(e=>decodeURIComponent(e.name).includes('/images/p10/'));
    const downloads=entries.filter(e=>e.transferSize>0);
    return {
      ...window.imageMetrics,
      lcp:Math.round(window.imageMetrics.lcp),
      cls:Number(window.imageMetrics.cls.toFixed(5)),
      downloads:downloads.length,
      originals:downloads.filter(e=>new URL(e.name).pathname.startsWith('/images/p10/')).length,
      body:downloads.reduce((sum,e)=>sum+e.encodedBodySize,0),
      transfer:downloads.reduce((sum,e)=>sum+e.transferSize,0),
    };
  });
}

// Compare the pixels actually returned to Chrome with the same local original
// downsampled directly to its on-screen physical size. Never request originals
// just for comparison during measured page views.
function qualityCheck(page,release) {
  const responses=new Map();
  const records={};
  page.on('response',response=>{
    if(response.request().resourceType()==='image') responses.set(response.url(),response);
  });
  const check=async (name,image)=>{
    const {url,width,height}=await image.evaluate(img=>({
      url:img.currentSrc,width:Math.round(img.clientWidth*devicePixelRatio),height:Math.round(img.clientHeight*devicePixelRatio),
    }));
    if(name==='avatar') assert.equal(width,height,'the student avatar should stay square');
    const response=responses.get(url);
    assert(response,'missing response for '+name);
    const bytes=await response.body();
    const source=new URL(url).searchParams.get('url');
    assert.match(source,/^\/images\/p10\/[a-z]+-\d+\.jpg$/);
    const ref=readFileSync(join(release,'public',source));
    const info=await sharp(bytes).metadata();
    assert(info.width>=width && info.height>=height,`${name} is upscaled at ${width}x${height}`);
    const pixels=data=>sharp(data).resize(width,height,{fit:'cover'}).removeAlpha().raw().toBuffer();
    const expected=await pixels(ref),actual=await pixels(bytes);
    assert.equal(actual.length,expected.length);
    let sum=0;
    for(let i=0;i<actual.length;i++) sum+=(actual[i]-expected[i])**2;
    records[name]={display:[width,height],file:[info.width,info.height],format:response.headers()['content-type'],bytes:bytes.length,
      psnrDb:sum===0 ? 'identical' : Number((10*Math.log10(255*255*actual.length/sum)).toFixed(2))};
  };
  return {records,check};
}

const visible=img=>img.evaluate(el=>el.complete && el.naturalWidth>0);
async function feed(page,base,check){
  await page.goto(base+'/feeds');
  const title=page.getByRole('heading',{name:'Fixture',exact:true});
  await title.waitFor();
  const collapsed=await snapshot(page);
  await title.click();
  const rows=page.locator('[data-type=feed]');
  await rows.nth(29).waitFor();
  await rows.first().locator('img').waitFor();
  const expanded=await snapshot(page);
  expanded.firstPriority=await rows.first().locator('img').evaluate(image=>image.fetchPriority);
  assert(await visible(rows.first().locator('img')),await rows.first().locator('img').evaluate(el=>el.outerHTML));
  await check?.('feed',rows.first().locator('img'));
  await rows.last().scrollIntoViewIfNeeded();
  const last=rows.last().locator('img');
  await last.waitFor();
  const scrolled=await snapshot(page);
  assert(await visible(last));
  // Also visit every row. A jump to the end alone could mistake skipped
  // content for smaller files. Use enough overlap to traverse both layouts.
  for(let i=26;i>=0;i-=3){
    await rows.nth(i).evaluate(async row=>{
      row.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
  }
  await rows.last().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-type=feed] img')]
    .filter(image=>image.complete && image.naturalWidth>0).length===30);
  const allRows=await snapshot(page);
  await last.click();
  const large=page.getByAltText('预览图',{exact:true});
  await large.waitFor();
  await large.evaluate(img=>img.decode());
  const preview=await snapshot(page);
  assert.equal(await large.evaluate(img=>new URL(img.currentSrc).pathname),prefix+'feed-30.jpg');
  assert.equal(await large.evaluate(img=>img.naturalWidth),1120);
  return {collapsed,expanded,scrolled,allRows,preview};
}

async function landing(page,base,check){
  await page.goto(base+'/');
  await page.waitForFunction(()=>window.imageMetrics.heroLcp &&
    performance.getEntriesByType('resource').some(r=>r.name.includes('hero-1.jpg')));
  const initial=await snapshot(page);
  const avatar=page.getByAltText('小圆子',{exact:true});
  await page.getByRole('heading',{name:'优秀案例'}).scrollIntoViewIfNeeded();
  await avatar.waitFor();
  const students=await snapshot(page);
  assert(await visible(avatar),await avatar.evaluate(img=>img.currentSrc));
  await check?.('student',avatar);
  const stories=page.getByRole('heading',{name:'王牌产品'});
  await stories.scrollIntoViewIfNeeded();
  const product=page.locator('img[alt^="功能"]').first();
  await product.waitFor();
  const products=await snapshot(page);
  assert(await visible(product));
  await check?.('product',product);
  return {initial,students,products};
}

async function dashboardImages(page,base,check) {
  await page.goto(base+'/course-authorization');
  const cover=page.getByAltText('Fixture 封面');
  await cover.waitFor();
  const avatar=page.getByAltText('Student 21',{exact:true});
  await avatar.waitFor();
  const grants=await snapshot(page);
  assert(await visible(cover) && await visible(avatar));
  assert.equal(grants.originals,0,'cover and student avatar must request thumbnails');
  await check('cover',cover);
  await check('avatar',avatar);
  await page.goto(base+'/cases');
  const author=page.locator('tbody tr img').first();
  await author.waitFor();
  const cases=await snapshot(page);
  assert(await visible(author));
  assert.equal(cases.originals,0,'case authors use thumbnails');
  await check('author',author);
  return {grants,cases};
}

// Isolated checks only, outside timing. Intercept every external URL and
// optimizer request so this test never connects to a bucket or CDN.
async function checkFallbacks(page,base,db,release) {
  const host='https://classroom-1312406422.cos.ap-guangzhou.myqcloud.com';
  const normal=host+'/example.jpg';
  const signed=host+'/signed.jpg?q-signature=fixture&expires=123';
  const missing='https://example.invalid/unavailable.png';
  const modified=host+'/small.png?imageMogr2/thumbnail/128x128';
  const animated=host+'/original.gif';
  await db.configure.imageLinks([normal,signed,missing,modified,animated]);
  const originals=[],thumbs=[];
  await page.setViewportSize({width:1366,height:1200});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===base && url.pathname==='/_next/image'){
      thumbs.push(url.searchParams.get('url'));
      return route.fulfill({status:404,body:''});
    }
    if(url.origin===base) return route.continue();
    originals.push(url.href);
    return url.href===missing ? route.fulfill({status:404,body:''})
      : route.fulfill({path:join(release,'public',prefix,'avatar-1.jpg'),contentType:'image/jpeg'});
  });
  await page.goto(base+'/feeds');
  await page.getByRole('heading',{name:'Fixture',exact:true}).click();
  const items=page.locator('[data-type=feed]');
  await items.nth(2).getByText('加载失败').waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-type=feed] img')].filter(i=>i.naturalWidth).length===4);
  assert.deepEqual(thumbs,[normal]);
  assert.deepEqual(originals.sort(),[normal,signed,missing,modified,animated].sort());
  assert.equal(await items.first().locator('img').getAttribute('src'),normal);
  assert.equal(await items.nth(1).locator('img').getAttribute('src'),signed);
  await items.nth(1).getByRole('button',{name:'F-2',exact:true}).press('Enter');
  const preview=page.getByAltText('预览图');
  await preview.waitFor();
  assert.equal(await preview.getAttribute('src'),signed);
  return {optimizerFallback:true,failedPlaceholder:true,signedUrlPreserved:true,transformPreserved:true,
    animatedUrlPreserved:true,keyboardPreview:true};
}

export async function measureImages({browser,db,base,token,samples,sources,release,baseline}){
  await db.configure.images();
  const data=[];
  for(let i=0;i<=samples;i++){
    const context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1,serviceWorkers:'block'});
    try{
      await context.addCookies([{name:'admin_jwt',value:token,url:base}]);
      await context.addInitScript(observe);
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      const failures=[];
      page.on('pageerror',e=>failures.push(e.message));
      page.on('requestfailed',r=>{if(r.resourceType()==='image') console.error('image failed',r.url(),r.failure());});
      page.on('response',r=>{if(r.request().resourceType()==='image' && !r.ok()) failures.push(r.url());});
      const result={...await landing(page,base),...await feed(page,base)};
      assert.deepEqual(failures,[]);
      if(!i) console.error('First run',result);
      if(!baseline) {
        assert.equal(result.initial.downloads,1,'only the hero should download on entry');
        assert.equal(result.initial.heroLcp,true);
        assert.equal(result.products.originals,1,'avatars and product cards use thumbnails');
        assert.equal(result.collapsed.downloads,0);
        assert.equal(result.expanded.firstPriority,'high');
        assert.equal(result.expanded.helpers,0,'the list must use one image loader');
        assert.equal(result.expanded.originals,0,'no full-size image on expand');
        assert(result.expanded.downloads>0 && result.expanded.downloads<30);
        assert(result.scrolled.downloads>result.expanded.downloads);
        assert.equal(result.scrolled.originals,0);
        assert.equal(result.allRows.downloads,30);
        assert.equal(result.allRows.originals,0);
        assert.equal(result.preview.originals,1,'opening a preview downloads just that original');
      }
      data.push(result);
    }finally{await context.close();}
  }
  const report={sources,first:data.shift(),samples:data};
  if(!baseline){
    await db.configure.imageDashboard();
    const checks=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:2});
    try{
      await checks.addCookies([{name:'admin_jwt',value:token,url:base}]);
      await checks.addInitScript(observe);
      const page=await checks.newPage();
      page.setDefaultTimeout(10000);
      const quality=qualityCheck(page,release);
      report.dashboard=await dashboardImages(page,base,quality.check);
      await feed(page,base,quality.check);
      await page.setViewportSize({width:390,height:844});
      report.mobile=await landing(page,base,quality.check);
      report.quality2x=quality.records;
      console.error('2x pixel checks',quality.records);
      // Resizing the landing page can start product image requests. Keep
      // them out of the Feed test's exact request and fallback assertions.
      await page.close();
      const fallbackPage=await checks.newPage();
      fallbackPage.setDefaultTimeout(10000);
      report.fallbacks=await checkFallbacks(fallbackPage,base,db,release);
      const noScript=await browser.newPage({javaScriptEnabled:false});
      try {
        await noScript.goto(base+'/');
        const student=noScript.locator('img[alt="小圆子"]');
        assert.equal(await student.count(),1,'public images must remain accessible without hydration');
        await student.scrollIntoViewIfNeeded();
        await student.evaluate(img=>img.decode());
        assert(await visible(student));
        report.noScript=true;
      } finally {await noScript.close();}
    }finally{await checks.close();}
  }
  return report;
}
