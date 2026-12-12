// Compare candidate indexes in a throwaway native cluster. No connection string
// or production data is read. The SQL below mirrors 008–010 before adding 011.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {localPostgres} from './postgres.mjs';
import {installProgress} from '../support/progress.mjs';
import {dashboardTables} from '../support/dashboard.mjs';

const db=await localPostgres(process.argv[2]);
const owner="'00000000-0000-4000-8000-000000000001'::uuid";
const course="'00000000-0000-4000-8000-000000000002'::uuid";
const order="(case when is_pinned then 0 when status='draft' then 1 else 2 end),coalesce(pinned_at,created_at) desc nulls last,created_at desc nulls last,id";
const indexes={
  cases:`cases(target_user_id,${order.replace('coalesce(pinned_at,created_at)','(coalesce(pinned_at,created_at))')})`,
  activities:'activities(user_id,sort_number,created_at desc,id)',
  grants:'course_authorizations(course_id,user_id,created_at desc nulls last,id desc)',
  versions:'home_config_versions(user_id,config_id,created_at desc nulls last,id desc)',
};
const writes={
  cases:`insert into cases(target_user_id,title,content,status,is_pinned,created_at)
    select ${owner},'case'||i,repeat('文',256),'published',false,now() from generate_series(1,500) i`,
  activities:`insert into activities(user_id,sort_number,title) select ${owner},i,'A'||i from generate_series(1,500) i`,
  grants:`insert into course_authorizations(course_id,user_id) select ${course},user_id from users limit 500`,
  versions:`insert into home_config_versions(user_id,config_id,hero) select user_id,id,'{}' from home_configs limit 500`,
};
const reads={
  casePage:`select id from cases where target_user_id=${owner} order by ${order} limit 10`,
  cases:`select dashboard_cases(${owner},1,10)`,
  casePage500:`select dashboard_cases(${owner},500,10)`,
  activityOrder:`select array_agg(id order by sort_number nulls last,created_at desc,id) from activities where user_id=${owner}`,
  activities:`select dashboard_activities(${owner},1,20,false)`,
  latest:`select distinct on(user_id) id,user_id,created_at from course_authorizations where course_id=${course}
    order by user_id,created_at desc nulls last,id desc`,
  grants:`select dashboard_grants(${owner},'demo',${course},1,20,'')`,
  chinese1:`select dashboard_grants(${owner},'demo',${course},1,20,'王')`,
  chinese2:`select dashboard_grants(${owner},'demo',${course},1,20,'王小')`,
  chinese3:`select dashboard_grants(${owner},'demo',${course},1,20,'王小明')`,
  phone:`select dashboard_grants(${owner},'demo',${course},1,20,'00999')`,
  versionLookup:`select id,created_at,remark from home_config_versions where user_id=${owner} order by created_at desc nulls last,id desc`,
  versions:`select dashboard_home_versions(${owner})`,
};
const count=20;
const report={database:db.version,repeats:count,insertsPerSample:500,indexes};
const notes=plan=>[plan['Node Type']+(plan['Index Name'] ? ' '+plan['Index Name'] : ''),...(plan.Plans??[]).flatMap(notes)];
async function profile(sql,write=false){
  const times=[];
  let first;
  for(let i=0;i<=count;i++){
    if(write) await db.exec('begin');
    const analysis=(await db.query('explain(analyze,buffers,format json,timing off) '+sql)).rows[0]['QUERY PLAN'][0];
    if(write) await db.exec('rollback');
    if(i===0) first={nodes:notes(analysis.Plan),blocks:analysis.Plan['Shared Hit Blocks']+analysis.Plan['Shared Read Blocks']};
    else times.push(analysis['Execution Time']);
  }
  times.sort((a,b)=>a-b);
  return {...first,p50:times[9],p95:times[18]};
}
try{
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls');
  await installProgress(db,'.');
  await dashboardTables(db);
  for(const file of ['008_dashboard_lists','009_course_grants','010_home_versions'])
    await db.exec(readFileSync('migration/sql/'+file+'.sql','utf8'));
  await db.exec(`
    insert into courses(course_id,user_id) values(${course},${owner});
    insert into users(user_id,user_name,app_id,phone)
      select md5(i::text)::uuid,case when i%100=0 then '王小明' else '学生' end||i,'demo','137'||lpad(i::text,8,'0')
      from generate_series(1,10000) i;
    insert into course_authorizations(course_id,user_id,created_at)
      select ${course},user_id,now()-k*interval '1 day' from users cross join generate_series(1,2) k;
    insert into cases(target_user_id,title,content,tags,status,is_pinned,created_at)
      select case when i<=10000 then ${owner} else md5(i::text)::uuid end,'case'||i,repeat('文',256),'["test"]',
        case when i%5=0 then 'draft' else 'published' end,i%70=0,now()-i*interval '1 second'
      from generate_series(1,50000) i;
    insert into activities(user_id,sort_number,title)
      select case when i<=2000 then ${owner} else md5(i::text)::uuid end,i,'A'||i from generate_series(1,20000) i;
    insert into home_configs(user_id) select case when i=1 then ${owner} else md5(i::text)::uuid end from generate_series(1,10000) i;
    create unique index home_owner_fixture on home_configs(user_id);
    insert into home_config_versions(user_id,config_id,hero)
      select user_id,id,jsonb_build_object('description',repeat('文',256)) from home_configs cross join generate_series(1,3);
  `);
  report.existing=(await db.query(`select indexdef from pg_indexes where schemaname='public'
    and tablename in ('cases','activities','users','course_authorizations','home_configs','home_config_versions')
    order by tablename,indexname`)).rows.map(r=>r.indexdef);
  for (const name of Object.keys(indexes)) assert(writes[name]);
  for(const mode of ['before','candidate','selected']) {
    if(mode==='selected'){
      for(const name of Object.keys(indexes)) await db.exec('drop index p09_'+name);
      await db.exec(readFileSync('migration/sql/011_dashboard_indexes.sql','utf8'));
    }
    if(mode==='candidate') for(const [name,definition] of Object.entries(indexes))
      await db.exec(`create index p09_${name} on ${definition}`);
    for(const table of ['users','home_configs','home_config_versions','course_authorizations','activities','cases'])
      await db.exec('vacuum analyze '+table);
    const group=report[mode]={reads:{},writes:{}};
    for(const [name,sql] of Object.entries(reads)) group.reads[name]=await profile(sql);
    for(const [name,sql] of Object.entries(writes)) group.writes[name]=await profile(sql,true);
  }
  console.log(JSON.stringify(report,null,2));
}finally{
  await db.close();
}
