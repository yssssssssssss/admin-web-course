import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server.js';
import {load} from './support/load.mjs';

// Exercise the real QR route and config. Only time and upstream HTTP are simulated.
function login({token, image, expiresIn = 300} = {}) {
  let now = 1_800_000_000_000;
  const env = {};
  for (const [index, app] of ['alpha', 'beta', 'alpha'].entries()) {
    env['WECHAT_APPID_' + (index+1)] = app;
    env['WECHAT_SECRET_' + (index+1)] = 'fixture';
    env['MINIAPP_API_URL_' + (index+1)] = 'https://scan.invalid';
  }
  const tokens = [], codes = [], scenes = [];
  const fetch = async (input, options) => {
    const url = new URL(input);
    assert(options.signal);
    if (url.origin === 'https://scan.invalid' && url.pathname === '/api/scan-login/create') {
      const {miniAppId, wechatAppId} = JSON.parse(options.body);
      const scene = miniAppId + '-' + scenes.length;
      scenes.push({scene, wechatAppId});
      return Response.json({success: true, scene, expiresIn});
    }
    assert.equal(url.origin, 'https://api.weixin.qq.com');
    if (url.pathname === '/cgi-bin/token') {
      const app = url.searchParams.get('appid');
      tokens.push(app);
      const n = tokens.length;
      return await token?.(n, app) ?? Response.json({access_token: app + '-' + n, expires_in: 7200});
    }
    assert.equal(url.pathname, '/wxa/getwxacodeunlimit');
    const {scene} = JSON.parse(options.body);
    const access = url.searchParams.get('access_token');
    const code = {scene, access};
    codes.push(code);
    return await image?.(code) ?? new Response('image-' + scene, {headers: {'Content-Type': 'image/png'}});
  };
  const globals = {fetch, AbortSignal, URLSearchParams, Date: class extends Date {static now() {return now;}}};
  const wechat = load('lib/wechat.ts', {}, env, globals);
  const config = load('lib/miniapp-config.ts', {}, env);
  const {GET} = load('app/api/auth/wechat/qrcode/route.ts', {
    '@/lib/wechat': wechat, '@/lib/miniapp-config': config,
  }, env, globals);
  const qr = async (app = 'app1', signal) => {
    const response = await GET(new NextRequest('https://admin.invalid/api/auth/wechat/qrcode?appId=' + app, {signal}));
    return {status: response.status, data: await response.json(), cache: response.headers.get('cache-control')};
  };
  return {qr, tokens, codes, scenes, advance(ms) {now += ms;}};
}

test('concurrent QR requests reuse only the real AppID token and keep each scene distinct', async () => {
  const {qr, tokens, scenes, codes} = login();
  const apps = ['app1', 'app2', 'app3', 'app2', 'app1'];
  const results = await Promise.all(apps.map(app => qr(app)));
  results.push(await qr('app1'));
  assert(results.every(r => r.status === 200 && r.data.success));
  assert.equal(new Set(results.map(r => r.data.qrCodeImage)).size, 6);
  assert.equal(new Set(scenes.map(s => s.scene)).size, 6);
  assert.equal(codes.length, 6);
  for (const code of codes) {
    const owner = scenes.find(s => s.scene === code.scene).wechatAppId;
    assert(code.access.startsWith(owner + '-'));
  }
  assert.deepEqual(tokens.sort(), ['alpha', 'beta']);
});

test('late failures from an old token cannot evict a fresh one or recreate a scene', async () => {
  const slow = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const {qr, tokens, scenes, codes} = login({image: async ({scene, access}) => {
    if (access !== 'alpha-1') return;
    if (scene === 'app1-0') {
      entered.resolve();
      await slow.promise;
    }
    return Response.json({errcode: 42001, errmsg: 'expired'});
  }});
  const first = qr();
  await entered.promise;
  const others = await Promise.all([qr(), qr(), qr()]);
  slow.resolve();
  const results = [...others, await first];
  assert(results.every(r => r.status === 200));
  assert.equal(tokens.length, 2);
  assert.equal(scenes.length, 4);
  assert.equal(codes.filter(c => c.access === 'alpha-2').length, 4);
  assert.deepEqual(codes.filter(c => c.scene === 'app1-0').map(c => c.access), ['alpha-1', 'alpha-2']);
});

test('a failed shared token refresh exposes only a code and permits the next attempt', async () => {
  const {qr, tokens, codes} = login({token: n => {
    if (n === 1) return Response.json({errcode: 40001, errmsg: 'sensitive upstream diagnostic'});
  }});
  const results = await Promise.all([qr(), qr()]);
  assert(results.every(r => r.status === 500 && /Token.*40001/.test(r.data.error)));
  assert(!JSON.stringify(results).includes('sensitive upstream diagnostic'));
  assert.equal(tokens.length, 1);
  assert.equal(codes.length, 0);
  assert.equal((await qr()).status, 200);
  assert.equal(tokens.length, 2);
});

test('short response lifetimes refresh early, unknown lifetimes are never reused', async () => {
  const {qr, advance, tokens} = login({token: n =>
    Response.json({access_token: 'test-' + n, expires_in: n === 1 ? '20' : undefined})});
  assert.equal((await qr()).status, 200);
  advance(17_999);
  await qr();
  assert.equal(tokens.length, 1);
  advance(1);
  await Promise.all([qr(), qr()]);
  assert.equal(tokens.length, 2);
  await qr();
  assert.equal(tokens.length, 3);
});

test('limit token rejection to one retry, discard twice-rejected credentials, keep other apps valid', async () => {
  const {qr, codes, tokens} = login({image: ({access}) => {
    if (access === 'alpha-1') return Response.json({errcode: '40014'});
    if (access === 'alpha-2') return Response.json({errcode: 40001});
    if (access === 'beta-4') return Response.json({errcode: 41030});
  }});
  assert.equal((await qr()).status, 500);
  assert.equal(codes.length, 2);
  assert.equal((await qr()).status, 200);
  assert.equal((await qr('app2')).status, 500);
  assert.equal((await qr('app2')).status, 500);
  assert.equal((await qr()).status, 200);
  assert.deepEqual(tokens, ['alpha', 'alpha', 'alpha', 'beta']);
  assert.deepEqual(codes.map(c => c.access), ['alpha-1','alpha-2','alpha-3','beta-4','beta-4','alpha-3']);
});

test('invalid credentials, HTTP failures and transport errors cannot poison the next token', async () => {
  const {qr, tokens, codes} = login({token: n => {
    if (n === 1) return Response.json({access_token: '   '});
    if (n === 2) return Response.json({access_token: 'unusable', expires_in: 7200}, {status: 503});
    if (n === 3) throw new Error('sensitive request path');
  }});
  for (let i=0; i<3; i++) {
    const res = await qr();
    assert.equal(res.status, 500);
    assert(!res.data.error.includes('sensitive'));
  }
  assert.equal((await qr()).status, 200);
  assert.equal(tokens.length, 4);
  assert.equal(codes.length, 1);
});

test('QR generation spends the scene lifetime and cannot extend an expired login attempt', async () => {
  let duration = 6000;
  const fixture = login({expiresIn: '20', image: () => { fixture.advance(duration); }});
  const first = await fixture.qr();
  assert.equal(first.data.expiresIn, 14);
  assert.match(first.cache, /no-store/);
  duration = 20500;
  const late = await fixture.qr();
  assert.equal(late.status, 410);
  assert(!late.data.qrCodeImage);
  const expired = login({expiresIn: '0'});
  assert.equal((await expired.qr()).status, 410);
  assert.equal(expired.codes.length, 0);
});

test('expired status over HTTP 410 is terminal and never falls back to another query', async () => {
  const calls = [];
  const api = load('lib/wechat.ts', {}, {}, {AbortSignal, URLSearchParams, fetch: async (url, init) => {
    calls.push({url, cache: init.cache});
    return Response.json({success: false, status: 'expired'}, {status: 410});
  }});
  const result = await api.checkLoginStatus('abc+&', 'https://scan.invalid', {meta: {miniAppId: 'app1'}});
  assert.equal(result.status, 'expired');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cache, 'no-store');
  assert.equal(new URL(calls[0].url).searchParams.get('scene'), 'abc+&');
});

test('switching apps during a shared refresh skips only the abandoned QR image', async () => {
  const controller = new AbortController();
  const gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const {qr, tokens, codes} = login({token: async () => {
    entered.resolve();
    await gate.promise;
  }});
  const abandoned = qr('app1', controller.signal);
  const active = qr('app3');
  await entered.promise;
  controller.abort();
  gate.resolve();
  const [old, current] = await Promise.all([abandoned, active]);
  assert.equal(current.status, 200);
  assert(!old.data.qrCodeImage);
  assert.deepEqual(tokens, ['alpha']);
  assert.deepEqual(codes.map(code => code.scene), [current.data.scene]);
});
