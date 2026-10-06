// Read-only application-schema backup before the explicitly requested demo seed.
// Credentials pass through the environment and never appear in command arguments.
import {mkdir, open, writeFile, stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const url=new URL(process.env.DATABASE_URL??'');
if(url.hostname!=='aws-0-ap-south-1.pooler.supabase.com'||url.pathname!=='/postgres'||process.argv[2]!=='--authorized-demo-seed')throw Error('Explicit hosted demo seed target required');
const dir=path.join(root,'.backups',new Date().toISOString().replaceAll(':','-'));
await mkdir(dir,{recursive:true});
const file=path.join(dir,'application-before-demo.dump');
const handle=await open(file,'wx',0o600);
try{
 const connection={PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:url.pathname.slice(1),PGSSLMODE:'require'};
 const code=await new Promise((resolve,reject)=>{const child=spawn('docker',['run','--rm',...Object.keys(connection).flatMap(key=>['--env',key]),'postgres:17-alpine','pg_dump','--format=custom','--schema=public','--schema=legacy','--no-owner','--no-acl'],{env:{...process.env,...connection},stdio:['ignore',handle.fd,'pipe']});child.stderr.on('data',bytes=>process.stderr.write(String(bytes).replaceAll(process.env.DATABASE_URL,'[redacted]')));child.on('error',reject);child.on('close',resolve)});
 if(code!==0)throw Error('Read-only backup failed');
}finally{await handle.close()}
const bytes=readFileSync(file);if(bytes.length<1024||bytes.subarray(0,5).toString()!=='PGDMP')throw Error('Invalid backup archive');
const metadata={file,bytes:(await stat(file)).size,sha256:createHash('sha256').update(bytes).digest('hex'),createdAt:new Date().toISOString(),targetFingerprint:createHash('sha256').update(`${url.hostname}:${url.port}${url.pathname}:${url.username}`).digest('hex').slice(0,16),schemas:['public','legacy'],note:'Current application state only; does not recover pre-incident data'};
await writeFile(path.join(dir,'metadata.json'),JSON.stringify(metadata,null,2));
await mkdir(path.join(root,'prisma/demo/.state/hosted'),{recursive:true});
await writeFile(path.join(root,'prisma/demo/.state/hosted/backup.json'),JSON.stringify(metadata,null,2));
console.log(JSON.stringify(metadata,null,2));
