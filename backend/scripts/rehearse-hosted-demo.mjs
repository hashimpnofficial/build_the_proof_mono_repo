import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,openSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),state=path.join(root,'prisma/demo/.state/hosted');
const backup=JSON.parse(readFileSync(path.join(state,'backup.json'),'utf8'));
if(createHash('sha256').update(readFileSync(backup.file)).digest('hex')!==backup.sha256)throw Error('Backup checksum mismatch');
function command(binary,args,options={}){const result=spawnSync(binary,args,{cwd:root,encoding:'utf8',...options});if(result.status!==0)throw Error(`${binary} failed: ${result.stderr??result.error??''}`);return result.stdout?.trim()??'';}
const id=process.argv.includes('--resume')?JSON.parse(readFileSync(path.join(state,'rehearsal.json'),'utf8')).containerId:command('docker',['run','--rm','-d','-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD=rehearsal-only','-e','POSTGRES_DB=build_proof_demo','postgres:17-alpine']);
const port=command('docker',['port',id,'5432/tcp']).split(':').at(-1);
const databaseUrl=`postgresql://postgres:rehearsal-only@127.0.0.1:${port}/build_proof_demo`;
writeFileSync(path.join(state,'rehearsal.json'),JSON.stringify({containerId:id,databaseUrl,backupSha256:backup.sha256,targetFingerprint:backup.targetFingerprint},null,2));
let ready=false;for(let n=0;n<60;n++){if(spawnSync('docker',['exec',id,'pg_isready','-U','postgres','-d','build_proof_demo'],{stdio:'ignore'}).status===0){ready=true;break}await new Promise(resolve=>setTimeout(resolve,500))}if(!ready)throw Error('Disposable database did not start');
command('docker',['exec',id,'psql','-U','postgres','-d','build_proof_demo','-v','ON_ERROR_STOP=1','-c','CREATE EXTENSION IF NOT EXISTS pg_trgm;']);
const listFd=openSync(backup.file,'r');let list;try{list=command('docker',['exec','-i',id,'pg_restore','--list'],{stdio:[listFd,'pipe','pipe']}).split('\n').filter(line=>!line.includes(' SCHEMA - public ')).join('\n')}finally{closeSync(listFd)}
command('docker',['exec','-i',id,'sh','-c','cat > /tmp/restore.list'],{input:list});
const fd=openSync(backup.file,'r');try{command('docker',['exec','-i',id,'pg_restore','-U','postgres','-d','build_proof_demo','--use-list=/tmp/restore.list','--no-owner','--no-acl','--exit-on-error','--single-transaction'],{stdio:[fd,'pipe','pipe']})}finally{closeSync(fd)}
command('docker',['exec',id,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c','CREATE DATABASE shadow;']);
const baseline=path.join(state,'baseline');mkdirSync(baseline,{recursive:true});cpSync(path.join(root,'prisma/migrations/migration_lock.toml'),path.join(baseline,'migration_lock.toml'));
for(const name of readdirSync(path.join(root,'prisma/migrations')).filter(name=>name<'20261001'&&name!=='migration_lock.toml'))cpSync(path.join(root,'prisma/migrations',name),path.join(baseline,name),{recursive:true});
const diff=command(process.execPath,['node_modules/prisma/build/index.js','migrate','diff','--from-schema-datasource','prisma/schema.prisma','--to-migrations',baseline,'--shadow-database-url',databaseUrl.replace('/build_proof_demo','/shadow'),'--script'],{env:{...process.env,DATABASE_URL:databaseUrl}});
writeFileSync(path.join(state,'baseline-drift.sql'),diff);
console.log(JSON.stringify({restored:true,containerId:id,port,baselineDiff:path.join(state,'baseline-drift.sql')},null,2));
