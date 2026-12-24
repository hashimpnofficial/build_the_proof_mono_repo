import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, openSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..'), backend=resolve(root,'backend'), cache=resolve(root,'.cache','qa-runtime');
mkdirSync(cache,{recursive:true});
const task=process.argv[2]??'start',container=process.env.QA_CONTAINER??'buildproof-qa-20261007';
if(!/^buildproof-qa-[a-z0-9-]+$/.test(container))throw Error('Invalid QA container name');
const env={...process.env};
for(const line of readFileSync(resolve(backend,'.env.demo'),'utf8').split(/\r?\n/)){const m=line.match(/^([A-Z_]+)=(.*)$/);if(m)env[m[1]]=m[2];}
Object.assign(env,{DATABASE_URL:'postgresql://build_proof:build_proof@127.0.0.1:5454/build_proof_demo',NODE_ENV:'development',PORT:'4000',LOCAL_DEMO:'1',STORAGE_DRIVER:'local',LOCAL_STORAGE_DIR:resolve(cache,'storage'),SENTRY_DSN:'',EMAIL_SENDER:'console',CONVERTER_URL:'http://127.0.0.1:8080'});
delete env.SENTRY_DSN;
if(new URL(env.DATABASE_URL).hostname!=='127.0.0.1'||new URL(env.DATABASE_URL).port!=='5454')throw Error('Only the isolated QA database is allowed');
function run(binary,args,cwd=backend){const result=spawnSync(binary,args,{cwd,env,stdio:'inherit',windowsHide:true});if(result.status!==0)throw Error(`${binary} failed`);}
if(task==='prepare'){
  const exists=spawnSync('docker',['inspect',container],{stdio:'ignore',windowsHide:true}).status===0;
  if(!exists)run('docker',['run','--name',container,'-e','POSTGRES_USER=build_proof','-e','POSTGRES_PASSWORD=build_proof','-e','POSTGRES_DB=build_proof_demo','-p','127.0.0.1:5454:5432','-d','postgres:16-alpine']);
  else run('docker',['start',container]);
  // Ask over TCP: on first start Postgres runs a temporary socket-only server, then restarts.
  let ready=false;for(let n=0;n<60;n++){if(spawnSync('docker',['exec',container,'pg_isready','-h','127.0.0.1','-U','build_proof'],{stdio:'ignore',windowsHide:true}).status===0){ready=true;break;}await new Promise(done=>setTimeout(done,500));}if(!ready)throw Error('QA Postgres did not become ready');
  run(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy']);
  run(process.execPath,['node_modules/tsx/dist/cli.mjs',resolve(root,'qa/seed.ts')]);
}else if(task==='start'){
  const child=spawn(process.execPath,['node_modules/tsx/dist/cli.mjs','src/index.ts'],{cwd:backend,env,detached:true,windowsHide:true,stdio:['ignore',openSync(resolve(cache,'backend.log'),'a'),openSync(resolve(cache,'backend-error.log'),'a')]});child.unref();writeFileSync(resolve(cache,'process.json'),JSON.stringify({pid:child.pid,container}));console.log('QA API started on port 4000 with isolated database and storage.');
}else if(task==='check')run(process.execPath,['node_modules/tsx/dist/cli.mjs','prisma/demo/check-api.ts']);
else throw Error('Usage: node qa/runtime.mjs prepare|start|check');
