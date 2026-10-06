import 'express-async-errors';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import { Router } from 'express';
import { startTestDatabase, stopTestDatabase } from '../tests/fixtures/test-db.js';
import type { StorageService } from '../src/lib/storage/storage.service.js';

// No supplied DATABASE_URL is ever used: this harness owns its container.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://blocked:blocked@127.0.0.1:1/blocked';
process.env.LOG_LEVEL = 'error';
const seconds = Number(process.env.BENCHMARK_SECONDS ?? 900);
const rate = Number(process.env.BENCHMARK_RPS ?? 50);
if (!Number.isInteger(seconds) || seconds < 10 || seconds > 3600 || !Number.isInteger(rate) || rate < 1 || rate > 200) throw new Error('Invalid benchmark duration/rate');
const db = await startTestDatabase();
process.env.DATABASE_URL = db.databaseUrl;
let server: ReturnType<import('express').Express['listen']> | undefined;
const { prisma } = await import('../src/lib/prisma.js');
try {
  const [identity] = await prisma.$queryRaw<{name:string}[]>`SELECT current_database() AS name`;
  if (identity?.name !== new URL(db.databaseUrl).pathname.slice(1)) throw new Error('Wrong benchmark database');
  await prisma.$executeRaw`INSERT INTO users (id,email,"displayName",role,status,"updatedAt")
    SELECT md5('benchmark-user-'||i)::uuid::text,'builder-'||i||'@benchmark.invalid','Builder '||i,'BUILDER','ACTIVE',CURRENT_TIMESTAMP FROM generate_series(1,10000) i`;
  await prisma.$executeRaw`INSERT INTO builder_profiles (id,"userId",username,headline,visibility,"updatedAt")
    SELECT md5('benchmark-profile-'||i)::uuid::text,md5('benchmark-user-'||i)::uuid::text,'builder-'||i,'Software developer','PUBLIC',CURRENT_TIMESTAMP FROM generate_series(1,10000) i`;
  await prisma.$executeRaw`INSERT INTO proofs (id,"ownerId",slug,title,summary,description,status,visibility,tools,"updatedAt","publishedAt")
    SELECT md5('benchmark-proof-'||i)::uuid::text,md5('benchmark-user-'||((i-1)%10000+1))::uuid::text,'project-'||i,'Project '||i,'Portfolio project','Developer portfolio evidence','PUBLISHED','PUBLIC',ARRAY['TypeScript'],CURRENT_TIMESTAMP,CURRENT_TIMESTAMP-(i||' seconds')::interval FROM generate_series(1,100000) i`;
  await prisma.$executeRaw`ANALYZE`;
  const user=await prisma.user.create({data:{email:'recruiter@benchmark.invalid',displayName:'Benchmark recruiter',role:'COMPANY_USER',credential:{create:{passwordHash:null}}}});
  const company=await prisma.company.create({data:{slug:'benchmark-company',legalName:'Benchmark',displayName:'Benchmark',members:{create:{userId:user.id,role:'OWNER'}}}});
  const session=await prisma.authSession.create({data:{userId:user.id,expiresAt:new Date(Date.now()+7200000)}});
  const {signAccessToken}=await import('../src/lib/jwt.js');
  const secret=randomUUID()+randomUUID();
  const token=signAccessToken({sub:user.id,role:user.role,tv:0,sid:session.id},secret,7200);
  const {findAuthState}=await import('../src/modules/auth/session.repository.js');
  const {createServer}=await import('../src/server.js');
  const {createWorkspaceRoutes}=await import('../src/modules/workspace/workspace.routes.js');
  const {createFileService}=await import('../src/modules/file/file.service.js');
  const {createLogger}=await import('../src/lib/logger.js');
  const {loadEnv}=await import('../src/config/env.js');
  const {createPrismaCheckDb}=await import('../src/health/check-db.js');
  const {talentPage}=await import('../src/modules/workspace/talent.repository.js');
  const {me}=await import('../src/modules/auth/auth.service.js');
  const {toMeDto}=await import('../src/modules/auth/auth.mapper.js');
  const env=loadEnv({NODE_ENV:'test',DATABASE_URL:db.databaseUrl,JWT_ACCESS_SECRET:secret,JWT_REFRESH_SECRET:randomUUID(),RATE_LIMIT_MAX:'1000000'});
  const databaseErrors:Record<string,number>={};
  const logger=createLogger({level:'warn'},new Writable({write(chunk,_e,cb){
    try{const event=JSON.parse(String(chunk));if(event.err){const code=String(event.err.code??event.err.type??'unknown');databaseErrors[code]=(databaseErrors[code]??0)+1;}}catch{/* Only structured error codes enter the report. */}
    cb();
  }}));
  const storage={createSignedReadUrl:async()=>{throw new Error('This dataset contains no uploaded files');}} as unknown as StorageService;
  const routes=Router();routes.use(createWorkspaceRoutes(createFileService({storage,bucket:'benchmark',publicUrlTtlSeconds:3600,privateUrlTtlSeconds:300})));
  routes.get('/auth/me',async(req,res)=>res.json({data:toMeDto(await me(req.auth!.userId))}));
  const app=createServer({env,logger,checkDb:createPrismaCheckDb(prisma),getAuthState:findAuthState,routes});
  server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server!.once('listening',resolve));
  const address=server.address();if(!address||typeof address==='string')throw new Error('No benchmark listener');
  const base=`http://127.0.0.1:${address.port}/api/v1`;
  const paths=[`/companies/${company.id}/talent?limit=20`,`/companies/${company.id}/talent?limit=20&q=Project`,'/auth/me',`/companies/${company.id}/dashboard-summary`];
  let explainQuery='',explainParams='[]';
  prisma.$on('query',event=>{if(event.query.includes('WITH proof_stats')){explainQuery=event.query;explainParams=event.params;}});
  await talentPage(company.id,{q:'',skill:'',category:'',role:'',location:'',minYears:0,sort:'publishedAt',saved:'false',limit:20});
  const explainDefault=await prisma.$queryRawUnsafe('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+explainQuery,...JSON.parse(explainParams) as unknown[]);
  await talentPage(company.id,{q:'Project',skill:'',category:'',role:'',location:'',minYears:0,sort:'publishedAt',saved:'false',limit:20});
  const explainSearch=await prisma.$queryRawUnsafe('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+explainQuery,...JSON.parse(explainParams) as unknown[]);
  const explain={default:explainDefault,search:explainSearch};
  const stats=paths.map(path=>({path:path.replace(company.id,':companyId'),samples:[] as number[],errors:0,statuses:{} as Record<number,number>}));
  const active=new Set<Promise<void>>();let sent=0,dropped=0;
  let nextProgress=60000;
  const start=performance.now();
  console.log(`Benchmark: 10,000 builders / 100,000 proofs, ${rate} requests/s for ${seconds}s; disposable PostgreSQL only.`);
  await new Promise<void>(resolve=>{
    const timer=setInterval(()=>{
      const elapsed=performance.now()-start;
      if(elapsed>=nextProgress){
        console.log(JSON.stringify({elapsedSeconds:Math.round(elapsed/1000),sent,dropped,pending:active.size,errors:stats.reduce((n,s)=>n+s.errors,0),p95Ms:stats.map(s=>{const sorted=[...s.samples].sort((a,b)=>a-b);return Math.round(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*0.95))]??0);})}));
        nextProgress+=60000;
      }
      // Schedule against elapsed time, not callback count: Windows timers and
      // event-loop work can delay callbacks without reducing the offered load.
      const due=Math.min(seconds*rate,Math.floor(elapsed*rate/1000)+1);
      while(sent+dropped<due){
      if(active.size>=200){dropped++;continue;}
      const index=sent++%paths.length,begin=performance.now();
      const task=(async()=>{
        try{const response=await fetch(base+paths[index],{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(15000)});await response.arrayBuffer();stats[index]!.statuses[response.status]=(stats[index]!.statuses[response.status]??0)+1;if(!response.ok)stats[index]!.errors++;}
        catch{stats[index]!.errors++;}
        finally{stats[index]!.samples.push(performance.now()-begin);}
      })();active.add(task);void task.finally(()=>active.delete(task));
      }
      if(elapsed>=seconds*1000){clearInterval(timer);resolve();}
    },5);
  });
  await Promise.all(active);
  const endpoints=stats.map(s=>{s.samples.sort((a,b)=>a-b);return {path:s.path,count:s.samples.length,errors:s.errors,statuses:s.statuses,p95Ms:s.samples[Math.min(s.samples.length-1,Math.floor(s.samples.length*0.95))]??0};});
  const errors=endpoints.reduce((n,s)=>n+s.errors,0);
  const report={generatedAt:new Date().toISOString(),hardware:{platform:os.platform(),cpus:os.cpus().length,cpu:os.cpus()[0]?.model,memoryGiB:Math.round(os.totalmem()/2**30)},dataset:{builders:10000,proofs:100000,mediaObjects:0,applications:0},seconds,requestedRps:rate,achievedRps:sent/seconds,sent,dropped,errors,endpoints,passed:sent/seconds>=rate*0.95&&dropped===0&&errors/Math.max(sent,1)<0.01&&endpoints.every(s=>s.p95Ms<500),explain};
  Object.assign(report,{databaseErrors});
  await writeFile('qa-readiness-benchmark.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,explain:'Saved in qa-readiness-benchmark.json'},null,2));
  if(!report.passed)process.exitCode=1;
} finally {
  if(server)await new Promise<void>((resolve,reject)=>server!.close(error=>error?reject(error):resolve()));
  await prisma.$disconnect();await stopTestDatabase(db);
}
