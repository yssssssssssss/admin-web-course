#!/usr/bin/env node
/**
 * 诊断「当前微信未绑定后台用户」扫码登录失败问题
 *
 * 它会:
 *   1. 从诊断日志里按追踪号取出本次扫码拿到的 unionid / openid
 *   2. 从 Supabase users 表里查出目标用户(默认按 wx_nickname='何老白')的记录
 *   3. 把两边的 unionid 精确比对: 是否相等 / 去空格后是否相等 / 长度差 / 隐藏字符
 *
 * 用法:
 *   node scripts/diagnose-wechat-unbound.js \
 *     [--trace=b06e57c93b8cf2e5] \
 *     [--nickname=何老白] \
 *     [--env=.env.local] \
 *     [--log=/tmp/admin-web-wechat-web-unbound.log] \
 *     [--unionid=<直接传扫码unionid,跳过读日志>]
 *
 * 在生产服务器上跑最准(那里有真实日志)。本地跑可以只验证库里的记录是否干净。
 */
import fs from 'node:fs';
import path from 'node:path';

// ---- 解析命令行参数 ----
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=(.*)$/);
    return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true];
  })
);

const TRACE = args.trace || 'b06e57c93b8cf2e5';
const NICKNAME = args.nickname || '何老白';
const ENV_FILE = args.env || '.env.local';
const LOG_PATH = args.log || process.env.WECHAT_WEB_DIAGNOSTIC_LOG || '/tmp/admin-web-wechat-web-unbound.log';
let SCAN_UNIONID = typeof args.unionid === 'string' ? args.unionid : null;

// ---- 极简 .env 加载(不依赖 dotenv) ----
function loadEnv(file) {
  const p = path.resolve(process.cwd(), file);
  if (!fs.existsSync(p)) {
    console.warn(`⚠️  env 文件不存在: ${p}`);
    return;
  }
  for (const raw of fs.readFileSync(p, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    // 注意: 这里有意 trim, 但下面比对 unionid 时用的是库里原始值
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

// 显示字符串里的隐藏字符(空格/换行/制表符等)
function showHidden(s) {
  if (s == null) return String(s);
  return JSON.stringify(s) + `  [len=${s.length}]`;
}
function charCodes(s) {
  if (s == null) return 'null';
  return Array.from(s).map((c) => c.charCodeAt(0)).join(',');
}

// ---- 从日志里按 trace 取 unionid ----
function readScanUnionidFromLog() {
  if (!fs.existsSync(LOG_PATH)) {
    console.warn(`⚠️  日志不存在: ${LOG_PATH} (本地通常没有, 需在运行后台服务的机器上跑, 或用 --unionid= 直接传值)`);
    return null;
  }
  const lines = fs.readFileSync(LOG_PATH, 'utf8').split('\n').filter(Boolean);
  for (const line of lines) {
    if (!line.includes(TRACE)) continue;
    try {
      const obj = JSON.parse(line);
      if (obj.traceId === TRACE) {
        console.log('\n📒 命中日志记录:');
        console.log('   time   :', obj.time);
        console.log('   appId  :', obj.appId, '   (网站应用 WECHAT_WEB_APPID)');
        console.log('   openid :', showHidden(obj.openid));
        console.log('   unionid:', showHidden(obj.unionid));
        console.log('   scope  :', obj.scope);
        return obj.unionid || null;
      }
    } catch {
      /* 跳过无法解析的行 */
    }
  }
  console.warn(`⚠️  日志里未找到追踪号 ${TRACE}`);
  return null;
}

async function main() {
  loadEnv(ENV_FILE);

  const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  console.log('='.repeat(70));
  console.log('微信扫码未绑定 诊断');
  console.log('='.repeat(70));
  console.log('env 文件 :', ENV_FILE);
  console.log('Supabase :', SUPABASE_URL || '(缺失)');
  console.log('追踪号   :', TRACE);
  console.log('目标昵称 :', NICKNAME);

  if (!SUPABASE_URL || !SERVICE_KEY) {
    console.error('\n❌ 缺少 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY, 请用 --env= 指定正确的 env 文件');
    process.exit(1);
  }

  // 1) 取扫码 unionid
  if (!SCAN_UNIONID) SCAN_UNIONID = readScanUnionidFromLog();

  // 2) 查库里的用户记录(后台扫码登录正是按 wechat_unionid 精确匹配)
  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: rows, error } = await supabase
    .from('users')
    .select('user_id, user_name, wx_nickname, phone, app_id, wechat_openid, wechat_unionid')
    .eq('wx_nickname', NICKNAME);

  if (error) {
    console.error('\n❌ 查询 users 失败:', error.message);
    process.exit(1);
  }
  if (!rows || rows.length === 0) {
    console.error(`\n❌ 没查到 wx_nickname='${NICKNAME}' 的记录`);
    process.exit(1);
  }

  console.log(`\n👤 找到 ${rows.length} 行 wx_nickname='${NICKNAME}' 的记录:`);
  rows.forEach((r, i) => {
    console.log(`\n  [${i}] user_id=${r.user_id}  app_id=${r.app_id}  phone=${r.phone || ''}`);
    console.log('      wechat_openid :', showHidden(r.wechat_openid));
    console.log('      wechat_unionid:', showHidden(r.wechat_unionid));
  });

  // 3) 模拟后台扫码的查询: .eq('wechat_unionid', SCAN_UNIONID)
  if (SCAN_UNIONID) {
    console.log('\n' + '-'.repeat(70));
    console.log('🔎 按扫码 unionid 精确匹配(模拟 callback 的查询):');
    console.log('   扫码 unionid:', showHidden(SCAN_UNIONID), ' charCodes=', charCodes(SCAN_UNIONID));

    const { data: hit, error: e2 } = await supabase
      .from('users')
      .select('user_id, wx_nickname')
      .eq('wechat_unionid', SCAN_UNIONID);
    if (e2) {
      console.error('   查询失败:', e2.message);
    } else if (hit && hit.length > 0) {
      console.log(`   ✅ 精确匹配到 ${hit.length} 行 → 理论上应能登录(若仍报错请查别的字段/重复行)`);
      hit.forEach((h) => console.log('      →', h.user_id, h.wx_nickname));
    } else {
      console.log('   ❌ 精确匹配 0 行 → 这就是「未绑定后台用户」的直接原因');
    }

    // 逐行比对, 区分"主体不同"和"空格/隐藏字符"
    console.log('\n📊 逐行比对(扫码 unionid vs 库里 unionid):');
    rows.forEach((r, i) => {
      const stored = r.wechat_unionid;
      const exact = stored === SCAN_UNIONID;
      const trimmed = (stored || '').trim() === SCAN_UNIONID.trim();
      console.log(`  [${i}] 精确相等=${exact}  去空格后相等=${trimmed}`);
      if (!exact && trimmed) {
        console.log('       ⚠️ 去掉空格就相等 → 原因2: 库里 unionid 含空格/隐藏字符, 需清洗 + callback 加 .trim()');
        console.log('       库里 charCodes:', charCodes(stored));
        console.log('       扫码 charCodes:', charCodes(SCAN_UNIONID));
      } else if (!exact && !trimmed && stored) {
        console.log('       ⚠️ 两串完全不同 → 原因1: 很可能网站应用与小程序不在同一微信开放平台账号下, unionid 不是同一套');
      }
    });
  } else {
    console.log('\nℹ️ 未拿到扫码 unionid(没读到日志, 也没传 --unionid)。');
    console.log('  请在后台服务器上执行:');
    console.log(`    grep ${TRACE} ${LOG_PATH}`);
    console.log('  取出其中的 unionid 后, 重新运行并加 --unionid=<该值> 即可完成比对。');
  }

  console.log('\n' + '='.repeat(70));
  console.log('完成');
}

main().catch((e) => {
  console.error('脚本异常:', e);
  process.exit(1);
});
