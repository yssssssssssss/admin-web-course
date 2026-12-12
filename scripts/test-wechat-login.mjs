import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const loadDependency = createRequire(import.meta.url);
const { NextRequest } = loadDependency('next/server');
const root = fileURLToPath(new URL('../', import.meta.url));

function load(relative, stubs = {}, env = {}, globals = {}) {
  const filename = path.join(root, relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exported = { exports: {} };
  vm.runInNewContext(code, {
    module: exported, exports: exported.exports,
    require: id => Object.hasOwn(stubs, id) ? stubs[id] : loadDependency(id),
    process: { env }, console, Buffer, URL, URLSearchParams, AbortSignal, Error,
    ...globals,
  }, { filename });
  return exported.exports;
}

async function main() {
  const appId = 'wxa158d247e43d1426';
  let databaseUser = { user_id: 'fixture-user', user_name: 'Current name', app_id: appId };
  let databaseError = null;
  let queries = 0;
  let upstream = { status: 'confirmed', user: { userId: 'fixture-user', username: 'Stale name' } };
  const { GET } = load('src/app/api/auth/wechat/status/route.ts', {
    '@/lib/wechat': { checkLoginStatus: async () => upstream },
    '@/lib/jwt': { generateJwt: () => 'fixture-jwt' },
    '@/lib/session': { SESSION_COOKIE_NAME: 'admin_session', encodeSession: () => 'fixture-session' },
    '@/lib/miniapp-config': {
      getMiniAppConfig: () => ({ id: 'app4', name: '小圆子形象美学', appId, scanLoginApiUrl: 'https://fixture.invalid' }),
      hasScanLoginApiUrlConflict: () => true,
    },
    '@/lib/supabase': {
      getSupabaseServiceClient: () => ({ from: () => {
        queries++;
        return { select() { return this; }, eq() { return this; },
          async single() { return { data: databaseUser, error: databaseError }; },
          async maybeSingle() { return { data: databaseUser, error: databaseError }; },
        };
      } }),
    },
  });
  const request = () => GET(new NextRequest('https://fixture.invalid/api/auth/wechat/status?scene=fixture&appId=app4'));
  databaseUser = { ...databaseUser, app_id: 'wxb9529878ccf76673' };
  let response = await request();
  assert.equal(response.status, 403, 'missing upstream appId must not bypass database ownership');
  assert.equal(response.headers.has('set-cookie'), false);
  upstream.user.appId = appId;
  response = await request();
  assert.equal(response.status, 403, 'upstream appId must not override actual database ownership');
  databaseUser = { ...databaseUser, app_id: appId };
  delete upstream.user.appId;
  response = await request();
  assert.equal(response.status, 200, 'legacy response can be checked against database ownership');
  assert.equal((await response.json()).user.username, 'Current name');
  databaseUser = null;
  response = await request();
  assert.equal(response.status, 403);
  assert.equal(response.headers.has('set-cookie'), false);
  databaseError = { message: 'fixture database failure' };
  response = await request();
  assert.equal(response.status, 500);
  assert.equal(response.headers.has('set-cookie'), false);
  const before = queries;
  upstream = { status: 'pending' };
  response = await request();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  upstream = { status: 'success' };
  response = await request();
  assert.equal(response.headers.has('set-cookie'), false);
  assert.notEqual((await response.json()).status, 'success', 'no redirect without a validated session');
  databaseError = null;
  databaseUser = { user_id: 'fixture-user', user_name: 'Current name', app_id: appId };
  upstream = { status: 'confirmed', user: { userId: 'fixture-user' } };
  const controller = new AbortController();
  const stale = GET(new NextRequest('https://fixture.invalid/api/auth/wechat/status?scene=old&appId=app4',
    { signal: controller.signal }));
  controller.abort();
  assert.equal((await stale).headers.has('set-cookie'), false, 'cancelled requests cannot sign in');
  assert.equal(queries, before, 'pending polls do not query the database');

  const sample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const env = {};
  for (const line of sample.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2];
  }
  for (let i = 1; i <= 5; i++) {
    env[`WECHAT_APPID_${i}`] = `fixture-${i}`;
    env[`WECHAT_SECRET_${i}`] = 'fixture-secret';
    env[`MINIAPP_API_URL_${i}`] = 'https://test.ysssss.online:4002';
  }
  const config = load('src/lib/miniapp-config.ts', {}, env);
  for (const app of config.MINI_APPS) {
    assert.equal(app.scanLoginApiUrl, 'https://ootd.ysssss.online:4002', `${app.id} sample must use the verified scan backend`);
  }
  let calls = 0;
  const helpers = load('src/lib/wechat.ts', {}, {}, {
    fetch: async (url, options) => {
      calls++;
      assert.ok(options.signal, 'scan requests must have a timeout');
      assert.ok(url.includes('wechatAppId=') || options.body.includes('wechatAppId'));
      return Response.json(url.includes('/create')
        ? { success: true, scene: 'fixture-scene', expiresIn: 300 }
        : { success: true, status: 'pending' });
    },
  });
  const options = { meta: { miniAppId: 'app4', wechatAppId: appId }, allowLegacyFallback: false };
  assert.equal((await helpers.createLoginScene('https://fixture.invalid', options)).success, true);
  assert.equal((await helpers.checkLoginStatus('fixture-scene', 'https://fixture.invalid', options)).status, 'pending');
  assert.equal(calls, 2);
  const unavailable = load('src/lib/wechat.ts', {}, {}, {
    console: { error() {} },
    fetch: async () => { throw Object.assign(new Error('fixture timeout'), { name: 'TimeoutError' }); },
  });
  assert.match((await unavailable.createLoginScene('https://fixture.invalid', options)).error, /超时/);
  console.log('PASS: database ownership, legacy responses, failures, request timeouts and five scan backend settings');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
