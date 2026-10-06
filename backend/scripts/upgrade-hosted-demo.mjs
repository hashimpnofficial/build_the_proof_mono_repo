// Upgrade the db-push-era application schema only after backup + clone rehearsal.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import path from 'node:path';
import {PrismaClient} from '@prisma/client';
const root=path.resolve(import.meta.dirname,'..'),state=path.join(root,'prisma/demo/.state/hosted');
const backup=JSON.parse(readFileSync(path.join(state,'backup.json'),'utf8'));
const rehearsal=JSON.parse(readFileSync(path.join(state,'rehearsal.json'),'utf8'));
const migrationNames=readdirSync(path.join(root,'prisma/migrations')).filter(name=>/^\d/.test(name)).sort();
const migrationDigest=createHash('sha256').update(migrationNames.map(name=>name+readFileSync(path.join(root,'prisma/migrations',name,'migration.sql'),'utf8')).join('\n')).digest('hex');
const hosted=process.argv.includes('--apply-hosted');
let databaseUrl=rehearsal.databaseUrl;
if(hosted){
 const u=new URL(process.env.DATABASE_URL??'');
 const fingerprint=createHash('sha256').update(`${u.hostname}:${u.port}${u.pathname}:${u.username}`).digest('hex').slice(0,16);
 if(u.hostname!=='aws-0-ap-south-1.pooler.supabase.com'||u.pathname!=='/postgres'||!process.argv.includes(`--target=${fingerprint}`)||fingerprint!==backup.targetFingerprint||process.env.NODE_ENV==='production')throw Error('Authorized hosted demo target required');
 const receipt=JSON.parse(readFileSync(path.join(state,'rehearsal-upgrade.json'),'utf8'));
 if(receipt.backupSha256!==backup.sha256||receipt.migrationDigest!==migrationDigest||!receipt.passed)throw Error('Matching successful rehearsal required');
 const seedReceipt=JSON.parse(readFileSync(path.join(state,'rehearsal-seed.json'),'utf8'));
 if(!seedReceipt.seedVerified||seedReceipt.backupSha256!==backup.sha256||seedReceipt.migrationDigest!==migrationDigest)throw Error('Matching full demo seed rehearsal required');
 databaseUrl=process.env.DATABASE_URL;
}else if(!process.argv.includes('--rehearsal')||new URL(databaseUrl).hostname!=='127.0.0.1'||new URL(databaseUrl).pathname!=='/build_proof_demo')throw Error('Disposable rehearsal target required');
if(createHash('sha256').update(readFileSync(backup.file)).digest('hex')!==backup.sha256)throw Error('Backup checksum mismatch');
const db=new PrismaClient({datasources:{db:{url:databaseUrl}}});
function command(args){const result=spawnSync(process.execPath,['node_modules/prisma/build/index.js',...args],{cwd:root,env:{...process.env,DATABASE_URL:databaseUrl},encoding:'utf8'});if(result.status!==0)throw Error(String(result.stderr||result.stdout).replaceAll(databaseUrl,'[database URL]'));return result.stdout;}
const retainedCompaniesSql=`SELECT to_jsonb(c) - ARRAY['verificationStatus','verificationReason','verifiedAt','coverObjectId','galleryObjectIds','socialLinks'] AS company FROM companies c ORDER BY id`;
try{
 const before=await db.$queryRawUnsafe(retainedCompaniesSql);
 if(before.length!==8)throw Error('Unexpected existing company count; inspect before writing');
 if(hosted){const [counts]=await db.$queryRawUnsafe('SELECT (SELECT count(*)::int FROM users) AS users,(SELECT count(*)::int FROM proofs) AS proofs,(SELECT count(*)::int FROM applications) AS applications');if(counts.users||counts.proofs||counts.applications)throw Error('Hosted data changed since backup; inspect before writing');}
 const history=await db.$queryRawUnsafe("SELECT to_regclass('public._prisma_migrations')::text AS name");
 if(history[0].name&&(hosted||!process.argv.includes('--verify-upgraded-rehearsal')))throw Error('Already has migration history; inspect rather than re-baseline');
 // Read-only comparison showed only five missing GIN indexes and the extra
 // onboarding/contentBlocks/interview objects repaired by the October migration.
 const repair=readFileSync(path.join(state,'baseline-drift.sql'),'utf8').match(/CREATE INDEX[^;]+;/g)??[];
 if(repair.length!==5||repair.some(sql=>!/^CREATE INDEX "(?:companies_display_name_trgm_idx|companies_legal_name_trgm_idx|opportunities_title_trgm_idx|proofs_title_trgm_idx|skills_name_trgm_idx)"/.test(sql)))throw Error('Unexpected baseline index repair');
 if(!history[0].name){
  await db.$transaction(async tx=>{for(const sql of repair)await tx.$executeRawUnsafe(sql.replaceAll('gin_trgm_ops ASC','gin_trgm_ops'))},{timeout:30000});
  for(const name of migrationNames.filter(name=>name<'20261001'))command(['migrate','resolve','--applied',name]);
 }
 console.log(command(['migrate','deploy']));
 const after=await db.$queryRawUnsafe(retainedCompaniesSql);
 if(!isDeepStrictEqual(before,after))throw Error('Existing company fields changed unexpectedly');
 const diff=command(['migrate','diff','--from-schema-datasource','prisma/schema.prisma','--to-schema-datamodel','prisma/schema.prisma','--script']);
 writeFileSync(path.join(state,hosted?'hosted-after-upgrade-drift.sql':'rehearsal-after-upgrade-drift.sql'),diff);
 // These intentional SQL-only trigram indexes are absent from the datamodel.
 // Never apply Prisma's suggested DROP INDEX statements.
 const statements=diff.replaceAll(/--[^\n]*/g,'').split(';').map(sql=>sql.trim()).filter(Boolean);
 if(statements.some(sql=>!/^DROP INDEX "(?:companies_display_name_trgm_idx|companies_legal_name_trgm_idx|opportunities_title_trgm_idx|proofs_title_trgm_idx|skills_name_trgm_idx)"$/.test(sql)))throw Error('Schema differs after upgrade; inspect saved diff');
 const receipt={passed:true,target:hosted?'hosted':'disposable clone',backupSha256:backup.sha256,migrationDigest,existingCompaniesPreserved:after.length,completedAt:new Date().toISOString()};
 writeFileSync(path.join(state,hosted?'hosted-upgrade.json':'rehearsal-upgrade.json'),JSON.stringify(receipt,null,2));
 console.log(JSON.stringify(receipt,null,2));
}catch(e){console.error(String(e.message).replaceAll(databaseUrl,'[database URL]'));process.exitCode=1}finally{await db.$disconnect()}
