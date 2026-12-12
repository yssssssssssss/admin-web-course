// Preloaded in the standalone benchmark child only. Never call WeChat, even
// for an unexpected request. The test database is served on loopback.
import {writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';

const rawFetch = globalThis.fetch;
const apps = new Map(Array.from({length:5}, (_,i) => ['app'+(i+1), process.env['WECHAT_APPID_'+(i+1)]]));
const issued = new Map();
const scenes = new Map();
const metrics = {tokens:{}, scenes:0, codes:0, checks:0, errors:0, tokenDelayMs:20};
const file = process.env.PERF_SCAN_FILE;
if (!file) throw Error('Missing isolated scan fixture');
process.once('SIGTERM', () => writeFileSync(file,JSON.stringify(metrics)));

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input.url ?? input);
  if (url.hostname==='127.0.0.1') return rawFetch(input,options);
  const invalid = () => {
    metrics.errors++;
    return Response.json({success:false,errcode:40013},{status:400});
  };
  const params = url.searchParams;
  if (url.origin === 'https://scan.invalid') {
    if (url.pathname === '/api/scan-login/create') {
      const {miniAppId,wechatAppId} = JSON.parse(options.body);
      if (apps.get(miniAppId)!==wechatAppId) return invalid();
      const scene = 's+'+(++metrics.scenes)+'&code';
      scenes.set(scene,wechatAppId);
      return Response.json({success:true,scene,expiresIn:300});
    }
    if (url.pathname === '/api/scan-login/status') {
      const app = apps.get(params.get('miniAppId'));
      if (!app || app!==params.get('wechatAppId') || scenes.get(params.get('scene'))!==app) return invalid();
      metrics.checks++;
      // Keep the fixed API workload separate from browser login checks.
      if(metrics.checks===2) metrics.api=structuredClone(metrics);
      return Response.json({success:true,status:'confirmed',user:{userId:process.env.PERF_SCAN_USER,appId:app}});
    }
  }
  if (url.origin !== 'https://api.weixin.qq.com') return invalid();
  if (url.pathname === '/cgi-bin/token') {
    const app = params.get('appid');
    if (![...apps.values()].includes(app) || params.get('secret')!=='fixture') return invalid();
    metrics.tokens[app] = (metrics.tokens[app] ?? 0)+1;
    const token = 't'+issued.size;
    issued.set(token,app);
    await delay(metrics.tokenDelayMs);
    return Response.json({access_token:token,expires_in:7200});
  }
  if (url.pathname === '/wxa/getwxacodeunlimit') {
    const {scene} = JSON.parse(options.body);
    if (!scenes.has(scene) || scenes.get(scene)!==issued.get(params.get('access_token'))) return invalid();
    metrics.codes++;
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    return new Response(Buffer.from(png,'base64'),{headers:{'content-type':'image/png'}});
  }
  return invalid();
};
