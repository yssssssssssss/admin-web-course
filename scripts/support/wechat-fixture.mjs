import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {load} from './load.mjs';

export async function wechatFixture(listPage, commit) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'wechat-test-'));
  const file = path.join(dir,'state.json');
  const counts = {reads:0,writes:0,pages:0};
  const storage = {...fs,
    async readFile(...args){ counts.reads++; return fs.readFile(...args); },
    async writeFile(...args){ counts.writes++; return fs.writeFile(...args); },
  };
  const shared = {};
  const createStore = () => load('lib/wechat-component/store.ts',{'fs/promises':storage},
    {WECHAT_COMPONENT_STATE_FILE:file},{globalThis:shared},commit);
  const store = createStore();
  const api = load('lib/wechat-component/api.ts',{
    './config':{assertWechatComponentConfig:()=>({appId:'demo'})},'./store':store,
  },{}, {fetch: async (url,{body})=>{
    if (!url.includes('api_get_authorizer_list?')) throw Error('unexpected API');
    counts.pages++;
    return Response.json(await listPage(JSON.parse(body)));
  }},commit);
  async function reset(authorizers=[]) {
    await fs.writeFile(file,JSON.stringify({componentAccessToken:'local',
      componentAccessTokenExpiresAt:Date.now()+3600000,authorizers}));
    counts.reads=counts.writes=counts.pages=0;
  }
  await reset();
  return {api,store,createStore,storage,counts,reset,dir,file,
    read:async()=>JSON.parse(await fs.readFile(file,'utf8')),
    close:()=>fs.rm(dir,{recursive:true,force:true})};
}

export function listOf(n) {
  const list = Array.from({length:n},(_,i)=>({
    authorizer_appid:'app'+i, auth_time:1700000000, refresh_token:'fixture'+i,
  }));
  return ({offset,count})=>({total_count:n,list:list.slice(offset,offset+count)});
}
