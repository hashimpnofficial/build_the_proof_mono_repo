import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
const rehearsal=JSON.parse(readFileSync('prisma/demo/.state/hosted/rehearsal.json','utf8'));
const url=new URL(rehearsal.databaseUrl);
if(url.hostname!=='127.0.0.1'||url.pathname!=='/build_proof_demo')throw Error('Only the disposable clone is allowed');
const code=`const {run}=await import('./prisma/demo/seed.ts');const {verify}=await import('./prisma/demo/verify.ts');const {prisma}=await import('./src/lib/prisma.ts');try{await run({stateNamespace:'rehearsal'});await verify({stateNamespace:'rehearsal'});}catch(err){console.error(err.message);process.exitCode=1}finally{await prisma.$disconnect();}`;
const result=spawnSync(process.execPath,['--import=tsx','--input-type=module','--eval',code],{env:{...process.env,NODE_ENV:'development',DATABASE_URL:rehearsal.databaseUrl,STORAGE_DRIVER:'local'},stdio:'inherit'});
if(result.status===0){const upgrade=JSON.parse(readFileSync('prisma/demo/.state/hosted/rehearsal-upgrade.json','utf8'));writeFileSync('prisma/demo/.state/hosted/rehearsal-seed.json',JSON.stringify({...upgrade,seedVerified:true,completedAt:new Date().toISOString()},null,2));}
process.exit(result.status??1);
