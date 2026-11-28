const fs = require('fs');
const path = require('path');
function loadEnv(file){const p=path.resolve(process.cwd(),file);for(const raw of fs.readFileSync(p,'utf8').split('\n')){const l=raw.trim();if(!l||l.startsWith('#'))continue;const i=l.indexOf('=');if(i<0)continue;const k=l.slice(0,i).trim();let v=l.slice(i+1).trim();if(!(k in process.env))process.env[k]=v;}}
loadEnv('.env.local');
const { createClient } = require('@supabase/supabase-js');
const sb = createClient((process.env.NEXT_PUBLIC_SUPABASE_URL||'').trim(),(process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim(),{auth:{persistSession:false}});

(async()=>{
  // 拉所有用户的 app_id / 是否有 unionid（分页）
  let from=0, size=1000, all=[];
  while(true){
    const {data,error}=await sb.from('users').select('app_id,wechat_openid,wechat_unionid').range(from,from+size-1);
    if(error){console.error(error.message);process.exit(1);}
    all=all.concat(data||[]);
    if(!data||data.length<size)break;
    from+=size;
  }
  console.log('总用户行数:',all.length);

  // 按 app_id 统计：总数 / 有unionid数 / 有openid数
  const byApp={};
  for(const r of all){
    const a=r.app_id||'(null)';
    byApp[a]=byApp[a]||{total:0,uid:0,oid:0};
    byApp[a].total++;
    if(r.wechat_unionid)byApp[a].uid++;
    if(r.wechat_openid)byApp[a].oid++;
  }
  console.log('\napp_id 分布（总数 / 有unionid / 有openid / unionid覆盖率）:');
  Object.entries(byApp).sort((a,b)=>b[1].total-a[1].total).forEach(([a,s])=>{
    const pct=s.total?((s.uid/s.total)*100).toFixed(1):'0';
    console.log(`  ${a.padEnd(22)} total=${String(s.total).padStart(5)}  unionid=${String(s.uid).padStart(5)}  openid=${String(s.oid).padStart(5)}  unionid覆盖=${pct}%`);
  });

  // 全表 distinct unionid 数量
  const uids=new Set(all.map(r=>r.wechat_unionid).filter(Boolean));
  console.log('\n全表非空 unionid 去重数量:',uids.size);

  // 目标 unionid 是否出现、出现在哪些行
  const target='o3wPO6w6s75hmS9tT_42CpVUHa_U';
  const hit=all.filter(r=>r.wechat_unionid===target);
  console.log(`\n目标 unionid ${target} 出现 ${hit.length} 次`);
})();
