import {spawnSync} from 'node:child_process';
import {mkdirSync,openSync,closeSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
const u=new URL(process.env.DATABASE_URL??'');
if(!['127.0.0.1','localhost'].includes(u.hostname)||u.pathname!=='/build_proof_demo'||process.env.NODE_ENV==='production')throw Error('Dedicated local demo only');
const dir=path.resolve('.backups',`local-demo-${new Date().toISOString().replaceAll(':','-')}`);mkdirSync(dir,{recursive:true});
const file=path.join(dir,'before-upgrade.dump'),fd=openSync(file,'wx',0o600);
const connection={PGHOST:'host.docker.internal',PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:u.pathname.slice(1),PGCONNECT_TIMEOUT:'10'};
let result;try{result=spawnSync('docker',['run','--rm',...Object.keys(connection).flatMap(key=>['--env',key]),'postgres:17-alpine','pg_dump','--format=custom','--no-owner','--no-acl'],{env:{...process.env,...connection},stdio:['ignore',fd,'pipe'],encoding:'utf8'})}finally{closeSync(fd)}
if(result.status!==0)throw Error(result.stderr||'Local backup failed');
const bytes=readFileSync(file);if(bytes.subarray(0,5).toString()!=='PGDMP')throw Error('Invalid local archive');
const manifest=readFileSync('prisma/demo/.state/manifest.json');writeFileSync(path.join(dir,'seed-manifest.json'),manifest);
const metadata={file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),createdAt:new Date().toISOString()};
writeFileSync(path.join(dir,'metadata.json'),JSON.stringify(metadata,null,2));writeFileSync('prisma/demo/.state/local-upgrade-backup.json',JSON.stringify(metadata,null,2));console.log(JSON.stringify(metadata,null,2));
