import {execFileSync} from 'node:child_process';
import {chmodSync, cpSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

// Optional native PostgreSQL benchmark. Always create a new cluster in a private
// directory, without TCP listeners or a connection to a configured database.
export async function localPostgres(bin) {
  const {Client} = createRequire(import.meta.url)('pg');
  const socket = mkdtempSync('/tmp/learning-pg-');
  const data = join(socket,'db');
  const run = (name,...args) => execFileSync(resolve(bin,name),args,{
    env:{PATH:process.env.PATH,LANG:'C',HOME:socket},encoding:'utf8',
  });
  let started = false;
  const connection = {host:socket,port:5432,user:'postgres',database:'postgres',ssl:false};
  let client;
  const connect = async () => {
    const peer = new Client(connection);
    await peer.connect();
    return peer;
  };
  const start = async () => {
    try {
      run('pg_ctl','-D',data,'-l',join(socket,'log'),'-o',`-k ${socket} -c listen_addresses=''`,'-w','start');
    } catch(error) {
      console.error(readFileSync(join(socket,'log'),'utf8').split('\n').slice(-5).join('\n'));
      throw error;
    }
    started = true;
    client = await connect();
  };
  const stop = async () => {
    await client?.end();
    client = undefined;
    if (started) run('pg_ctl','-D',data,'-m','fast','-w','stop');
    started = false;
  };
  const close = async () => {
    await stop();
    rmSync(socket,{recursive:true,force:true});
  };
  // Only copy a stopped, disposable cluster. No caller-supplied data paths.
  const backup = join(socket,'before');
  const snapshot = async () => {
    await stop();
    cpSync(data,backup,{recursive:true,force:false,errorOnExist:true});
    await start();
  };
  const restore = async () => {
    await stop();
    rmSync(data,{recursive:true});
    cpSync(backup,data,{recursive:true});
    chmodSync(data,0o700);
    await start();
  };
  try {
    run('initdb','-D',data,'--encoding=UTF8','--locale=C','-U','postgres','--auth-local=trust','--auth-host=reject');
    await start();
    return {connect,exec:sql=>client.query(sql),query:(sql,args)=>client.query(sql,args),close,
      socket,snapshot,restore,restart:async()=>{await stop();await start();},
      version:run('postgres','--version').trim()};
  } catch (error) {
    await close();
    throw error;
  }
}
