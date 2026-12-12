import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnv(f){for(const raw of fs.readFileSync(path.resolve(process.cwd(),f),'utf8').split('\n')){const l=raw.trim();if(!l||l.startsWith('#'))continue;const i=l.indexOf('=');if(i<0)continue;const k=l.slice(0,i).trim();let v=l.slice(i+1).trim();if(!(k in process.env))process.env[k]=v;}}
loadEnv('.env.local');
const sb=createClient((process.env.NEXT_PUBLIC_SUPABASE_URL||'').trim(),(process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim(),{auth:{persistSession:false}});
(async()=>{
  // 最近 20 个 OOTD(wxc25...) 用户, 看 unionid 是否仍在写入
  const {data,error}=await sb.from('users')
    .select('user_id,create_time,last_login_at,wechat_openid,wechat_unionid')
    .eq('app_id','wxc25c4b7fee604384')
    .order('create_time',{ascending:false})
    .limit(20);
  if(error){console.error(error.message);process.exit(1);}
  console.log('最近 20 个 wxc25c4b7fee604384 用户(按注册时间倒序):');
  console.log('create_time'.padEnd(26),'unionid?', 'openid?');
  data.forEach(r=>{
    console.log(String(r.create_time||'').padEnd(26), r.wechat_unionid?'有':'无 ', '   ', r.wechat_openid?'有':'无');
  });
  const withU=data.filter(r=>r.wechat_unionid).length;
  console.log(`\n最近20个里有 unionid 的: ${withU}/20`);
  // 看最新一个有 unionid 的注册时间
  const latestU=data.find(r=>r.wechat_unionid);
  if(latestU)console.log('最近一条带 unionid 的注册时间:',latestU.create_time);
})();
