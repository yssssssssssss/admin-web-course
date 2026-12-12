import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {load} from './support/load.mjs';

const host = 'media.example.test';
const media = 'https://'+host+'/file-123/video.mp4';
const env = {TENCENT_VOD_DOWNLOAD_HOST:host,TENCENT_VOD_DOWNLOAD_KEY:'fixture00'};
function request(query, {login=true,allowed=true,url=media,config=env}={}) {
  const {GET} = load('app/api/download/route.ts',{
    '@/lib/server-session':{getSessionUser:async()=>login ? {userId:'teacher'} : null},
    '@/lib/vod-access':{mediaAccess:async id => allowed && id==='123'
      ? {courseId:'course'} : {error:new Response(null,{status:404})}},
    '@/lib/supabase':{getSupabaseServiceClient:()=>({from:()=>({
      select(){return this;},eq(field,value){this.match=value===media;return this;},
      not(){return this;},limit(){return {data:this.match ? [{vod_file_id:'123'}] : []};},
    })})},
    '@/lib/tencent-transcode-task':{describeVodMedia:async()=>({
      MediaInfoSet:[{FileId:'123',BasicInfo:{MediaUrl:url}}]})},
  },config,{URLSearchParams});
  return GET(new Request('http://localhost/api/download?'+new URLSearchParams(query)));
}
test('downloads require login, media ownership and a configured trusted MP4 source',async()=>{
  const query={fileId:'123'};
  assert.equal((await request(query,{login:false})).status,401);
  assert.equal((await request(query,{allowed:false})).status,404);
  assert.equal((await request(query,{config:{}})).status,503);
  assert.equal((await request({url:'https://unknown.example/video.mp4'})).status,404);
  assert.equal((await request({url:media},{url:media.replace('video','other')})).status,404);
  for(const url of ['https://other.example/file-123/video.mp4',media.replace('https:', 'http:'),media+'.m3u8']) {
    assert.equal((await request(query,{url})).status,404);
  }
});
test('registered legacy URL and file ID issue private 5 minute redirects',async()=>{
  for(const query of [{url:media},{fileId:'123'}]) {
    const before=Math.floor(Date.now()/1000);
    const r=await request(query);
    assert.equal(r.status,302);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const u=new URL(r.headers.get('location'));
    assert.equal(u.origin+u.pathname,media);
    const {t,us,sign}=Object.fromEntries(u.searchParams);
    assert.ok(parseInt(t,16)>=before+300 && parseInt(t,16)<=Math.floor(Date.now()/1000)+300);
    assert.equal(sign,createHash('md5').update('fixture00/file-123/'+t+us).digest('hex'));
  }
});
