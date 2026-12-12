import assert from 'node:assert/strict';

// Whitelist both the procedure and its parameter order. Match PostgREST's
// named arguments and avoid interpolating values from HTTP into SQL.
const params={
  dashboard_cases:'actor page size',dashboard_activities:'actor page size published',
  move_activity:'actor id rank expected size',append_activity:'actor item',remove_activity:'actor id',
  dashboard_grants:'actor app course page size query',grant_snapshot:'actor app course student',
  change_grants:'actor app course student courses action start end expected',
  dashboard_home_versions:'actor',read_home_version:'actor id',
  write_home_version:'actor action id config note check expected',
};
export async function dashboardRequest(db,table,body,res,send) {
  const name=table.slice(4);
  if(!table.startsWith('rpc/') || !Object.hasOwn(params,name)) return false;
  const keys=params[name].split(' ').map(k=>'p_'+k);
  assert.deepEqual(Object.keys(body).sort(),[...keys].sort());
  const values=keys.map(k=>body[k] && !Array.isArray(body[k]) && typeof body[k]==='object' ? JSON.stringify(body[k]) : body[k]);
  try{
    const sql='select '+name+'('+keys.map((k,i)=>k+'=> $'+(i+1)).join(',')+') as value';
    send((await db.query(sql,values)).rows[0].value);
  }catch(error){
    if(!/^P040[349]$|^22/.test(error.code)) throw error;
    res.statusCode=400;
    send({code:error.code,message:error.message});
  }
  return true;
}

export const extra='00000000-0000-4000-8000-000000000003';
const student='00000000-0000-4000-8000-000000010001';
export async function seedDashboard(db,owner,course,n=1000){
  await db.exec('truncate cases,course_learning_progress,course_authorizations,course_chapters,users,courses,home_configs,home_config_versions');
  await db.query(`insert into courses(course_id,user_id,title,app_id) values($1,$2,'Fixture','demo'),($3,$2,'Other course','demo')`,[course,owner,extra]);
  await db.query(`insert into cases(id,target_user_id,title,content,content_html,status,is_pinned,created_at,tags,images,related_products)
    select md5(i::text)::uuid,$1,'Case '||i,repeat('文',256),repeat('h',1024),'published',false,
      '2025-01-01'::timestamptz+i*interval '1 second','["test"]','[]','[]' from generate_series(1,$2::int) i`,[owner,n]);
  await db.query(`insert into users(user_id,app_id,user_name,phone)
    select ('00000000-0000-4000-8000-'||lpad((10000+i)::text,12,'0'))::uuid,'demo',
      case when i=1 then '王小明' else 'Student '||i end,'137'||lpad(i::text,8,'0')
    from generate_series(1,$1::int) i`,[n]);
  await db.query(`insert into course_authorizations(course_id,user_id,created_at,status)
    select $1,user_id,'2025-01-01'::timestamptz+row_number() over(order by user_id)*interval '1 second',
    case when user_id=$2 then 'revoked' else 'active' end from users`,[course,student]);
  await db.query("insert into home_configs(id,user_id) values($1,$1)",[owner]);
  await db.query(`insert into home_config_versions(id,config_id,user_id,remark,hero,created_at)
    select md5(i::text)::uuid,$1,$1,'Version '||i,jsonb_build_object('description',repeat('H',6144),'titles',array['Hello '||i]),
    '2025-01-01'::timestamptz+i*interval '1 day' from generate_series(1,3) i`,[owner]);
  await db.exec("update home_configs set current_version=md5('3')::uuid; analyze users; analyze cases; analyze course_authorizations");
}

export async function checkDashboardConcurrency(db,owner,course){
  const a=await db.connect(),b=await db.connect();
  try{
    for(const client of [a,b]) await client.query("set role service_role; set statement_timeout='5s'");
    const race=async(first,second)=>{
      const results=await Promise.allSettled([first,second]);
      const failed=results.filter(r=>r.status==='rejected');
      assert.equal(failed.length,1);
      assert.equal(failed[0].reason.code,'P0409');
    };
    const versions=(await a.query("select grant_snapshot($1,'demo',$2,$3)->'versions' as v",[owner,course,student])).rows[0].v;
    const save=(client,targets,date)=>client.query("select change_grants($1,'demo',$2,$3,$4,'active',$5,null,$6)",
      [owner,course,student,targets,date,versions]);
    await race(save(a,[course,extra],'2025-01-01'),save(b,[extra,course],'2025-02-01'));
    const dates=(await a.query('select start_date::text from course_authorizations where user_id=$1',[student])).rows;
    assert.equal(dates.length,2);
    assert.equal(dates[0].start_date,dates[1].start_date);
    const current=(await a.query('select current_version from home_configs where user_id=$1',[owner])).rows[0].current_version;
    const home=client=>client.query("select write_home_version($1,'save',null,$2,null,true,$3)",[owner,{hero:{}},current]);
    await race(home(a),home(b));
    assert.equal((await a.query('select count(*)::int n from home_config_versions')).rows[0].n,3);
    const order=(await a.query('select dashboard_activities($1,1,20,false) as page',[owner])).rows[0].page;
    const move=(client,rank)=>client.query('select move_activity($1,$2,$3,$4,20)',[owner,order.data[0].id,rank,order.version]);
    await race(move(a,25),move(b,27));
    return {grantBatchConflict:true,homeSaveConflict:true,activityMoveConflict:true};
  }finally{
    await Promise.all([a.end(),b.end()]);
  }
}

export async function checkDashboardUI(page,base,course){
  page.setDefaultTimeout(10000);
  const button=(name)=>page.getByRole('button',{name,exact:true});
  const waitFor=path=>page.waitForResponse(r=>new URL(r.url()).pathname===path);
  const dialogs=dialog=>dialog.accept();
  page.on('dialog',dialogs);
  try{
    const list=base+'/api/courses/'+course+'/users';
    const edit=list+'/'+student+'/authorizations';
    assert.equal((await page.request.get(list+'?pageSize=51')).status(),400);
    const response=await page.request.get(edit);
    assert.match(response.headers()['cache-control'],/private, no-store/);
    const {versions}=await response.json();
    const grantBody={status:'active',courses:[course,extra],expected:versions};
    const invalid='00000000-0000-4000-8000-000000009999';
    assert.equal((await page.request.put(edit,{data:{...grantBody,courses:[course,extra,invalid]}})).status(),403);
    assert.deepEqual((await (await page.request.get(edit)).json()).versions,versions);
    assert.equal((await page.request.put(edit,{data:{...grantBody,expected:{[course]:'stale'}}})).status(),409);
    assert.equal((await page.request.put(edit,{data:{...grantBody,start_date:'2026-02-31'}})).status(),400);
    assert.equal((await page.request.get(base+'/api/cases/'+invalid)).status(),404);
    await page.goto(base+'/cases');
    await button('末页').click();
    await page.getByText('Case 1',{exact:true}).waitFor();
    assert.equal(await button('编辑').count(),5);
    const detail=page.waitForResponse(r=>/\/api\/cases\/[0-9a-f-]{36}$/.test(r.url()));
    await button('编辑').first().click();
    assert.equal((await (await detail).json()).data.content_html.length,1024);
    await page.getByRole('heading',{name:'案例详情'}).waitFor();

    await page.goto(base+'/course-authorization');
    await button('下一页').click();
    await page.getByText(/第 2 \/ 51 页/).waitFor();
    await page.getByPlaceholder('搜索姓名或手机号').fill('王小');
    await page.getByText('王小明',{exact:true}).waitFor();
    await button('授予权限').click();
    await page.getByRole('checkbox',{name:'Other course'}).check();
    const grant=waitFor('/api/courses/'+course+'/users/'+student+'/authorizations');
    await button('保存授权').click();
    assert.equal((await (await grant).json()).count,2);
    await button('移除权限').click();
    await button('授予权限').waitFor();

    await page.goto(base+'/home');
    const source=page.locator('select').filter({has:page.locator('option[value="activity"]')});
    await source.selectOption('activity');
    await page.getByRole('navigation',{name:'列表分页'}).getByRole('button',{name:'末页'}).click();
    await page.getByRole('option',{name:'A-500',exact:true}).waitFor({state:'attached'});
    const card=page.getByText('Version 1',{exact:true}).locator('..');
    await card.getByRole('button',{name:'预览',exact:true}).click();
    await button('退出预览').waitFor();
    assert(await card.getByRole('button',{name:'应用'}).isEnabled());
    await card.getByRole('button',{name:'应用'}).click();
    await card.getByText(/（当前）/).waitFor();
    assert(await card.getByRole('button',{name:'删除'}).isDisabled());
    await page.getByPlaceholder('备注（可选）').fill('UI snapshot');
    await button('创建版本').click();
    await page.getByText('UI snapshot',{exact:true}).waitFor();
    await button('知道了').click();
    const old=page.getByText('Version 2',{exact:true}).locator('..');
    await old.getByRole('button',{name:'删除'}).click();
    await page.getByText('Version 2',{exact:true}).waitFor({state:'detached'});
    return {invalidInputsRejected:true,caseLastPage:true,caseDetail:true,grantSearch:true,batchGrant:true,revoke:true,
      activityPicker:true,preview:true,apply:true,save:true,delete:true};
  }finally{
    page.off('dialog',dialogs);
  }
}

export async function checkActivityEditor(page,base) {
  const endpoint=base+'/api/activity/community';
  const calls=[];
  const writes=[];
  const release=Promise.withResolvers();
  const reads=async route=>{
    const id=route.request().url().split('/').pop();
    calls.push(id);
    if(id.endsWith('01')){
      await release.promise;
      return route.fulfill({json:{html:'<p>Previous</p>',delta:''}});
    }
    const delta=JSON.stringify({ops:[{insert:'Current\n'}]});
    return route.fulfill({json:{html:'<p>Current</p>',delta}});
  };
  await page.route(endpoint+'/*',reads);
  await page.route(endpoint,route=>{
    writes.push(route.request().postDataJSON());
    return route.fulfill({json:{success:true}});
  });
  try{
    await page.clock.install();
    await page.goto(base+'/community');
    const pick=n=>page.getByRole('heading',{name:'A-'+n,exact:true}).click();
    await Promise.all([page.waitForRequest(endpoint+'/*'),pick(1)]);
    await pick(2);
    const editor=page.locator('.ql-editor');
    await editor.getByText('Current',{exact:true}).waitFor();
    release.resolve();
    await page.waitForLoadState('networkidle');
    assert.equal(calls.length,2,'each selection loads its detail only once');
    assert.equal(await page.locator('.ql-toolbar').count(),1);
    assert.equal((await editor.innerText()).trim(),'Current');
    await editor.fill('Edited');
    const stored=page.waitForRequest(r=>r.url()===endpoint && r.method()==='POST');
    await page.getByTitle('手动保存活动详情').click();
    const payload=(await stored).postDataJSON();
    assert.equal(payload.activite_id,calls[1]);
    assert.match(payload.html,/Edited/);
    assert.match(payload.delta,/Edited/);
    await page.getByText(/上次保存/).waitFor();
    await editor.fill('Autosaved');
    await page.getByText(/自动保存：[56]\d秒/).waitFor();
    await Promise.all([page.waitForResponse(endpoint),page.clock.runFor(61000)]);
    assert.equal(writes.length,2);
    assert.equal(writes[1].activite_id,calls[1]);
    assert.match(writes[1].html,/Autosaved/);

    await editor.fill('Discarded after selecting a different activity');
    await page.getByText(/自动保存：[56]\d秒/).waitFor();
    await pick(1);
    await editor.getByText('Previous',{exact:true}).waitFor();
    await page.clock.runFor(61000);
    assert.equal(writes.length,2,'a pending timer must not save to the next activity');
    assert.equal(await page.locator('.ql-toolbar').count(),1);
    return {manual:true,autoSave:true,htmlFallback:true,cancelOnSwitch:true};
  }finally{
    release.resolve();
    await page.unroute(endpoint+'/*',reads);
    await page.unroute(endpoint);
  }
}
