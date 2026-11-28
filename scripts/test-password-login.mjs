import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const session = {
  SESSION_COOKIE_NAME: 'admin_session',
  encodeSession: user => Buffer.from(JSON.stringify(user)).toString('base64url'),
};

const source = fs.readFileSync(new URL('../src/app/api/auth/login/route.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function makeLogin(rows, onLookup = () => null) {
  const passwordModule = { exports: {} };
  const passwordSource = fs.readFileSync(new URL('../src/lib/password.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(passwordSource, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText,
    {module: passwordModule, exports: passwordModule.exports, require, Buffer});
  const stubs = {
    '@/lib/password': passwordModule.exports,
    '@/lib/session': session,
    '@/lib/jwt': { generateJwt: user => user.userId, JWT_COOKIE_NAME: 'admin_jwt' },
    '@/lib/miniapp-config': { MINI_APPS: [
      { id: 'app1', appId: 'wx-one', name: '甲' },
      { id: 'app2', appId: 'wx-two', name: '乙' },
    ] },
    '@/lib/supabase': { getSupabaseServiceClient: () => ({
      from: () => ({ select: () => ({ eq: (field, value) => ({
        abortSignal: () => onLookup() ?? { status: 200, data: rows.filter(user => user[field] === value) },
      }) }) }),
    }) },
  };
  const mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: id => stubs[id] ?? require(id), console, URL, AbortSignal, setTimeout, process: {env: {}} });
  return (password, params = {}) => mod.exports.POST(new Request('http://localhost/api/auth/login', { method: 'POST', body: JSON.stringify({ username: 'test', password, ...params }) }));
}

const account = (id, app, password) => ({ user_id: id, app_id: app, user_name: 'test', user_code: password });
test('同名账号只列出密码匹配的小程序，选择后签发对应会话', async () => {
  const login = makeLogin([account('a', 'wx-one', 'shared'), account('b', 'wx-two', 'shared'), account('c', 'wx-three', 'other')]);
  const first = await login('shared');
  assert.equal(first.status, 200);
  assert.equal(first.headers.has('set-cookie'), false);
  const { choices, requiresAppSelection, token } = await first.json();
  assert.equal(requiresAppSelection, true);
  assert.equal(token, undefined);
  assert.deepEqual(choices.sort((a, b) => a.id.localeCompare(b.id)), [{ id: 'wx-one', name: '甲' }, { id: 'wx-two', name: '乙' }]);
  const second = await login('shared', { appId: 'wx-two' });
  const { user } = await second.json();
  assert.deepEqual([user.userId, user.miniAppId, user.wechatAppId, user.miniAppName], ['b', 'app2', 'wx-two', '乙']);
  assert.equal(second.cookies.get('admin_jwt').value, 'b');
  assert.equal(second.cookies.get('admin_session')?.value || '', '');
  for (const [password, params] of [['wrong', {}], ['wrong', { appId: 'wx-one' }], ['shared', { appId: 'wx-three' }]]) {
    const denied = await login(password, params);
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.has('set-cookie'), false);
    assert.deepEqual(await denied.json(), { error: '账号或密码错误' });
  }
  assert.equal((await (await login('other')).json()).user.userId, 'c');
});

test('历史未绑定账号仍可登录，同一归属的多个匹配账号不能被误选', async () => {
  const legacy = account('legacy', null, 'shared');
  const single = await makeLogin([legacy])('shared');
  assert.equal((await single.json()).user.userId, 'legacy');
  const login = makeLogin([legacy, account('a', 'wx-one', 'shared'), account('b', 'wx-one', 'shared')]);
  assert.equal((await (await login('shared')).json()).choices.length, 2);
  assert.equal((await (await login('shared', { appId: '' })).json()).user.userId, 'legacy');
  const ambiguous = await login('shared', { appId: 'wx-one' });
  assert.equal(ambiguous.status, 409);
  assert.equal(ambiguous.headers.has('set-cookie'), false);
});

test('账号服务短暂断连时重新读取，恢复后仍显示小程序选择', async () => {
  let calls = 0;
  const rows = [account('a', 'wx-one', 'shared'), account('b', 'wx-two', 'shared')];
  const login = makeLogin(rows, () => ++calls === 1 ? { status: 0, error: { code: '', details: 'ECONNRESET' } } : null);
  const response = await login('shared');
  assert.equal(calls, 2);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).choices.length, 2);
  assert.equal(response.headers.has('set-cookie'), false);
});

test('持续的网关错误在一次重试后返回 503，数据库查询错误不重试', async () => {
  for (const [status, expectedCalls, expectedStatus] of [[502, 2, 503], [400, 1, 500]]) {
    let calls = 0;
    const login = makeLogin([], () => {
      calls++;
      return { status, error: { code: 'fixture' } };
    });
    const response = await login('shared');
    assert.equal(calls, expectedCalls);
    assert.equal(response.status, expectedStatus);
    assert.match((await response.json()).error, /查询编号 [a-f0-9]{8}/);
    assert.equal(response.headers.has('set-cookie'), false);
  }
});
