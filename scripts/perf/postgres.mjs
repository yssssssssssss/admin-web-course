import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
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
  const client = new Client(connection);
  const connect = async () => {
    const peer = new Client(connection);
    await peer.connect();
    return peer;
  };
  const close = async () => {
    await client.end();
    if (started) run('pg_ctl','-D',data,'-m','fast','-w','stop');
    rmSync(socket,{recursive:true,force:true});
  };
  try {
    run('initdb','-D',data,'--encoding=UTF8','--locale=C','-U','postgres','--auth-local=trust','--auth-host=reject');
    run('pg_ctl','-D',data,'-l',join(socket,'log'),'-o',`-k ${socket} -c listen_addresses=''`,'-w','start');
    started = true;
    await client.connect();
    return {connect,exec:sql=>client.query(sql),query:(sql,args)=>client.query(sql,args),close,
      version:run('postgres','--version').trim()};
  } catch (error) {
    await close();
    throw error;
  }
}
